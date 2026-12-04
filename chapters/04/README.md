# Chapter 4 — Building the Restaurant Reorder Agent

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/workflow.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="zero shortage bypasses the reasoner" tests/workflow.test.ts
```

## Exercise

Set incoming to 12000 grams and count calls to the reasoner.

## Expected result / solution guide

No proposal and no model invocation; no outbox event.

## Scope and limitations

Inventory HTTP adapter and optional live provider adapter remain implementation exercises.
