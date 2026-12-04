# Reliable AI Agents in TypeScript

**Design, Test, and Recover Workflows That Call Real APIs**

Companion repository for the technical manual by Massimiliano Regis.

This repository contains development-edition teaching examples, not production-ready software. The restaurant replenishment case illustrates duplicate prevention, approvals, uncertain outcomes and recovery. No real supplier or paid model account is required.

## Run locally

Requires Node.js 22.16 or later.

```sh
npm install
npm test
npm run typecheck
```

The development edition includes the in-memory workflow and a separate PostgreSQL recovery and bounded-replay lab. See [durable recovery instructions](docs/postgres-lab.md). Production authentication, end-to-end provider deadline enforcement, outbox relay and live-model evaluation remain separate milestones.

See [chapter map](docs/chapter-map.md) for the scope of the examples. No final chapter tags have been published.
