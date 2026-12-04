# Chapter 13 — Reconciliation and Compensation

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/workflow.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="non-idempotent supplier: do not replay" tests/workflow.test.ts
```

## Exercise

Use a non-idempotent supplier, drop the response after commit and hide lookup temporarily.

## Expected result / solution guide

No second purchase request; UNKNOWN remains until the original receipt becomes visible.

## Scope and limitations

Cancellation and compensation are separate design exercises, not implemented endpoints.
