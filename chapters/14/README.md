# Chapter 14 — Concurrency and Race Conditions

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/workflow.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="competing proposals share active slot" tests/workflow.test.ts
```

## Exercise

Launch two proposals for the same tenant/SKU with the same stock observation.

## Expected result / solution guide

Only one proposal reserves the active slot; confirmed incoming stock prevents an unnecessary replacement.

## Scope and limitations

Single-process guard only. Test the partial unique index and reservation transaction with independent PostgreSQL connections.
