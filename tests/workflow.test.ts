import test from 'node:test';import assert from 'node:assert/strict';
import {MemoryRuntime,dispatch} from '../src/workflow.ts';import {startSupplier,HttpSupplier} from '../simulators/supplier.ts';import {parseProposal,transition,canReplay,duplicateMetrics,shortage,authorizeProposal} from '../src/domain.ts';
const now=1000;const p={tenantId:'r17',actor:'manager',capabilities:new Set(['reorder:propose','reorder:approve'])};
const stock={sku:'MOZZ',onHand:3000,demand:10000,safety:5000,incoming:0,observedAt:now};const quote={supplierId:'s1',centsPerKg:500,currency:'USD' as const,expiresAt:100000};const model={async propose(){return {sku:'MOZZ',grams:12000,supplierId:'s1'};}};
async function approved(rt:MemoryRuntime){const id=await rt.propose(p,stock,quote,10000,now,model);assert.ok(id);rt.approve(p,id,0,now);return id;}
const replay={maxAttempts:3,deadline:50000,replayUntil:40000,attemptBudget:1000,deduplicates:true};
test('proposal cannot authorize or dispatch; extra fields projected',async()=>{const rt=new MemoryRuntime();const id=await rt.propose(p,stock,quote,10000,now,{async propose(){return {...await model.propose(),approved:true,tenantId:'evil'};}});assert.ok(id);assert.equal(rt.view(p,id).state,'PROPOSED');assert.equal(rt.outbox().length,0);assert.equal(rt.claim(id,now,1000),null);});
test('malformed quantities, stale stock and forbidden supplier',async()=>{for(const grams of [-1,0,NaN,'12000',50001])assert.throws(()=>parseProposal({sku:'MOZZ',supplierId:'s1',grams}));const rt=new MemoryRuntime();await assert.rejects(rt.propose(p,{...stock,observedAt:-100000},quote,10000,now,model),/stale/);await assert.rejects(rt.propose(p,stock,quote,10000,now,{async propose(){return {sku:'MOZZ',grams:12000,supplierId:'other'};}}),/policy/);});
test('terminal transitions are rejected',()=>assert.throws(()=>transition('CONFIRMED','DISPATCHING')));
test('double approval and outbox redelivery do not create second claim',async()=>{const rt=new MemoryRuntime();const id=await approved(rt);rt.approve(p,id,0,now);assert.equal(rt.outbox().length,1);assert.equal(rt.view(p,id).history.length,1);assert.ok(rt.claim(id,now,1000));assert.equal(rt.claim(id,now,1000),null);});
test('tenant and capability guards',async()=>{const rt=new MemoryRuntime();const id=await rt.propose(p,stock,quote,10000,now,model);assert.ok(id);assert.throws(()=>rt.approve({...p,tenantId:'r18'},id,0,now));assert.throws(()=>rt.approve({...p,capabilities:new Set()},id,0,now));assert.throws(()=>rt.view({...p,tenantId:'r18'},id));});
test('competing proposals share active slot',async()=>{const rt=new MemoryRuntime();const results=await Promise.allSettled([rt.propose(p,stock,quote,10000,now,model),rt.propose(p,stock,quote,10000,now,model)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);});
test('HTTP commit then disconnect, replay returns original receipt',async()=>{const sim=await startSupplier();try{const rt=new MemoryRuntime();const id=await approved(rt);const s=new HttpSupplier(sim.origin);sim.dropAfterCommit();await dispatch(rt,s,id,()=>now,10000);assert.equal(rt.view(p,id).state,'UNKNOWN');await dispatch(rt,s,id,()=>now+100,10000,replay);assert.equal(rt.view(p,id).receipt?.id,'PO-1');assert.equal(sim.requests(),2);assert.equal(sim.orders().length,1);assert.equal(await rt.propose(p,stock,quote,10000,now,model),null);}finally{await sim.close();}});
test('malformed receipt is ambiguous; lookup resolves',async()=>{const sim=await startSupplier();try{const rt=new MemoryRuntime();const id=await approved(rt);const s=new HttpSupplier(sim.origin);sim.malformAfterCommit();await dispatch(rt,s,id,()=>now,10000);assert.equal(rt.view(p,id).state,'UNKNOWN');assert.ok(rt.reconcile(id,await s.lookup(rt.view(p,id).command)));assert.equal(rt.view(p,id).state,'CONFIRMED');assert.equal(sim.orders().length,1);}finally{await sim.close();}});
test('expired claim fences old completion; lookup confirms original',async()=>{const sim=await startSupplier();try{const rt=new MemoryRuntime();const id=await approved(rt);const s=new HttpSupplier(sim.origin);const claim=rt.claim(id,now,100);assert.ok(claim);const outcome=await s.place(claim.command);assert.ok(rt.expire(id,now+101));assert.equal(rt.save(id,claim.version,outcome,now+101),false);assert.ok(rt.reconcile(id,await s.lookup(claim.command)));assert.equal(sim.orders().length,1);}finally{await sim.close();}});
test('non-idempotent supplier: do not replay, delayed lookup',async()=>{const sim=await startSupplier(false);try{const rt=new MemoryRuntime();const id=await approved(rt);const s=new HttpSupplier(sim.origin);sim.dropAfterCommit();await dispatch(rt,s,id,()=>now,10000);assert.equal(await dispatch(rt,s,id,()=>now+100,10000,{...replay,deduplicates:false}),false);sim.hideLookup(true);assert.equal(rt.reconcile(id,await s.lookup(rt.view(p,id).command)),false);assert.equal(rt.view(p,id).state,'UNKNOWN');sim.hideLookup(false);assert.ok(rt.reconcile(id,await s.lookup(rt.view(p,id).command)));assert.equal(sim.requests(),1);}finally{await sim.close();}});
test('same key conflicts on changed payload; distinct intent permitted',async()=>{const sim=await startSupplier();try{const rt=new MemoryRuntime();const id=await approved(rt);const c=rt.view(p,id).command;const s=new HttpSupplier(sim.origin);assert.equal((await s.place(c)).kind,'confirmed');assert.equal((await s.place({...c,grams:18000})).kind,'unknown');assert.equal(sim.orders().length,1);assert.equal((await s.place({...c,intentKey:'other'})).kind,'confirmed');assert.equal(sim.orders().length,2);}finally{await sim.close();}});
test('replay budget and metrics preserve uncertainty',()=>{assert.equal(canReplay({...replay,attempts:1,now:39000}),false);assert.equal(canReplay({...replay,attempts:3,now:2000}),false);assert.deepEqual(duplicateMetrics([1,2,null]),{coverage:2/3,duplicateRate:1/2});assert.equal(shortage({...stock,incoming:12000}),0);});


test('budget boundary and expired quote', () => {
  const proposal = {sku:'MOZZ', grams:12000, supplierId:'s1'};
  assert.equal(authorizeProposal(proposal,stock,quote,6000,now).totalCents,6000);
  assert.throws(()=>authorizeProposal(proposal,stock,quote,5999,now),/budget/);
  assert.throws(()=>authorizeProposal(proposal,stock,{...quote,expiresAt:now},10000,now),/stale/);
});
test('zero shortage bypasses the reasoner', async () => {
  const rt = new MemoryRuntime();
  let calls = 0;
  const reasoner = { async propose() { calls++; return model.propose(); } };
  assert.equal(await rt.propose(p,{...stock,incoming:12000},quote,10000,now,reasoner),null);
  assert.equal(calls,0);
  assert.equal(rt.outbox().length,0);
});
test('state transition graph rejects unsupported moves', () => {
  assert.equal(transition('DISPATCHING','UNKNOWN'),'UNKNOWN');
  assert.equal(transition('UNKNOWN','CONFIRMED'),'CONFIRMED');
  assert.throws(()=>transition('PROPOSED','CONFIRMED'));
  assert.throws(()=>transition('CONFIRMED','DISPATCHING'));
  assert.throws(()=>transition('FAILED','APPROVED'));
});
test('receipt recovery preserves the full history and intent', async () => {
  const sim = await startSupplier();
  try {
    const rt = new MemoryRuntime();
    const id = await approved(rt);
    const s = new HttpSupplier(sim.origin);
    sim.dropAfterCommit();
    await dispatch(rt,s,id,()=>now,10000);
    await dispatch(rt,s,id,()=>now+100,10000,replay);
    const record = rt.view(p,id);
    assert.deepEqual(record.history.map(h=>h.to),
      ['APPROVED','DISPATCHING','UNKNOWN','DISPATCHING','CONFIRMED']);
    assert.equal(record.attempts.length,2);
    assert.equal(record.receipt?.intentKey,record.command.intentKey);
    assert.equal(sim.orders().length,1);
  } finally { await sim.close(); }
});
test('shortage calculation at input boundaries', () => {
  assert.equal(shortage(stock),12000);
  assert.equal(shortage({...stock,incoming:12000}),0);
  assert.equal(shortage({...stock,onHand:15000}),0);
  assert.throws(()=>shortage({...stock,onHand:-1}));
});
