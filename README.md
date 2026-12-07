# Converge - Crypto Portfolio Aggregator

Converge has two parts: a portfolio aggregator that connects your exchanges (Binance, Coinbase, Kraken, Bybit, OKX, KuCoin, MEXC) into one view, and market metrics (risk, price, on-chain, derivatives) computed from public data. Macro and tools come next — see [docs/revamp/PLANO.md](docs/revamp/PLANO.md).

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16, React 19, TypeScript |
| Backend | NestJS 11, TypeScript |
| Database | PostgreSQL + Prisma ORM 7 |
| Styling | Tailwind CSS 4 |
| Auth | Better Auth (email/password, 2FA) |
| Exchange API | CCXT |
| Data Fetching | React Query |
| Charts | D3 |
| Validation | Zod |

## Features

- **Multi-Exchange Portfolio** - Aggregated holdings across 7 exchanges, live prices, allocation
- **P&L per asset** - Cost basis from synced trades (up to 5-year backfill), realised and unrealised P&L
- **Portfolio history** - Snapshots (24h, 7d, 30d, 90d, 1y), LTTB downsampling
- **Security** - AES-256-GCM encryption for API keys, read-only keys, 2FA, rate limiting
- **Market metrics** - 62 crypto charts (risk, regression, ROI, moving averages, technical analysis, on-chain, derivatives, sentiment) and a crypto risk dashboard; the full plan is in [the metric catalog](docs/revamp/catalogo-metricas.tsv)

## Project Structure

```
converge/
├── frontend/              # Next.js 16 (App Router)
│   ├── app/               # Pages and layouts
│   │   ├── dashboard/     # Authenticated dashboard pages
│   │   ├── sign-in/       # Auth pages
│   │   └── sign-up/
│   ├── components/        # React components + shadcn/ui
│   ├── hooks/             # Custom React hooks
│   └── lib/               # Services, types, utilities
├── backend/               # NestJS 11 API + workers (hexagonal, see docs/architecture.md)
│   └── src/
│       ├── main.ts        # HTTP process
│       ├── worker.ts      # Background process (scheduler, ingest and metrics workers)
│       ├── shared/        # Database, Redis, message bus (Kafka / in-memory), errors, health
│       └── modules/       # auth, exchanges, sync, portfolio, trades, prices, market-data, metrics
│                          #   each: domain/ application/(ports) infrastructure/ presentation/http/
├── infra/kafka/           # Topic definitions for the local Kafka
├── docker-compose.yml     # Local Postgres, Redis and Kafka
├── docs/                  # Architecture and the revamp plan
├── prisma/                # Database schema and migrations
└── package.json           # Monorepo root (npm workspaces)
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `*` | `/api/auth/*` | Better Auth (login, register, 2FA) |
| `POST` | `/api/auth/change-password` | Change password (Better Auth) |
| `DELETE` | `/api/auth/delete-account` | Delete account |
| `GET` | `/api/exchange-accounts` | List connected exchanges |
| `POST` | `/api/exchange-accounts` | Add exchange (validates credentials) |
| `PATCH` | `/api/exchange-accounts` | Update exchange credentials |
| `DELETE` | `/api/exchange-accounts` | Remove exchange |
| `GET` | `/api/portfolio` | Aggregated portfolio + P&L |
| `GET` | `/api/portfolio/history` | Historical snapshots (24h-all) |
| `GET/POST` | `/api/sync` | Check/trigger sync |
| `GET` | `/api/trades` | Trade history with filters |
| `GET` | `/api/market-data/series` | Catalog of stored series (`?source=`, `?q=`) |
| `GET` | `/api/market-data/series/:id` | One series (`?from=YYYY-MM-DD&to=`); `t` = days since 1970-01-01, `v` = values |
| `GET` | `/api/market-data/runs` | Recent ingestion runs |
| `GET` | `/api/metrics` | Catalog of computed metrics |
| `GET` | `/api/metrics/:slug` | One metric as a chart spec (`?asset=btc`, `?asset=gspc`, `?asset=us-ca` for per-state charts) |
| `GET` | `/api/metrics/dashboards/crypto-risk` | Crypto risk dashboard |
| `GET` | `/api/metrics/dashboards/recession-risk` | US recession risk (FRED, NBER) |
| `GET` | `/api/metrics/dashboards/liquidity-risk` | Macro liquidity risk |
| `GET` | `/api/health` | Liveness |
| `GET` | `/api/health/ready` | Readiness: database, Redis and message bus (503 if one is down) |

## Database Schema

Key models managed by Prisma:

- **User / Session / Account** - Authentication (Better Auth)
- **ExchangeAccount** - Exchange connections with encrypted API keys
- **Balance** - Current holdings per asset per exchange
- **Trade** - Trading history (deduplicated by exchange trade ID)
- **PortfolioSnapshot** - Daily portfolio value history
- **Series / SeriesChunk / IngestRun** - Market data: one row per series per year, plus an ingestion log
- **SyncLog** - Sync operation tracking

## Setup

### Prerequisites

- Node.js 20+
- Docker (for the local Postgres, Redis and Kafka), or your own PostgreSQL 14+

### Installation

```bash
# Clone and install
git clone <repo-url>
cd converge
npm install

# Local infrastructure: Postgres :5434, Redis :6379, Kafka :9092
docker compose up -d

# Configure environment
cp .env.example .env
# Edit .env with your values (see .env.example for all variables)

# Database setup
npx prisma migrate dev --name init
npx prisma generate

# Start development
npm run dev
```

This starts:
- Frontend on `http://localhost:3000`
- Backend on `http://localhost:4000`

### Environment Variables

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Auth secret (min 32 chars) |
| `BETTER_AUTH_URL` | App URL (`http://localhost:3000`) |
| `ENCRYPTION_KEY` | AES-256 key for API key encryption |
| `ENCRYPTION_SALT` | Salt for key derivation |
| `NEXT_PUBLIC_API_URL` | Backend URL (`http://localhost:4000`) |
| `REDIS_URL` | Optional. Sync queue (BullMQ) and the shared metrics cache |
| `KAFKA_BROKERS` | Optional. Kafka for ingest jobs and events; without it an in-memory bus is used |
| `KAFKA_CLIENT_ID` | Kafka client id of this process (default `converge`) |
| `PROCESS_ROLES` | `api`, `scheduler`, `ingest-worker`, `metrics-worker` (comma-separated; unset = all) |
| `INGEST_WORKER_CONCURRENCY` | Sources one ingest worker handles at once (default 6) |

### Common Commands

```bash
npm run dev              # Start both frontend + backend
npm run build            # Build both for production
npm run lint             # ESLint (frontend)
npx prisma studio        # Database GUI
npx prisma migrate dev   # Create migration
npm run test -w backend  # Backend unit tests (node:test)
```

### Market data

Series come from public sources (Coin Metrics Community, FRED, Yahoo, Shiller, blockchain.com, alternative.me, DefiLlama, Wikimedia, Binance futures, Deribit, IMF DataMapper, BIS policy rates, Zillow, Apple App Store RSS, SEC EDGAR company facts — the last needs `SEC_USER_AGENT` with a contact, as the SEC requires); the list lives in `backend/src/modules/market-data/infrastructure/sources/job-catalog.ts`. In production a cron ingests them daily at 06:20 UTC. To backfill or debug by hand:

```bash
npm run build -w backend
npm run ingest -w backend                        # incremental
npm run ingest -w backend -- --full              # refetch all history
npm run ingest -w backend -- --source fred,yahoo # only some sources
npm run ingest -w backend -- --job cm.onchain    # only some jobs (key prefix)
npm run ingest -w backend -- --enqueue           # publish the jobs to the ingest workers instead of running them here
```

Metrics are computed on request from the stored series and cached (in-process for 15 minutes, then Redis for 24 hours, keyed by a data version that every finished ingest run bumps). Each one is a `MetricDef` in `backend/src/modules/metrics/domain/definitions/` that returns a declarative chart (`backend/src/modules/metrics/domain/chart-spec.ts`, mirrored in `frontend/lib/metrics.ts`); the frontend draws every chart with the same components in `frontend/components/metrics/`. The slug of each metric matches the ITC chart it corresponds to in the catalog.

To try it without touching the shared database, use the Compose Postgres (`postgresql://converge:converge@localhost:5434/converge`), apply the migrations to it, and run the commands above with `DATABASE_URL` set to it. How the api, scheduler and workers split the work over Kafka is described in [docs/architecture.md](docs/architecture.md).

## Security

- Exchange API keys encrypted with **AES-256-GCM** before database storage
- Read-only API keys recommended (no trading/withdrawal access)
- **2FA** support via TOTP
- Session-based auth with 7-day expiration
- Rate limiting on sensitive endpoints
- Security headers (CSP, HSTS, X-Frame-Options)
- CORS configured per environment

## Deployment

### Docker (Backend)

```bash
cd backend
docker build -t converge-api .
docker run -p 4000:4000 --env-file ../.env converge-api
```

### Vercel (Frontend)

Deploy via Vercel with environment variables configured in the dashboard.

### Railway

```bash
railway link
railway add  # Add PostgreSQL
railway up
```

## Git Workflow

This project uses a **dev/master** branching strategy:

- `main` (master) - Production-ready code, protected branch
- `dev` - Active development branch

All development happens on `dev`. When changes are pushed to `dev` and pass CI checks (lint + build), they are automatically merged into `main` via GitHub Actions.

See `.github/workflows/ci.yml` for the full pipeline configuration.

## License

MIT

---

Built for crypto investors who want their portfolio and the market in one place.
