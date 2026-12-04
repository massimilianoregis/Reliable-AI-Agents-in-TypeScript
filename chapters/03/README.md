# Chapter 3 — Autonomy vs. Determinism

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/domain.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="budget boundary and expired quote" tests/workflow.test.ts
```

## Exercise

Try a 12 kg proposal priced at $5/kg against budgets of 6000 and 5999 cents.

## Expected result / solution guide

The first passes; the second throws a budget error. A quote expiring now is rejected.

## Scope and limitations

Trusted stock and quote fixtures are not a validated remote inventory adapter.
