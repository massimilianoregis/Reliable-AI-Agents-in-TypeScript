import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {fork} from "node:child_process";
import {once} from "node:events";
import {readFile} from "node:fs/promises";
import pg from "pg";
import {PostgresRuntime,inTx} from "../src/postgres-runtime.ts";
import {startDurableSupplier} from "../simulators/postgres-supplier.ts";
import {HttpSupplier} from "../simulators/supplier.ts";
import type {Receipt} from "../src/domain.ts";

const enabled=process.env.RUN_POSTGRES_LAB==="1";
test("PostgreSQL: independent transactions and SIGKILL recovery", {skip:!enabled,timeout:30000}, async()=>{
  assert.ok(process.env.RESTAURANT_DB && process.env.SUPPLIER_DB);
  const a=new pg.Pool({connectionString:process.env.RESTAURANT_DB});
  const b=new pg.Pool({connectionString:process.env.RESTAURANT_DB});
  const s=new pg.Pool({connectionString:process.env.SUPPLIER_DB});
  const tenant=randomUUID();
  const p={tenantId:tenant,actor:"manager",capabilities:new Set(["reorder:propose","reorder:approve"])};
  let server:Awaited<ReturnType<typeof startDurableSupplier>>|undefined;
  let child:ReturnType<typeof fork>|undefined;
  try {
    // Requires two fresh disposable databases; never run against live data.
    const db1=(await a.query("SELECT current_database() AS name")).rows[0].name;
    const db2=(await s.query("SELECT current_database() AS name")).rows[0].name;
    assert.notEqual(db1,db2);
    await a.query(await readFile(new URL("../migrations/001_initial.sql",import.meta.url),"utf8"));
    await s.query(await readFile(new URL("../migrations/002_supplier_design.sql",import.meta.url),"utf8"));
    await a.query(await readFile(new URL("../migrations/003_replay_contract.sql",import.meta.url),"utf8"));
    const rt=new PostgresRuntime(a), other=new PostgresRuntime(b);
    const body={sku:"MOZZ",grams:12000,supplierId:"s1",totalCents:6000,currency:"USD" as const};
    const proposed=await rt.propose(p,body,new Date(Date.now()+300000));
    const {id,command}=proposed;
    await assert.rejects(other.propose(p,body,new Date(Date.now()+300000)),/duplicate key/);
    await assert.rejects(inTx(a,async c=>{
      await c.query("UPDATE reorder SET state='APPROVED' WHERE tenant_id=$1 AND id=$2",[tenant,id]);
      throw Error("rollback probe");
    }),/rollback probe/);
    assert.equal((await other.view(tenant,id)).state,"PROPOSED");
    const votes=await Promise.all([rt.approve(p,id,"0"),other.approve(p,id,"0")]);
    assert.equal(votes.filter(Boolean).length,1);
    assert.equal((await a.query("SELECT count(*)::int AS n FROM outbox")).rows[0].n,1);
    server=await startDurableSupplier(s,tenant);
    child=fork(new URL("./fixtures/crash-worker.ts",import.meta.url),[tenant,id,server.origin],{execArgv:["--experimental-strip-types"],stdio:["ignore","inherit","inherit","ipc"]});
    const exited=once(child,"exit");
    const barrier=await new Promise<{kind:string;version:string;receipt:Receipt}>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("barrier timeout")),10000);
      child!.once("message",m=>{clearTimeout(timer);resolve(m as {kind:string;version:string;receipt:Receipt});});
      child!.once("exit",()=>{clearTimeout(timer);reject(Error("worker exited before barrier"));});
      child!.once("error",e=>{clearTimeout(timer);reject(e);});
    });
    assert.equal(barrier.kind,"committed");
    assert.equal(await other.claim(tenant,id,1000),null);
    assert.equal((await other.view(tenant,id)).receipt,null);
    child.kill("SIGKILL");
    assert.equal((await exited)[1],"SIGKILL");
    // Deterministically expire the dead worker's lease in the disposable DB.
    await a.query("UPDATE reorder SET lease_until=clock_timestamp()-interval '1 second' WHERE tenant_id=$1 AND id=$2",[tenant,id]);
    assert.equal(await other.expire(tenant,id),true);
    assert.equal((await other.view(tenant,id)).state,"UNKNOWN");
    assert.equal(await other.confirm(tenant,id,barrier.receipt,barrier.version),false);
    assert.equal(await other.claim(tenant,id,1000),null);
    // Recreate supplier server; its ledger is in PostgreSQL, not the server.
    assert.equal(server.requests(),1);
    await server.close();server=undefined;
    server=await startDurableSupplier(s,tenant);
    const lookup=await new HttpSupplier(server.origin).lookup(command);
    assert.equal(lookup.kind,"found");
    if(lookup.kind!=="found")throw Error("missing receipt");
    assert.equal(await other.confirm(tenant,id,lookup.receipt),true);
    const final=await rt.view(tenant,id);
    assert.equal(final.state,"CONFIRMED");
    assert.deepEqual(final.body,command);
    assert.deepEqual(final.receipt,barrier.receipt);
    assert.equal(server.requests(),0);
    const effects=await s.query("SELECT count(*)::int AS n FROM supplier_order WHERE customer_id=$1",[tenant]);
    assert.equal(effects.rows[0].n,1);
    assert.equal((await a.query("SELECT grams::int AS grams FROM incoming_reservation")).rows[0].grams,12000);
    const h=await a.query("SELECT to_state FROM reorder_history ORDER BY version");
    assert.deepEqual(h.rows.map(r=>r.to_state),["APPROVED","DISPATCHING","UNKNOWN","CONFIRMED"]);
    console.log("restaurant CONFIRMED; supplier committed orders=1; no replay");
    await server.close();server=undefined;
    // A second tenant exercises durable replay, independently of the lookup lab.
    const t2=randomUUID(), p2={...p,tenantId:t2};
    const contract={maxAttempts:2,windowMs:120000,attemptBudgetMs:5000};
    const stock={sku:"MOZZ",onHand:3000,demand:10000,safety:5000,incoming:0,observedAt:Date.now()};
    const quote={supplierId:"s1",centsPerKg:500,currency:"USD" as const,expiresAt:Date.now()+240000};
    let entered=0;let release!:()=>void;
    const gate=new Promise<void>(r=>{release=r;});
    const model={async propose(){if(++entered===2)release();await gate;return {sku:"MOZZ",grams:12000,supplierId:"s1"};}};
    const planned=await Promise.all([rt.plan(p2,stock,quote,10000,model,contract),other.plan(p2,stock,quote,10000,model,contract)]);
    assert.equal(planned.filter(Boolean).length,1);
    const order=planned.find(x=>x!==null);assert.ok(order);
    assert.equal(await rt.approve(p2,order.id,"0"),true);
    server=await startDurableSupplier(s,t2);
    const adapter=new HttpSupplier(server.origin);
    const firstClaim=await rt.claim(t2,order.id,10000);assert.ok(firstClaim);
    server.dropAfterCommit();
    const lost=await adapter.place(firstClaim.command);
    assert.equal(lost.kind,"unknown");
    assert.equal(await rt.uncertain(t2,order.id,firstClaim.version,"lost response"),true);
    const firstReceipt=(await s.query("SELECT receipt_id FROM supplier_order WHERE customer_id=$1",[t2])).rows[0].receipt_id;
    const claims=await Promise.all([rt.claim(t2,order.id,10000),other.claim(t2,order.id,10000)]);
    assert.equal(claims.filter(Boolean).length,1);
    const replay=claims.find(x=>x!==null);assert.ok(replay);
    assert.deepEqual(replay.command,order.command);
    assert.deepEqual(replay.replayUntil,firstClaim.replayUntil);
    const result=await adapter.place(replay.command);
    assert.equal(result.kind,"confirmed");
    if(result.kind!=="confirmed")throw Error("missing receipt");
    assert.equal(result.receipt.id,firstReceipt);
    assert.equal(await rt.confirm(t2,order.id,result.receipt,firstClaim.version),false);
    assert.equal(await other.confirm(t2,order.id,result.receipt,replay.version),true);
    assert.equal(server.requests(),2);
    assert.equal((await s.query("SELECT count(*)::int AS n FROM supplier_order WHERE customer_id=$1",[t2])).rows[0].n,1);
    assert.equal((await a.query("SELECT count(*)::int AS n FROM reorder_attempt WHERE tenant_id=$1",[t2])).rows[0].n,2);
    assert.equal((await a.query("SELECT grams::int AS g FROM incoming_reservation WHERE tenant_id=$1",[t2])).rows[0].g,12000);
    assert.equal(await rt.plan(p2,stock,quote,10000,{async propose(){throw Error("model should not run");}},contract),null);
    // Expired and exhausted budgets must preserve UNKNOWN without dispatch.
    for(const mode of ["expired","exhausted"]){
      const t=randomUUID(),p3={...p,tenantId:t};
      const o=await rt.propose(p3,body,new Date(Date.now()+240000),contract);
      assert.equal(await rt.approve(p3,o.id,"0"),true);
      const c=await rt.claim(t,o.id,10000);assert.ok(c);
      assert.equal(await rt.uncertain(t,o.id,c.version,"test ambiguity"),true);
      if(mode==="expired")await a.query("UPDATE reorder SET replay_until=clock_timestamp()-interval '1 second' WHERE tenant_id=$1 AND id=$2",[t,o.id]);
      else{
        const second=await other.claim(t,o.id,10000);assert.ok(second);
        assert.equal(await other.uncertain(t,o.id,second.version,"test ambiguity"),true);
      }
      assert.equal(await other.claim(t,o.id,10000),null);
      assert.equal((await other.view(t,o.id)).state,"UNKNOWN");
    }
    // Concurrent duplicate HTTP requests against separate supplier pools.
    const s2=new pg.Pool({connectionString:process.env.SUPPLIER_DB});
    const t3=randomUUID();
    const server1=await startDurableSupplier(s,t3);
    const server2=await startDurableSupplier(s2,t3);
    try{
      const c={...body,intentKey:randomUUID()};
      const x=new HttpSupplier(server1.origin),y=new HttpSupplier(server2.origin);
      const [one,two]=await Promise.all([x.place(c),y.place(c)]);
      assert.equal(one.kind,"confirmed");assert.deepEqual(one,two);
      assert.equal((await y.place({...c,grams:18000})).kind,"unknown");
      assert.equal((await s.query("SELECT count(*)::int AS n FROM supplier_order WHERE customer_id=$1",[t3])).rows[0].n,1);
    }finally{await server1.close();await server2.close();await s2.end();}
    console.log("durable replay: two attempts, one order; concurrent claims fenced");
  } finally {
    if(child&&child.exitCode===null&&child.signalCode===null){child.kill("SIGKILL");await once(child,"exit");}
    if(server)await server.close();
    await Promise.all([a.end(),b.end(),s.end()]);
  }
});
