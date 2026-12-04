export type Proposal = Readonly<{sku:string; grams:number; supplierId:string}>;
export type Stock = Readonly<{sku:string; onHand:number; demand:number; safety:number; incoming:number; observedAt:number}>;
export type State = 'PROPOSED'|'APPROVED'|'REJECTED'|'DISPATCHING'|'UNKNOWN'|'CONFIRMED'|'FAILED';
const edges: Record<State, readonly State[]> = {PROPOSED:['APPROVED','REJECTED'], APPROVED:['DISPATCHING'], REJECTED:[], DISPATCHING:['CONFIRMED','UNKNOWN','FAILED'], UNKNOWN:['DISPATCHING','CONFIRMED','FAILED'], CONFIRMED:[], FAILED:[]};
export function transition(from:State,to:State):State {if(!edges[from].includes(to)) throw Error('illegal transition'); return to;}
export function parseProposal(raw:unknown):Proposal {
  if(typeof raw!=='object'||raw===null) throw Error('invalid proposal');
  const x=raw as Record<string,unknown>;
  if(typeof x.sku!=='string'||!/^[A-Z0-9-]{1,40}$/.test(x.sku)||typeof x.supplierId!=='string'||!/^[A-Za-z0-9-]{1,60}$/.test(x.supplierId)||typeof x.grams!=='number'||!Number.isSafeInteger(x.grams)||x.grams<=0||x.grams>50000) throw Error('invalid proposal');
  return Object.freeze({sku:x.sku,grams:x.grams,supplierId:x.supplierId});
}
export function shortage(s:Stock):number {
  if (![s.onHand,s.demand,s.safety,s.incoming].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=1_000_000_000)) throw Error('invalid stock');
  return Math.max(0,s.demand+s.safety-s.onHand-s.incoming);
}
export type Quote=Readonly<{supplierId:string; centsPerKg:number; currency:'USD'; expiresAt:number}>;
export type Command=Readonly<{sku:string;grams:number;supplierId:string;totalCents:number;currency:'USD';intentKey:string}>;
export function authorizeProposal(p:Proposal,s:Stock,q:Quote,budget:number,now:number) {
  if(!Number.isFinite(s.observedAt)||s.observedAt>now||now-s.observedAt>60000||!Number.isFinite(q.expiresAt)||q.expiresAt<=now) throw Error('stale facts');
  if(!Number.isSafeInteger(q.centsPerKg)||q.centsPerKg<0||!Number.isSafeInteger(budget)||budget<0||p.sku!==s.sku||p.supplierId!==q.supplierId||p.grams>shortage(s)||p.grams%1000!==0) throw Error('policy denied');
  const totalCents=p.grams/1000*q.centsPerKg;
  if(!Number.isSafeInteger(totalCents)||totalCents>budget) throw Error('budget denied');
  return Object.freeze({...p,totalCents,currency:q.currency});
}
export type Receipt=Readonly<{id:string; intentKey:string;sku:string;grams:number;totalCents:number;currency:'USD';supplierId:string}>;
export type Outcome={kind:'confirmed';receipt:Receipt}|{kind:'rejected';reason:string}|{kind:'unknown';reason:string};
export function parseReceipt(raw:unknown,c:Command):Receipt {
  if(typeof raw!=='object'||raw===null) throw Error('invalid receipt');
  const r=raw as Record<string,unknown>;
  if(typeof r.id!=='string'||!r.id.trim()||r.intentKey!==c.intentKey||r.sku!==c.sku||r.grams!==c.grams||r.totalCents!==c.totalCents||r.currency!==c.currency||r.supplierId!==c.supplierId) throw Error('receipt mismatch');
  return Object.freeze({...c,id:r.id});
}
export function canReplay(x:{attempts:number;maxAttempts:number;now:number;deadline:number;replayUntil:number;attemptBudget:number;deduplicates:boolean}):boolean {return x.deduplicates&&x.attempts<x.maxAttempts&&x.now+x.attemptBudget<Math.min(x.deadline,x.replayUntil);}
export type Lookup={kind:'found';receipt:unknown}|{kind:'not_visible'|'final_not_committed'|'unavailable'};
export function duplicateMetrics(effects:readonly (number|null)[]){const known=effects.filter((n):n is number=>n!==null);return {coverage:effects.length?known.length/effects.length:null,duplicateRate:known.length?known.filter(n=>n>1).length/known.length:null};}
