# Chapter coverage

| Chapters | Executable implementation or design |
|---|---|
| 1 | chapters/01/lab.test.ts (six tests) |
| 2–4 | proposal boundary, scripted reasoner, stock/policy; no inventory HTTP server or live provider adapter yet |
| 5–9 | HTTP receipt parser, state transitions, approval, durable replay claims and supplier key concurrency |
| 10–11 | PostgreSQL adapter, atomic approval/outbox insertion, durable claim and history; no broker relay |
| 12–14 | in-memory and PostgreSQL labs; SIGKILL after supplier commit, lookup recovery, concurrent approval and replay claims, reservation-aware planning; broader race and failover exercises remain |
| 15–16 | principal/capability guards and deterministic model fixtures; no authentication infrastructure or live evaluations |
| 17 | actual HTTP socket disconnect after simulated commit, malformed receipt, delayed lookup |
| 18–19 | in-memory history and duplicate metrics; no telemetry backend |
| 20 | deterministic shortage calculation, no shadow rollout implementation |
| 21–22 | integrated memory/HTTP suite, separate durable recovery lab and remaining production gates |
