# Chapter 12 — Recovering After a Crash

Start with [the PostgreSQL recovery laboratory](../../docs/postgres-lab.md) and [the executable test](../../tests/postgres.test.ts). The worker is killed after the supplier commits but before the local receipt is saved. Inspect the stale claim rejection, UNKNOWN transition, lookup and one committed supplier order. This lab intentionally does not replay UNKNOWN writes.
