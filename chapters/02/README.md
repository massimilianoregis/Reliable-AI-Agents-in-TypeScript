# Chapter 2 — Anatomy of a Reliable Agent

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/workflow.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="proposal cannot authorize or dispatch" tests/workflow.test.ts
```

## Exercise

Return a proposal with `approved: true` and a foreign tenant ID. Inspect the saved state and outbox.

## Expected result / solution guide

Only the projected proposal is saved as PROPOSED; the outbox stays empty and claim returns null.

## Scope and limitations

Deploying separate credentials and service identities is a production exercise.
