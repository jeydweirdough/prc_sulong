# Sulong

**Prepare. Progress. Prevail.**

Sulong is an independent LET (Licensure Examination for Teachers) review platform. It is not affiliated with the PRC.

It is a monorepo with a Next.js PWA (`apps/web`) and a Rust/Axum modular-monolith API (`apps/api`) on PostgreSQL.

## Run locally

Prerequisites:

- Node 24 and pnpm 10.
- Rust with the GNU toolchain (`~/.cargo/bin`) and MinGW (`~/scoop/apps/mingw/current/bin`) on PATH.
- PostgreSQL.

```bash
# 1. Database. Local dev cluster on port 54329, or put your Neon URL in apps/api/.env
pg_ctl -D .devdata/pg -o "-p 54329" -l .devdata/pg.log start

# 2. API. Runs migrations on start; sample content only when SEED_SAMPLE_DATA=true
cp apps/api/.env.example apps/api/.env   # then edit
cd apps/api && cargo run                 # http://127.0.0.1:8080, OpenAPI at /api/openapi.json

# 3. Web
pnpm install
pnpm dev:web                             # http://localhost:3000 (proxies /api to the API)
```

The first admin account is created from `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`. Change that password immediately on any shared environment.

### Using Neon

1. Set `DATABASE_URL=postgresql://…neon.tech/…?sslmode=require` in `apps/api/.env`.
2. Set `SEED_SAMPLE_DATA=false` for any database real learners will use.
3. Start the API. Migrations apply automatically.

## Checks

| Command | What it runs |
|---|---|
| `pnpm test:api` | Rust unit and integration tests. Integration tests need Postgres and create `sulong_test`. |
| `pnpm --filter @sulong/web lint`, then `typecheck`, `test`, `build` | Web lint, types, Vitest tests and the production build. |
| `pnpm gen:contracts` | Regenerates `packages/contracts` from the running API's OpenAPI. |
| `pnpm test:e2e` | Playwright tests. Needs the API and web app running, plus `E2E_EMAIL` and `E2E_PASSWORD`. |
| `k6 run tests/perf/exam-load.js` | Load test. Run it against staging only. |

CI (`.github/workflows/ci.yml`) runs the API and web checks on every push and pull request.

## Documentation

| Topic | Location |
|---|---|
| Product rules | `PRODUCT.md` |
| Design (IA, journeys, wireframes, visual direction) | `docs/design/` |
| API contract | `docs/architecture/api-contract.md` |
| Architecture decisions | `docs/architecture/decisions.md` |
| Verified LET rules | `docs/requirements/let-exam-rules.md` |
| App-specific notes | `apps/api/README.md`, `apps/web/README.md` |
