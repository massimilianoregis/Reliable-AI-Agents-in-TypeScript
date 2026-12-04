# Chapter 6 — Workflows as State Machines

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/domain.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="state transition graph rejects unsupported moves" tests/workflow.test.ts
```

## Exercise

Attempt PROPOSED to CONFIRMED, then CONFIRMED to DISPATCHING.

## Expected result / solution guide

Both illegal transitions throw; DISPATCHING to UNKNOWN and UNKNOWN to CONFIRMED are legal structural edges.

## Scope and limitations

Database transition guards and history atomicity are not demonstrated by pure functions.
