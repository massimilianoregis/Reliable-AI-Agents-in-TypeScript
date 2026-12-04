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
  } finally {
    if(child&&child.exitCode===null&&child.signalCode===null){child.kill("SIGKILL");await once(child,"exit");}
    if(server)await server.close();
    await Promise.all([a.end(),b.end(),s.end()]);
  }
});
