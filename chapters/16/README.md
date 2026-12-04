# Chapter 16 — Testing Non-Deterministic Systems

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../tests/workflow.test.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="malformed quantities, stale stock and forbidden supplier" tests/workflow.test.ts
```

## Exercise

Replace the reasoner with a scripted malformed or unauthorized output; rerun the policy tests.

## Expected result / solution guide

The deterministic application rejects invalid proposals regardless of model variability.

## Scope and limitations

Live-model quality evaluation is a separate, unexecuted exercise.
