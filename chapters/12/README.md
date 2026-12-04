# Chapter 12 — Recovering After a Crash

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/workflow.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="expired claim fences old completion" tests/workflow.test.ts
```

## Exercise

Claim, commit at the supplier, expire the local claim and try to save using its old version.

## Expected result / solution guide

Stale completion is rejected. Lookup reconciles the original receipt; supplier count is one.

## Scope and limitations

Simulated lease expiry, not a real process-kill experiment. Repeat with independent processes and durable databases.
