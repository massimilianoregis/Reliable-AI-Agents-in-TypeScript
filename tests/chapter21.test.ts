import test from "node:test";
import assert from "node:assert/strict";
import { MemoryRuntime, dispatch } from "../src/workflow.ts";
import { startSupplier, HttpSupplier } from "../simulators/supplier.ts";

test("10:17 — one intent, two attempts, one order", async () => {
  const sim = await startSupplier();
  try {
    const rt = new MemoryRuntime();
    const s = new HttpSupplier(sim.origin);
    const now = 1000; // logical clock; 10:17 is the story time
    const p = {
      tenantId: "r17", actor: "manager",
      capabilities: new Set(["reorder:propose", "reorder:approve"])
    };
    const stock = {
      sku: "MOZZ", onHand: 3000, demand: 10000,
      safety: 5000, incoming: 0, observedAt: now
    };
    const quote = {
      supplierId: "s1", centsPerKg: 500,
      currency: "USD" as const, expiresAt: 100000
    };
    const model = {
      async propose() {
        return { sku: "MOZZ", grams: 12000, supplierId: "s1" };
      }
    };
    const replay = {
      maxAttempts: 3, deadline: 50000, replayUntil: 40000,
      attemptBudget: 1000, deduplicates: true
    };

    // 1. One proposal, one approval, no supplier effect.
    const id = await rt.propose(p, stock, quote, 10000, now, model);
    assert.ok(id);
    const proposed = rt.view(p, id);
    assert.equal(proposed.state, "PROPOSED");
    assert.equal(proposed.command.grams, 12000);
    assert.equal(proposed.command.totalCents, 6000);
    assert.equal(sim.orders().length, 0);
    const approved = rt.approve(p, id, proposed.version, now);
    assert.equal(approved.state, "APPROVED");
    assert.equal(rt.outbox().length, 1);
    console.log("10:17 APPROVED | 12 kg | USD 60 | supplier orders=0");

    // 2. Supplier commits; restaurant loses the response.
    sim.dropAfterCommit();
    assert.equal(await dispatch(rt, s, id, () => now, 10000), true);
    const uncertain = rt.view(p, id);
    assert.equal(uncertain.state, "UNKNOWN");
    assert.equal(uncertain.receipt, undefined);
    assert.equal(uncertain.attempts.length, 1);
    const first = sim.orders()[0];
    assert.equal(sim.orders().length, 1);
    assert.equal(first.intentKey, approved.command.intentKey);
    console.log("attempt 1 UNKNOWN | no local receipt | supplier orders=1");

    // 3. Replay the recorded intent, not the model.
    assert.equal(await dispatch(rt, s, id, () => now + 100, 10000, replay), true);
    const restaurant = rt.view(p, id);
    assert.equal(restaurant.state, "CONFIRMED");
    assert.equal(restaurant.attempts.length, 2);
    assert.deepEqual(restaurant.command, approved.command);
    assert.deepEqual(restaurant.history.map(h => h.to), [
      "APPROVED", "DISPATCHING", "UNKNOWN", "DISPATCHING", "CONFIRMED"
    ]);

    // 4. Two independent observations, one business effect.
    const supplier = sim.orders();
    assert.equal(supplier.length, 1);
    assert.equal(sim.requests(), 2);
    assert.deepEqual(supplier[0], first);
    assert.deepEqual(restaurant.receipt, supplier[0]);
    assert.equal(restaurant.receipt?.id, "PO-1");
    assert.equal(await rt.propose(p, stock, quote, 10000, now + 100, model), null);
    console.log("restaurant CONFIRMED | receipt=PO-1 | attempts=2");
    console.log("supplier requests=2 | committed orders=1 | receipt=PO-1");
  } finally {
    await sim.close();
  }
});
