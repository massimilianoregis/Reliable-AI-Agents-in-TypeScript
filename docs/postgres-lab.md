# Durable recovery laboratory (Chapters 10–14)

Use Node.js 22.16+ and PostgreSQL 16. **Only use fresh, disposable databases.** The test applies both migrations and deliberately kills a worker. It is not a production migration tool.

```sh
npm install
docker run --rm -d --name reliable-ai-pg \
  -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=restaurant \
  -p 127.0.0.1:55432:5432 postgres:16
docker exec reliable-ai-pg pg_isready -U postgres
# Repeat the readiness check until it succeeds.
docker exec reliable-ai-pg createdb -U postgres supplier
export RESTAURANT_DB=postgres://postgres:lab@127.0.0.1:55432/restaurant
export SUPPLIER_DB=postgres://postgres:lab@127.0.0.1:55432/supplier
RUN_POSTGRES_LAB=1 npm run test:postgres
docker stop reliable-ai-pg
```

The two logical databases are separate but share a PostgreSQL instance; this does not test independent server failure or replication. The test is skipped unless RUN_POSTGRES_LAB=1. It requires fresh empty databases each run; stop and recreate the disposable container before repeating.

## Read the evidence

1. Two independent pools compete to approve the same revision; one wins and one outbox row exists. A separate duplicate proposal is rejected by the active-slot index. A deliberately aborted local transaction leaves the proposal unchanged.
2. A child Node process commits the dispatch claim and calls the supplier over loopback HTTP. The supplier commits its order to its own database. The child signals the test controller at an explicit barrier before writing any receipt.
3. The controller sends SIGKILL and observes process exit. It expires the claim in the test database (no random sleep) and moves the order to UNKNOWN. A stale completion is rejected.
4. The supplier HTTP server is recreated against the same database. A separate runtime connection looks up and validates the original receipt, records CONFIRMED and inserts the incoming reservation atomically. No second POST is sent.
5. The final state, stable command, history, incoming quantity and independently queried supplier row count are asserted.

Expected application output: `restaurant CONFIRMED; supplier committed orders=1; no replay`.

## Boundaries of this milestone

- The durable runtime accepts a prevalidated command and trusted principal, and implements a single dispatch followed by lookup-only recovery. It does not expose a production HTTP approval API.
- It does not yet implement durable replay, retention deadlines, an outbox relay, a recovery daemon, automated inventory planning against reservations, or full authentication. The fixed supplier customer is a test fixture.
- Expiry is deliberately forced in the test database. It tests stale-write fencing, not real-time scheduling accuracy.
- Real database outage, ambiguous COMMIT acknowledgement, supplier concurrency stress and independent database-server failover remain additional exercises.
- Check the exact commit's GitHub Actions result before treating the test as verified.
