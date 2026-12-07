# Backend architecture

The backend (`backend/`, NestJS 11) is one codebase that runs as several process
types, organised as a modular monolith with a hexagonal (ports and adapters)
layout inside each module. Everything runs locally for now; nothing here needs a
cloud service.

## Layout

```
backend/src/
├── main.ts                 # HTTP process (api role, plus any other roles in PROCESS_ROLES)
├── worker.ts               # Background process: scheduler / ingest-worker / metrics-worker
├── app.module.ts
├── shared/                 # Cross-cutting technical pieces, no business rules
│   ├── config/             # PROCESS_ROLES parsing
│   ├── database/           # PrismaService
│   ├── redis/              # Optional ioredis client (REDIS token, null when REDIS_URL is unset)
│   ├── messaging/          # MessageBus port + Kafka and in-memory adapters, topics, events
│   ├── cache/              # In-process LRU
│   ├── errors/             # ApplicationError (kind → HTTP status)
│   ├── http/               # Global exception filter, @CurrentUser
│   └── health/             # /api/health and /api/health/ready
└── modules/
    ├── auth/  exchanges/  sync/  portfolio/  trades/  prices/
    └── market-data/  metrics/
```

Every module follows the same shape:

```
modules/<context>/
├── domain/                 # Pure TypeScript: types, calculations, rules. No Nest, no Prisma, no I/O.
├── application/
│   ├── ports/              # Abstract classes the application needs (repositories, gateways, caches)
│   └── *.service.ts        # Use cases, written against the ports only
├── infrastructure/         # Adapters that implement the ports: Prisma, CCXT, Binance, Redis, Kafka, cron, CLI
├── presentation/http/      # Controllers and request validation (zod)
└── <context>.module.ts     # Wiring: { provide: Port, useClass: Adapter }
```

Rules:

- **Dependencies point inwards.** `domain` imports nothing outside `domain`; `application` imports
  `domain` and its own `ports`; `infrastructure` and `presentation` import `application`.
- **Ports are abstract classes**, so they double as Nest DI tokens. A test swaps an adapter by
  providing a fake for the same class.
- **Errors**: use cases throw `ApplicationError` (`invalid`, `not-found`, `rate-limited`,
  `unavailable`); the global filter maps the kind to the HTTP status and returns `{ error: message }`.
  Controllers do not build HTTP exceptions themselves.
- **Small functions.** No function longer than about 25 lines; long computations are split into
  named steps in `domain/`.
- **Names in English**, files in kebab-case, one concept per file.

## Modules

| Module | What it owns | Main adapters |
|---|---|---|
| `auth` | Sessions, onboarding, account deletion | Better Auth, Prisma |
| `exchanges` | Exchange accounts, encrypted credentials, connection tests | CCXT, AES-GCM cipher, Prisma |
| `sync` | Pulling balances and trades from exchanges, snapshots | BullMQ queue (in-process without Redis), cron, Prisma |
| `portfolio` | Holdings, P&L, history | Prisma |
| `trades` | Trade history, average-cost P&L, trading stats | Prisma |
| `prices` | Price history for charts | Binance klines |
| `market-data` | Public time series: sources, ingestion runs, storage in year chunks | Source connectors, Prisma, Kafka consumer, cron, CLI |
| `metrics` | Metric definitions, risk models, dashboards (crypto, recession, liquidity), result cache | Market-data reader, Redis data version, tiered cache, Kafka consumer |

`metrics` reads series only through its `SeriesReader` port; the adapter calls the market-data
module. Market data does not know metrics exist: it publishes events, and metrics reacts.

## Process roles

`PROCESS_ROLES` (comma-separated) decides what a process runs:

| Role | Runs in | Does |
|---|---|---|
| `api` | `main.js` | HTTP API |
| `scheduler` | either | Cron that requests the daily ingest run (and the exchange sync cron) |
| `ingest-worker` | either | Consumes ingest jobs, fetches sources, writes series |
| `metrics-worker` | either | On a finished run, bumps the data version and warms the metrics cache |

Unset means every role in one process, which is what a single small deployment runs.
`worker.js` defaults to the three background roles and refuses `api`.

## Messaging

`MessageBus` is a port with two adapters:

- **Kafka** (`KAFKA_BROKERS` set): `@confluentinc/kafka-javascript`, at-least-once delivery,
  retries with backoff, then a dead-letter topic.
- **In-memory** (`KAFKA_BROKERS` unset): the same semantics in one process (one handler per
  group, per-key order, retries, dead letters), without persistence. Used by tests and by
  deployments without Kafka.

Topics (created by `infra/kafka/create-topics.sh`, listed in `shared/messaging/topics.ts`):

| Topic | Key | Partitions | Purpose |
|---|---|---|---|
| `market-data.ingest-requests` | source | 12 | One message per ingest job. Keying by source keeps each API's rate limit with one consumer. |
| `market-data.ingest-requests.dlq` | source | 1 | Jobs that failed every retry |
| `market-data.series-updated` | series id | 12 | One event per series written |
| `market-data.ingest-runs` | run id | 3 | One event when every job of a run has finished |

### Ingest flow

```
scheduler / CLI --enqueue
   │  IngestService.requestRun(): creates IngestRun(jobsTotal = N), publishes N jobs
   ▼
market-data.ingest-requests ──► ingest-worker × K  (group converge.ingest-workers)
   │  fetch source → write SeriesChunk rows → count job on the run
   │  the job that completes the run publishes the run event
   ▼
market-data.ingest-runs ──► metrics-worker  (group converge.metrics-cache)
      bump data version in Redis → recompute the risk dashboard and each metric's default view
```

Ingest scales by adding processes with the `ingest-worker` role (up to the 12 partitions);
`INGEST_WORKER_CONCURRENCY` (default 6) sets how many sources one process handles at once.

## Caching

Computed metrics go through `ResultCache`, implemented by `TieredResultCache`:

- L1 is an in-process LRU (15 min);
- L2 is Redis (24 h);
- keys carry the data version, so a new ingest run invalidates every instance at once without
  deleting keys.

Redis runs with `noeviction` because BullMQ must never lose keys. The cache keys expire on
their own.

## Running locally

```bash
docker compose up -d                       # Postgres :5434, Redis :6379, Kafka :9092 (+ topics)
docker compose --profile tools up -d       # optional Kafka UI on :8080
```

With `DATABASE_URL`, `REDIS_URL` and `KAFKA_BROKERS` pointing at those containers:

```bash
npm run start:dev -w backend                                              # api (all roles if PROCESS_ROLES is unset)
PROCESS_ROLES=ingest-worker KAFKA_CLIENT_ID=ingest-1 npm run start:worker -w backend
PROCESS_ROLES=ingest-worker KAFKA_CLIENT_ID=ingest-2 npm run start:worker -w backend
PROCESS_ROLES=scheduler,metrics-worker npm run start:worker -w backend
npm run ingest -w backend -- --enqueue                                    # request a run through Kafka
```

`/api/health` is liveness. `/api/health/ready` checks the database, Redis and the bus, and
returns 503 when one of them is down.

## Tests

`npm test -w backend` compiles with `tsconfig.test.json` and runs `node:test`. Domain code is
tested directly. Application services are tested with fake adapters for their ports. The
messaging tests run against the in-memory bus.
