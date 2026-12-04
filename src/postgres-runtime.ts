import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { parseReceipt, parseProposal, authorizeProposal, shortage } from "./domain.ts";
import type { Command, Receipt, Stock, Quote } from "./domain.ts";
import type { Principal, Reasoner } from "./workflow.ts";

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

// Trusted lab configuration; never accept this from a model or HTTP caller.
export type ReplayContract = Readonly<{
  maxAttempts:number; windowMs:number; attemptBudgetMs:number;
}>;
function validContract(c:ReplayContract) {
  if(![c.maxAttempts,c.windowMs,c.attemptBudgetMs].every(Number.isSafeInteger) ||
     c.maxAttempts<2 || c.attemptBudgetMs<=0 || c.windowMs<=c.attemptBudgetMs)
    throw Error("invalid replay contract");
}
async function lockSlot(c:PoolClient,tenant:string,sku:string) {
  // A hash collision only serializes unrelated slots; it cannot bypass a lock.
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
    [JSON.stringify([tenant,sku])]);
}
async function incoming(c:Pool|PoolClient,tenant:string,sku:string) {
  const r=await c.query("SELECT COALESCE(sum(grams),0)::text AS n FROM incoming_reservation WHERE tenant_id=$1 AND sku=$2 AND received_at IS NULL",[tenant,sku]);
  return Number(r.rows[0].n);
}

// Lab boundary: the caller supplies an already validated command and trusted principal.
// No model, network request, or external effect is executed inside a transaction.
export class PostgresRuntime {
  readonly pool: Pool;
  constructor(pool: Pool) { this.pool = pool; }
  private async insert(c:PoolClient,p:Principal,body:Omit<Command,"intentKey">,quoteExpires:Date,contract?:ReplayContract) {
    if(contract) validContract(contract);
    const id=randomUUID();
    const command:Command={...body,intentKey:randomUUID()};
    await c.query("INSERT INTO reorder(tenant_id,id,intent_key,sku,body,policy_version,quote_expires_at,state,replay_contract) VALUES($1,$2,$3,$4,$5,'lab-v2',$6,'PROPOSED',$7)",
      [p.tenantId,id,command.intentKey,command.sku,JSON.stringify(command),quoteExpires,contract?JSON.stringify(contract):null]);
    return {id,command};
  }
  // Low-level teaching fixture: prevalidated body, not a public planning API.
  async propose(p:Principal,body:Omit<Command,"intentKey">,quoteExpires:Date,contract?:ReplayContract) {
    if(!p.capabilities.has("reorder:propose"))throw Error("forbidden");
    return inTx(this.pool,async c=>{
      await lockSlot(c,p.tenantId,body.sku);
      return this.insert(c,p,body,quoteExpires,contract);
    });
  }
  // Stock.incoming excludes reservations owned by this runtime.
  async plan(p:Principal,stock:Stock,quote:Quote,budget:number,reasoner:Reasoner,contract?:ReplayContract) {
    if(!p.capabilities.has("reorder:propose"))throw Error("forbidden");
    const adjusted={...stock,incoming:stock.incoming+await incoming(this.pool,p.tenantId,stock.sku)};
    if(!shortage(adjusted))return null;
    const candidate=parseProposal(await reasoner.propose(adjusted));
    return inTx(this.pool,async c=>{
      await lockSlot(c,p.tenantId,stock.sku);
      const fresh={...stock,incoming:stock.incoming+await incoming(c,p.tenantId,stock.sku)};
      if(!shortage(fresh))return null;
      const active=await c.query("SELECT 1 FROM reorder WHERE tenant_id=$1 AND sku=$2 AND state IN ('PROPOSED','APPROVED','DISPATCHING','UNKNOWN')",[p.tenantId,stock.sku]);
      if(active.rowCount)return null;
      const body=authorizeProposal(candidate,fresh,quote,budget,Date.now());
      return this.insert(c,p,body,new Date(quote.expiresAt),contract);
    });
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
  async claim(tenant:string,id:string,leaseMs:number) {
    if(!Number.isSafeInteger(leaseMs)||leaseMs<=0)throw Error("invalid lease");
    return inTx(this.pool,async c=>{
      const r=await c.query("SELECT state,body,replay_contract FROM reorder WHERE tenant_id=$1 AND id=$2 FOR UPDATE",[tenant,id]);
      const row=r.rows[0];
      if(!row||!["APPROVED","UNKNOWN"].includes(row.state))return null;
      const contract=row.replay_contract as ReplayContract|null;
      const attempts=await c.query("SELECT count(*)::int AS n FROM reorder_attempt WHERE tenant_id=$1 AND reorder_id=$2",[tenant,id]);
      const n=attempts.rows[0].n as number;
      if(contract && leaseMs<contract.attemptBudgetMs)return null;
      if(row.state==="UNKNOWN"&&(!contract||n>=contract.maxAttempts))return null;
      // Use the database clock and preserve the original deadline across attempts.
      const u=await c.query(
        "UPDATE reorder SET state='DISPATCHING',version=version+1,lease_until=clock_timestamp()+$3::bigint*interval '1 millisecond',first_dispatch_at=COALESCE(first_dispatch_at,clock_timestamp()),replay_until=CASE WHEN state='APPROVED' AND replay_contract IS NOT NULL THEN LEAST(quote_expires_at,clock_timestamp()+$4::bigint*interval '1 millisecond') ELSE replay_until END WHERE tenant_id=$1 AND id=$2 AND ((state='APPROVED' AND quote_expires_at>clock_timestamp() AND (replay_contract IS NULL OR clock_timestamp()+$5::bigint*interval '1 millisecond'<quote_expires_at)) OR (state='UNKNOWN' AND replay_until>clock_timestamp()+$5::bigint*interval '1 millisecond')) RETURNING version,body,replay_until",
        [tenant,id,leaseMs,contract?.windowMs??0,contract?.attemptBudgetMs??0]);
      if(!u.rowCount)return null;
      const {version,body,replay_until}=u.rows[0];
      await c.query("INSERT INTO reorder_attempt(tenant_id,reorder_id,attempt_no,claim_version) VALUES($1,$2,$3,$4)",[tenant,id,n+1,version]);
      await history(c,tenant,id,version,row.state,"DISPATCHING","worker","claim");
      return {version:String(version),command:body as Command,replayUntil:replay_until as Date|null};
    });
  }
  async uncertain(tenant:string,id:string,version:string,reason:string) {
    return inTx(this.pool,async c=>{
      const r=await c.query("UPDATE reorder SET state='UNKNOWN',version=version+1 WHERE tenant_id=$1 AND id=$2 AND state='DISPATCHING' AND version=$3 AND lease_until>clock_timestamp() RETURNING version",[tenant,id,version]);
      if(!r.rowCount)return false;
      await c.query("UPDATE reorder_attempt SET finished_at=clock_timestamp(),outcome='unknown' WHERE tenant_id=$1 AND reorder_id=$2 AND claim_version=$3",[tenant,id,version]);
      await history(c,tenant,id,r.rows[0].version,"DISPATCHING","UNKNOWN","worker",reason);
      return true;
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
      const slot=await c.query("SELECT sku FROM reorder WHERE tenant_id=$1 AND id=$2",[tenant,id]);
      if(!slot.rowCount)return false;
      await lockSlot(c,tenant,slot.rows[0].sku);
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
