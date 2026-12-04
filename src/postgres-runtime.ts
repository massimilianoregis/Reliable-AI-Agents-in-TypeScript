import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { parseReceipt } from "./domain.ts";
import type { Command, Receipt } from "./domain.ts";
import type { Principal } from "./workflow.ts";

export async function inTx<T>(pool: Pool, work: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  let discard = false;
  try {
    await c.query("BEGIN");
    const result = await work(c);
    await c.query("COMMIT");
    return result;
  } catch (error) {
    discard = true;
    try { await c.query("ROLLBACK"); } catch {}
    throw error; // a failed COMMIT is not proof of rollback
  } finally { c.release(discard); }
}

async function history(c: PoolClient, tenant: string, id: string,
  version: string, from: string, to: string, actor: string, reason: string) {
  await c.query(
    "INSERT INTO reorder_history(tenant_id,reorder_id,version,from_state,to_state,actor,reason) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [tenant,id,version,from,to,actor,reason]);
}

// Lab boundary: the caller supplies an already validated command and trusted principal.
// No model, network request, or external effect is executed inside a transaction.
export class PostgresRuntime {
  readonly pool: Pool;
  constructor(pool: Pool) { this.pool = pool; }
  async propose(p: Principal, body: Omit<Command,"intentKey">, quoteExpires: Date) {
    if (!p.capabilities.has("reorder:propose")) throw Error("forbidden");
    const id = randomUUID();
    const command: Command = {...body,intentKey:randomUUID()};
    await this.pool.query(
      "INSERT INTO reorder(tenant_id,id,intent_key,sku,body,policy_version,quote_expires_at,state) VALUES($1,$2,$3,$4,$5,'lab-v1',$6,'PROPOSED')",
      [p.tenantId,id,command.intentKey,command.sku,JSON.stringify(command),quoteExpires]);
    return {id,command};
  }
  async view(tenant: string, id: string) {
    const r = await this.pool.query("SELECT * FROM reorder WHERE tenant_id=$1 AND id=$2",[tenant,id]);
    if (r.rowCount !== 1) throw Error("not found");
    return r.rows[0];
  }
  async approve(p: Principal, id: string, expectedVersion: string) {
    if (!p.capabilities.has("reorder:approve")) throw Error("forbidden");
    return inTx(this.pool, async c => {
      const r = await c.query(
        "UPDATE reorder SET state='APPROVED',version=version+1,approved_by=$4,approved_at=clock_timestamp() WHERE tenant_id=$1 AND id=$2 AND version=$3 AND state='PROPOSED' AND quote_expires_at>clock_timestamp() RETURNING version",
        [p.tenantId,id,expectedVersion,p.actor]);
      if (!r.rowCount) return false;
      await history(c,p.tenantId,id,r.rows[0].version,"PROPOSED","APPROVED",p.actor,"manager approval");
      await c.query("INSERT INTO outbox(event_id,tenant_id,reorder_id,event_type,payload) VALUES($1,$2,$3,'dispatch',$4)",
        [randomUUID(),p.tenantId,id,JSON.stringify({id,version:1})]);
      return true;
    });
  }
  async claim(tenant: string,id: string,leaseMs: number) {
    if (!Number.isSafeInteger(leaseMs)||leaseMs<=0) throw Error("invalid lease");
    return inTx(this.pool,async c => {
      // Only APPROVED is dispatchable in this lab. UNKNOWN is lookup-only.
      const r=await c.query(
        "UPDATE reorder SET state='DISPATCHING',version=version+1,lease_until=clock_timestamp()+$3::bigint*interval '1 millisecond',first_dispatch_at=COALESCE(first_dispatch_at,clock_timestamp()) WHERE tenant_id=$1 AND id=$2 AND state='APPROVED' AND quote_expires_at>clock_timestamp() RETURNING version,body",
        [tenant,id,leaseMs]);
      if (!r.rowCount) return null;
      const {version,body}=r.rows[0];
      await c.query("INSERT INTO reorder_attempt(tenant_id,reorder_id,attempt_no,claim_version) VALUES($1,$2,1,$3)",[tenant,id,version]);
      await history(c,tenant,id,version,"APPROVED","DISPATCHING","worker","claim");
      return {version:String(version),command:body as Command};
    });
  }
  async expire(tenant:string,id:string) {
    return inTx(this.pool,async c=>{
      const r=await c.query("UPDATE reorder SET state='UNKNOWN',version=version+1 WHERE tenant_id=$1 AND id=$2 AND state='DISPATCHING' AND lease_until<=clock_timestamp() RETURNING version",[tenant,id]);
      if (!r.rowCount) return false;
      await c.query("UPDATE reorder_attempt SET finished_at=clock_timestamp(),outcome='unknown' WHERE tenant_id=$1 AND reorder_id=$2 AND finished_at IS NULL",[tenant,id]);
      await history(c,tenant,id,r.rows[0].version,"DISPATCHING","UNKNOWN","recovery","expired claim");
      return true;
    });
  }
  // Accept evidence only for the current claim or current UNKNOWN record.
  async confirm(tenant:string,id:string,raw:unknown,claimVersion?:string) {
    return inTx(this.pool,async c=>{
      const r=await c.query("SELECT * FROM reorder WHERE tenant_id=$1 AND id=$2 FOR UPDATE",[tenant,id]);
      const row=r.rows[0];
      if (!row) return false;
      if (claimVersion===undefined ? row.state!=="UNKNOWN" :
          row.state!=="DISPATCHING" || String(row.version)!==claimVersion) return false;
      const receipt: Receipt = parseReceipt(raw,row.body as Command);
      const u=await c.query("UPDATE reorder SET state='CONFIRMED',version=version+1,receipt=$3 WHERE tenant_id=$1 AND id=$2 AND (state='UNKNOWN' OR lease_until>clock_timestamp()) RETURNING version,sku,body",[tenant,id,JSON.stringify(receipt)]);
      if (!u.rowCount) return false;
      if (claimVersion!==undefined) await c.query("UPDATE reorder_attempt SET finished_at=clock_timestamp(),outcome='confirmed',evidence=$3 WHERE tenant_id=$1 AND reorder_id=$2 AND claim_version=$4",[tenant,id,JSON.stringify(receipt),claimVersion]);
      await c.query("INSERT INTO incoming_reservation(tenant_id,reorder_id,sku,grams) VALUES($1,$2,$3,$4)",[tenant,id,u.rows[0].sku,u.rows[0].body.grams]);
      await history(c,tenant,id,u.rows[0].version,row.state,"CONFIRMED",claimVersion===undefined?"recovery":"worker","validated receipt");
      return true;
    });
  }
}
