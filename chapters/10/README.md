# Chapter 10 — Durable Execution

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../migrations/001_initial.sql)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

No executable acceptance test for the durable/operational exercise is provided yet.

## Exercise

Apply the design migration in a disposable PostgreSQL database. Implement atomic claim, attempt and history writes; terminate the process after the claim.

## Expected result / solution guide

A new process can recover the same command/key. Rollback leaves no partial attempt or history; expired claim is uncertain.

## Scope and limitations

Design exercise only: no PostgreSQL adapter or executed database acceptance tests in this edition.
