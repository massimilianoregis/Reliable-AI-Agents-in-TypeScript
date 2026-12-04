# Chapter 21 — The Complete Production Workflow

Companion resources for *Reliable AI Agents in TypeScript*.

## Start here

From the repository root, use Node.js 22.16 or later. Run `npm test` for the integrated suite. For static checking run `npm install` and `npm run typecheck`.

- [Relevant implementation or design](../../tests/workflow.test.ts)
- [Integrated tests](../../tests/workflow.test.ts)
- [Coverage and limitations](../../docs/chapter-map.md)

## Focused test

```sh
node --experimental-strip-types --test --test-name-pattern="HTTP commit then disconnect" tests/workflow.test.ts
```

## Exercise

Run the complete suite; compare safe replay and non-idempotent lookup recovery.

## Expected result / solution guide

The modeled workflow contains ambiguity and preserves the single purchase under the stated contract.

## Scope and limitations

Integrated development milestone only; durable production integration remains unfinished.
