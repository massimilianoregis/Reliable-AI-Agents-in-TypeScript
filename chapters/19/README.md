# Chapter 19 — Evaluating Agent Reliability

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/domain.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="replay budget and metrics preserve uncertainty" tests/workflow.test.ts
```

## Exercise

Calculate duplicateMetrics for [1,2,null].

## Expected result / solution guide

Verification coverage 2/3; duplicate rate 1/2 among verified intents.

## Scope and limitations

Synthetic measurement example, not production statistics.
