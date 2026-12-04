# Chapter 7 — Human-in-the-Loop

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/workflow.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="double approval and outbox redelivery" tests/workflow.test.ts
```

## Exercise

Approve one proposal twice with the same revision, then claim twice.

## Expected result / solution guide

One history entry for approval, one event and one successful claim.

## Scope and limitations

Repeat with two independent PostgreSQL connections as a separate exercise.
