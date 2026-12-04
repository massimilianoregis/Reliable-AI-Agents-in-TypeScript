# Chapter 5 — Tools Are Contracts

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../simulators/supplier.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="malformed receipt is ambiguous" tests/workflow.test.ts
```

## Exercise

Configure malformAfterCommit, dispatch, then perform lookup.

## Expected result / solution guide

State is UNKNOWN until the original valid receipt is reconciled; exactly one committed supplier order.

## Scope and limitations

The local contract is synthetic; verify each actual supplier independently.
