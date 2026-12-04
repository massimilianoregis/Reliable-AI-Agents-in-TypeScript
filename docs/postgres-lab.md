# Durable recovery laboratory (Chapters 10–14)

Use Node.js 22.16+ and PostgreSQL 16. **Only use fresh, disposable databases.** The test applies all three migrations and deliberately kills a worker. It is not a production migration tool.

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

## Second experiment: replay and concurrency

The same test file also exercises a separate tenant with an explicitly configured replay contract. Read `migrations/003_replay_contract.sql` and `PostgresRuntime.claim`.

- The trusted contract is frozen with the proposal. The first claim persists a conservative replay deadline: the earlier of quote expiry and the configured window measured from first dispatch eligibility. Later claims preserve that deadline and count persisted attempts.
- Two reasoners reach a barrier before attempting to insert a proposal. An advisory transaction lock serializes the planning decision by tenant and SKU; the second planner observes the active workflow. The unique index is an additional backstop.
- After the first HTTP request commits and loses its response, the restaurant records UNKNOWN. Two independent pools race to claim the replay. Exactly one claim succeeds, using the original command and key.
- The second POST returns the original receipt. The stale version cannot save it. Confirmation and the incoming reservation commit atomically, and another planning call for the same shortage does not invoke the reasoner.
- Additional fixtures force the replay deadline into the past and exhaust the attempt budget. Both deny a new claim and preserve UNKNOWN.
- Two supplier HTTP servers backed by independent pools concurrently submit the same key. Both receive the same receipt, and the supplier ledger contains one row. Reusing the key with a different quantity is rejected.

Expected additional output: `durable replay: two attempts, one order; concurrent claims fenced`.

The simulator retains its key records indefinitely; the local replay window is deliberately more restrictive. A real provider's retention guarantee, network and processing bounds must be verified separately. A database claim does not prevent an arbitrarily paused worker from sending late. The teaching test dispatches immediately with a bounded HTTP timeout; production replay requires end-to-end deadline enforcement (including the provider or an equivalent contract), as well as a fresh authorization check where necessary.

## Boundaries of this milestone

- The durable runtime has a reservation-aware planning path using trusted stock and quote snapshots. A low-level prevalidated proposal fixture remains for focused tests. Neither is an authenticated production API.
- It implements guarded durable replay claims and a bounded lab contract. The original SIGKILL experiment still uses lookup; the replay experiment uses an actual HTTP response loss. A full worker daemon, broker relay, inventory receipt lifecycle, full authentication and real-provider retention enforcement remain future work. The fixed supplier customer is a test fixture.
- Expiry is deliberately forced in the test database. It tests stale-write fencing, not real-time scheduling accuracy.
- Real database outage, ambiguous COMMIT acknowledgement, controlled supplier rollback interleavings and broader concurrency stress and independent database-server failover remain additional exercises.
- Check the exact commit's GitHub Actions result before treating the test as verified.
