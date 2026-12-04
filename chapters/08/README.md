# Chapter 8 — Idempotency and Duplicate Prevention

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../simulators/supplier.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="same key conflicts on changed payload" tests/workflow.test.ts
```

## Exercise

Send a command twice with one key, then change its quantity; finally use a distinct key.

## Expected result / solution guide

Same body returns original receipt; conflicting body creates no effect; distinct key creates a second order.

## Scope and limitations

Supplier SQL uniqueness and retention need actual database/contract tests.

The [PostgreSQL lab](../../docs/postgres-lab.md) also races duplicate POSTs through two independent supplier pools and rejects a conflicting payload. Controlled rollback interleavings and actual provider retention remain exercises.
