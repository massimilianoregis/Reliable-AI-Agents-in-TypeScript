# Chapter 17 — Fault Injection

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../simulators/supplier.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="HTTP commit then disconnect" tests/workflow.test.ts
```

## Exercise

Enable dropAfterCommit and dispatch twice under a safe replay contract.

## Expected result / solution guide

Two HTTP requests, one supplier order, original receipt recovered.

## Scope and limitations

Real local socket disconnect, in-memory supplier; no database/process restart claim.
