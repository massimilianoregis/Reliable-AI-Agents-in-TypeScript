# Chapter coverage

| Chapters | Executable implementation or design |
|---|---|
| 1 | chapters/01/lab.test.ts (six tests) |
| 2–4 | proposal boundary, scripted reasoner, stock/policy; no inventory HTTP server or live provider adapter yet |
| 5–9 | HTTP receipt parser, state transitions, approval, key replay and retry predicate |
| 10–11 | SQL design migrations; memory-only state and outbox, no PostgreSQL adapter or broker |
| 12–14 | simulated lease expiry, lookup, active slot; no independent process crash or DB concurrency test |
| 15–16 | principal/capability guards and deterministic model fixtures; no authentication infrastructure or live evaluations |
| 17 | actual HTTP socket disconnect after simulated commit, malformed receipt, delayed lookup |
| 18–19 | in-memory history and duplicate metrics; no telemetry backend |
| 20 | deterministic shortage calculation, no shadow rollout implementation |
| 21–22 | integrated memory/HTTP suite and documented remaining production gates |
