# Chapter 20 — From Autonomous to Deterministic

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/domain.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="shortage calculation at input boundaries" tests/workflow.test.ts
```

## Exercise

Run shortage for the baseline, then with 12000 incoming and a negative input.

## Expected result / solution guide

12000, zero and rejection respectively.

## Scope and limitations

Shadow routing and policy rollout are design exercises.
