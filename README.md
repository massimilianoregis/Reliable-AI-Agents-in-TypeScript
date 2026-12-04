# Reliable AI Agents in TypeScript

**Design, Test, and Recover Workflows That Call Real APIs**

Companion repository for the technical manual by Massimiliano Regis.

This repository contains development-edition teaching examples, not production-ready software. The restaurant replenishment case illustrates duplicate prevention, approvals, uncertain outcomes and recovery. No real supplier or paid model account is required.

## Run locally

Requires Node.js 22.16 or later.

```sh
npm test
npm install
npm run typecheck
```

The development edition contains a scripted reasoner, in-memory workflow and local HTTP supplier simulator. PostgreSQL migrations are design examples; durable storage, multi-process recovery, production authentication and live-model evaluations are not yet verified.

See [chapter map](docs/chapter-map.md) for the scope of the examples. No final chapter tags have been published.
