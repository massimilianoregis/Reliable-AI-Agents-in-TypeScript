# Chapter 18 — Observability and Auditability

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/workflow.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="receipt recovery preserves the full history and intent" tests/workflow.test.ts
```

## Exercise

Inspect history after lost response and replay.

## Expected result / solution guide

APPROVED, DISPATCHING, UNKNOWN, DISPATCHING, CONFIRMED; two attempts share the original intent.

## Scope and limitations

History is in memory; durable audit, logs and tracing backend are design work.
