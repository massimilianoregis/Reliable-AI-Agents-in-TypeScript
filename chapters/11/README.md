# Chapter 11 — Events, Queues, and the Transactional Outbox

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../migrations/001_initial.sql)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="double approval and outbox redelivery" tests/workflow.test.ts
```

## Exercise

Inspect the outbox schema. Implement a relay and kill it after broker acknowledgement but before publication status is saved.

## Expected result / solution guide

The event may be delivered twice; the consumer's guarded claim prevents a second execution claim.

## Scope and limitations

Memory test covers guarded redelivery only; durable relay and broker crash exercise not implemented.

The [PostgreSQL lab](../../docs/postgres-lab.md) also implements atomic approval and outbox insertion. The broker relay and its failure windows remain design exercises.
