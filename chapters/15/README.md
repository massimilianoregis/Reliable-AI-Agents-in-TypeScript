# Chapter 15 — Security and Agent Permissions

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../src/workflow.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="tenant and capability guards" tests/workflow.test.ts
```

## Exercise

Try approving with a foreign tenant, then with no approval capability.

## Expected result / solution guide

Both are denied; foreign tenant cannot view the record.

## Scope and limitations

Principal fixtures are trusted; authentication, network controls and adversarial live-model evaluations are not implemented.
