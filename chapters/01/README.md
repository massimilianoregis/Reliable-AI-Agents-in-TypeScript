# Chapter 1 — The Order That Arrived Twice

Local simulator; no external API or credentials required. Use Node.js 22.16 or later.

```sh
npm test
npm install
npm run typecheck
```

The completed lab contains six tests, including two characterization tests that demonstrate defects. To reproduce the red regression test, change `assert.equal(supplier.orders.length, 2)` to expect `1` in the first test, run `npm test`, and then restore the assertion.

The simulator is in-memory and single-process; it does not establish durable or distributed exactly-once behavior.
