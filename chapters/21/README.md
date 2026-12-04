# Chapter 21 — The Complete Production Workflow

## Return to 10:17

Run from the repository root with Node.js 22.16 or later:

```sh
node --experimental-strip-types --test tests/chapter21.test.ts
```

The [complete executable lab](../../tests/chapter21.test.ts) follows one 12 kg mozzarella purchase through proposal, approval, a real loopback HTTP disconnect after the simulated supplier commits, and safe replay of the same intent.

Expected application output (the test runner also adds its own diagnostics):

```text
10:17 APPROVED | 12 kg | USD 60 | supplier orders=0
attempt 1 UNKNOWN | no local receipt | supplier orders=1
restaurant CONFIRMED | receipt=PO-1 | attempts=2
supplier requests=2 | committed orders=1 | receipt=PO-1
```

## Make the evidence fail

In the final verification block, temporarily change `assert.equal(supplier.length, 1)` to `assert.equal(supplier.length, 2)`. Run the test again. It must fail: the independently observed supplier ledger contains one order, not two. Restore the original assertion and rerun. This checks the observation, not a deliberately broken runtime. To reproduce an unsafe implementation, use [Chapter 1](../01/).

## Compare recovery strategies

Run `npm test` to include the non-idempotent supplier case. Its ambiguous write cannot be replayed automatically; lookup may later resolve it.

## Scope

This lab uses a real local HTTP connection, a scripted model, trusted principal and clock fixtures, and in-memory records on both sides. The supplier does not persist across process restarts. For a separate persistent lookup-only crash scenario, use the [PostgreSQL laboratory](../../docs/postgres-lab.md). Production authentication and actual supplier contracts remain separate acceptance gates. See [coverage and limitations](../../docs/chapter-map.md).

The [durable lab](../../docs/postgres-lab.md) now includes a second scenario with a lost response and persistent replay claim. It complements rather than replaces the original narrative lab.
