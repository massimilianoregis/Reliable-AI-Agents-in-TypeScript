# Chapter 9 — Timeouts, Retries, and Uncertain Outcomes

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

Set now to 39000, replayUntil to 40000 and attemptBudget to 1000.

## Expected result / solution guide

Replay is denied at the strict deadline boundary; exhaustion of maxAttempts also denies replay.

## Scope and limitations

Deadline inputs are trusted fixtures; derive them from durable first-dispatch time in production.

The [durable replay lab](../../docs/postgres-lab.md) persists the first claim deadline and attempt count, and tests expired and exhausted replay budgets. The local deadline does not enforce a real provider's processing time.
