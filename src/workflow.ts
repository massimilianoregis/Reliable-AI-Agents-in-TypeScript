import {randomUUID} from 'node:crypto';
import {authorizeProposal,parseProposal,parseReceipt,transition,canReplay,shortage} from './domain.ts';
import type {Command,Stock,Quote,State,Receipt,Outcome,Lookup} from './domain.ts';
export interface Reasoner { propose(stock:Stock):Promise<unknown> }
export interface Supplier {place(c:Command):Promise<Outcome>;lookup(c:Command):Promise<Lookup>}
export type Principal={tenantId:string;actor:string;capabilities:ReadonlySet<string>};
export type Attempt={no:number;version:number;started:number;outcome?:Outcome};
export type RecordData={id:string;tenantId:string;command:Command;state:State;version:number;quoteExpires:number;approval?:string;leaseUntil?:number;firstDispatch?:number;receipt?:Receipt;attempts:Attempt[];history:{from:State;to:State;version:number;reason:string}[]};
export class MemoryRuntime {
  private rows=new Map<string,RecordData>();
  private events=new Map<string,{id:string;workflowId:string;published:boolean}>();
  private incoming=new Map<string,number>();
  private get(id:string){const r=this.rows.get(id);if(!r)throw Error('not found');return r;}
  private move(r:RecordData,to:State,reason:string){const from=r.state;r.state=transition(from,to);r.version++;r.history.push({from,to,version:r.version,reason});}
  view(p:Principal,id:string){const r=this.get(id);if(r.tenantId!==p.tenantId)throw Error('not found');return structuredClone(r);}
  private slot(tenant:string,sku:string){return JSON.stringify([tenant,sku]);}
  async propose(p:Principal,stock:Stock,quote:Quote,budget:number,now:number,reasoner:Reasoner){
    if(!p.capabilities.has('reorder:propose'))throw Error('forbidden');
    const slot=this.slot(p.tenantId,stock.sku);
    // Teaching contract: stock.incoming excludes purchases in this runtime.
    const adjusted={...stock,incoming:stock.incoming+(this.incoming.get(slot)??0)};
    if(!shortage(adjusted))return null;
    const raw=await reasoner.propose(adjusted);
    const body=authorizeProposal(parseProposal(raw),adjusted,quote,budget,now);
    // Recheck after await; synchronous in-memory critical section only.
    if([...this.rows.values()].some(r=>r.tenantId===p.tenantId&&r.command.sku===stock.sku&&['PROPOSED','APPROVED','DISPATCHING','UNKNOWN'].includes(r.state)))throw Error('active slot');
    if(adjusted.incoming!==stock.incoming+(this.incoming.get(slot)??0))throw Error('planning facts changed');
    const id=randomUUID();const command=Object.freeze({...body,intentKey:randomUUID()});
    this.rows.set(id,{id,tenantId:p.tenantId,command,state:'PROPOSED',version:0,quoteExpires:quote.expiresAt,attempts:[],history:[]});return id;
  }
  approve(p:Principal,id:string,version:number,now:number){const r=this.get(id);if(r.tenantId!==p.tenantId||!p.capabilities.has('reorder:approve'))throw Error('forbidden');
    if(r.approval&&version===0)return structuredClone(r); // one immutable revision in this lab
    if(r.version!==version||r.state!=='PROPOSED'||r.quoteExpires<=now)throw Error('approval conflict');
    this.move(r,'APPROVED','manager approval');r.approval=p.actor;this.events.set(id,{id:randomUUID(),workflowId:id,published:false});return structuredClone(r);
  }
  outbox(){return structuredClone([...this.events.values()]);}
  markPublished(id:string){const e=this.events.get(id);if(!e)throw Error('event missing');e.published=true;}
  claim(id:string,now:number,leaseMs:number,replay?:{maxAttempts:number;deadline:number;replayUntil:number;attemptBudget:number;deduplicates:boolean}){
    const r=this.get(id);if(r.state==='UNKNOWN'){
      if(!replay||!canReplay({...replay,attempts:r.attempts.length,now}))return null;
    }else if(r.state!=='APPROVED'||r.quoteExpires<=now)return null;
    this.move(r,'DISPATCHING','claim');r.leaseUntil=now+leaseMs;r.firstDispatch??=now;
    r.attempts.push({no:r.attempts.length+1,version:r.version,started:now});return {id,version:r.version,command:r.command};
  }
  expire(id:string,now:number){const r=this.get(id);if(r.state!=='DISPATCHING'||(r.leaseUntil??Infinity)>now)return false;this.move(r,'UNKNOWN','lease expired');return true;}
  private confirm(r:RecordData,receipt:Receipt){r.receipt=receipt;this.move(r,'CONFIRMED','validated receipt');const slot=this.slot(r.tenantId,r.command.sku);this.incoming.set(slot,(this.incoming.get(slot)??0)+r.command.grams);}
  save(id:string,version:number,outcome:Outcome,now:number){const r=this.get(id);if(r.state!=='DISPATCHING'||r.version!==version||(r.leaseUntil??0)<=now)return false;
    let normalized=outcome;if(outcome.kind==='confirmed'){try{normalized={kind:'confirmed',receipt:parseReceipt(outcome.receipt,r.command)};}catch{normalized={kind:'unknown',reason:'invalid receipt'};}}
    r.attempts[r.attempts.length-1].outcome=structuredClone(normalized);
    if(normalized.kind==='confirmed')this.confirm(r,normalized.receipt);else this.move(r,normalized.kind==='rejected'?'FAILED':'UNKNOWN',normalized.reason);return true;
  }
  reconcile(id:string,lookup:Lookup){const r=this.get(id);if(r.state!=='UNKNOWN')return false;if(lookup.kind==='found'){try{this.confirm(r,parseReceipt(lookup.receipt,r.command));return true;}catch{return false;}}if(lookup.kind==='final_not_committed'){this.move(r,'FAILED','authoritative final rejection');return true;}return false;}
}
export async function dispatch(runtime:MemoryRuntime,supplier:Supplier,id:string,clock:()=>number,leaseMs:number,replay?:Parameters<MemoryRuntime['claim']>[3]){
  const claim=runtime.claim(id,clock(),leaseMs,replay);if(!claim)return false;
  let outcome:Outcome;try{outcome=await supplier.place(claim.command);}catch{outcome={kind:'unknown',reason:'adapter exception'};}
  return runtime.save(id,claim.version,outcome,clock());
}
