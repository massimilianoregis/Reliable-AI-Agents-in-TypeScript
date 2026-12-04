# Chapter 12 — Recovering After a Crash

Start with [the PostgreSQL recovery laboratory](../../docs/postgres-lab.md) and [the executable test](../../tests/postgres.test.ts). The worker is killed after the supplier commits but before the local receipt is saved. Inspect the stale claim rejection, UNKNOWN transition, lookup and one committed supplier order. The SIGKILL scenario intentionally uses lookup, without replay. A second scenario exercises bounded replay after a lost HTTP response, using independent runtime connections.
