# sulong-api

Rust backend for Sulong. It implements `docs/architecture/api-contract.md` (v1): Axum 0.8, Tokio, SQLx 0.8 (runtime queries only), Argon2id and utoipa 5.

## Run (Windows dev box)

```bash
export PATH="$HOME/.cargo/bin:$HOME/scoop/apps/mingw/current/bin:$PATH"   # mingw: gcc/as/dlltool for ring + windows-link
pg_ctl -D .devdata/pg -o "-p 54329" -l .devdata/pg.log start             # from repo root, if Postgres is down
cd apps/api
cargo run                     # applies migrations, bootstraps admin, serves on API_BIND
cargo test                    # unit + integration (creates/migrates sulong_test)
cargo fmt && cargo clippy --all-targets -- -D warnings
```

- **Toolchain note:** the GNU toolchain's bundled mingw can only link. It has no `as`, so `dlltool` cannot build import libraries, and there is no `gcc` for `ring`. Install a full MinGW (`scoop install mingw`) and put it on PATH.
- **Endpoints:**
  - OpenAPI: `GET /api/openapi.json`
  - Health: `GET /healthz`
  - API: `/api/v1/*`
- **Dev admin:** created at startup from `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`, but only if no admin exists. The values are in `.env`.

## Environment

| Var | Default | Notes |
|---|---|---|
| `DATABASE_URL` | required | Neon: add `?sslmode=require` (sqlx uses rustls) |
| `API_BIND` | `127.0.0.1:8080` | |
| `APP_ORIGIN` | `http://localhost:3000` | Used for links in emails |
| `COOKIE_SECURE` | `true` | Set `false` only for local http |
| `TRUST_PROXY` | `false` | Uses the first `X-Forwarded-For` hop as the client IP (rate limits, audit). Set `true` behind Next or another proxy. |
| `APP_TZ_OFFSET_MINUTES` | `480` | Learner-day boundary (Asia/Manila) for caps, streaks, goals and review dates |
| `MAX_BODY_BYTES` | `1048576` | The CSV import route allows 5 MiB |
| `RUN_SWEEPER` | `true` | 30 s expiry sweeper |
| `DB_MAX_CONNECTIONS` | `10` | |
| `SEED_SAMPLE_DATA` | `false` | `true` applies `database/seeds/dev_sample.sql` once (dev/demo only) |
| `TEST_DATABASE_URL` | `…/sulong_test` | Integration tests |

## Architecture

The API is a modular monolith. Each domain module owns `routes.rs` (thin handlers plus utoipa docs), `service.rs` (rules) and `repo.rs` (SQL). Admin handlers live in `admin.rs`. Every query is parameterized `sqlx::query_as` with `FromRow`.

| Module | Owns |
|---|---|
| `http/` | Router, security headers, request id, trace, body limit, timeout, CSRF middleware, `CurrentUser`/`AdminUser`/`ClientMeta` extractors, sliding-session cookie refresh, cursor pagination, token-bucket rate limiter, OpenAPI merge |
| `auth` | Sign-up/in/out, CSRF issue, email verify plus resend (60 s cooldown), forgot/reset (revokes sessions), Argon2id, admin bootstrap |
| `users` | `/me/profile` (setup), `/admin/users` |
| `catalog` | Specializations, `/admin/subjects`, `/admin/topics` (+ competencies) |
| `questions` | Bank, immutable versions with content hash, publish/archive, duplicate check, CSV import preview/commit |
| `exams` | Exam cards, modes, detail and rules, track filter, attempt limits, versioned configs (admin) |
| `attempts` | Examination engine: start, state, answer, position, submit, finalize, results, review, `/me/attempts`, admin monitor, sweeper, scoring |
| `gamification` | XP ledger and awards, levels, ranks, streaks, goals, achievements, rewards, leaderboard, admin config |
| `learning` | Spaced-repetition review queue, Review sets, weak topics |
| `analytics` | Readiness, `/me/overview`, `/me/analytics`, `/admin/overview` |
| `notifications` | Notifications, announcements (+ admin) |
| `sync` | Offline practice download and sync |
| `audit` | `record()` in the same transaction as each admin mutation (before/after), `/admin/audit-logs` |
| `settings` | `system_settings` typed reads, `/admin/settings` |

Migrations live in `database/migrations` and are embedded with `sqlx::migrate!`. They hold only schema and reference data:

- `0001` schema
- `0002` XP, levels, ranks, goals, achievements, rewards, settings
- `0003` subjects and topics
- `0004` the system Review exam

### Sample data (dev and demo only)

The sample questions and exams live in `database/seeds/dev_sample.sql`, never in migrations. The API applies the file at startup only when `SEED_SAMPLE_DATA=true`.

- **Contents:** 64 questions marked "Sulong sample item (not official)", plus sample Practice, Challenge and Mock Board exams. The Mock Board exams use real durations and reduced item counts, labelled in the title.
- **Idempotent:** the file runs once, in one transaction, under an advisory lock, and records the marker `system_settings.dev.sample_seed` in the same transaction.
- **Tests:** the integration tests apply it to `sulong_test`.

## Rules implemented

- **Time:** `deadline_at` is fixed at start, and every attempt payload carries `server_now`.
- **Expiry:** overdue attempts are finalized lazily on any read or write, and by the 30 s sweeper. Answers after the deadline return `attempt_closed`.
- **Answer visibility:** `item_dto` is the single gate. It shows `correct_key` and `explanation` only for `immediate` attempts on answered items. `end` and `after_submit` attempts expose them only through `/review` after submission. Tests assert the raw JSON never contains them.
- **Idempotency:**
  - Answer saves are idempotent by `op_id` (or the `Idempotency-Key` header) and return the stored response.
  - Submit is idempotent for any key or none, and returns the same result.
  - Practice sync is idempotent by `op_id`.
- **Concurrency:**
  - A per-user advisory lock serializes attempt creation and finalization.
  - A partial unique index allows one live challenge or mock_board attempt per learner.
  - Attempt limits are enforced per day, week or month in learner time.
- **Randomization:** question and choice order are shuffled per config and stored (`choice_order`). Clients see display keys A–F, and the server maps them back to the original keys.
- **Scoring:** `round(correct/total*100)`, with unanswered counted as incorrect. Challenge and Mock Board pass at `passing_score` (75); Practice and Review have `passed: null`.
- **XP:** append-only ledger (a trigger blocks UPDATE and DELETE) with unique idempotency keys.
  - `correct_answer` is awarded once per question per day, up to `daily_cap`.
  - Other events: `practice_complete`, `mock_pass`, `score_90_bonus`, `subject_mastery`, and `daily_goal`/`weekly_goal` using the goal's `xp`.
  - A Mock Board exam passed within the last 7 days earns no XP on repeat.
- **Goals:** progress advances on finalization. Daily targets scale with `daily_goal_size` (light ×0.5, intensive ×2).
- **Streak:** based on `study_days` (any answer). It tolerates one rest day per rolling 7.
- **Review queue:**
  - An incorrect answer schedules the question for tomorrow.
  - A correct answer in Review doubles the interval (1, 2, 4, 8, 16 days); a correct answer at 16 removes it.
- **Readiness:**
  - Locked until one Mock Board exam has finished.
  - Each part blends a recency-weighted mock mean (decay 0.8) with practice and challenge accuracy at weight 0.25.
  - PRC weights apply per track, the band is `max(3, 12-exams)`, and parts below the 50% floor are flagged.
- **Security:**
  - Session cookie: HttpOnly, SameSite=Lax, Secure from config, 30-day sliding expiry. Only the SHA-256 hash is stored.
  - CSRF: double-submit, also bound to the session.
  - Rate limits: 5/min per IP+email on sign-in, sign-up, forgot and resend.
  - Auth failures return generic messages.
  - Admin access is deny-by-default (router middleware plus extractor).
  - Other users' attempts return 404.
  - Every admin mutation is audit-logged.

## Admin API notes

All routes are under `/api/v1/admin`. They require role `admin`, and every mutation is audit-logged in the same transaction with before and after values. The full shapes are in `/api/openapi.json`.

- **Questions (`/questions`):**
  - Bodies take `tags: [string]`: at most 20, 1 to 40 characters each, stored lower-case and de-duplicated in `text[]` with a GIN index.
  - The list filters are `q`, `subject_id`, `topic_id`, `difficulty`, `status`, `tag` (exact) and the cursor.
  - **Publish** returns 422 `validation_failed` with `fields.source` when the current version has no non-empty `source`.
- **CSV import (`/questions/import`):**
  - Upload a multipart `file` field, at most 5 MiB and 2000 rows.
  - Columns: `subject_code, topic_code, difficulty, stem, choice_a..choice_f, correct_key, explanation, hint, source, tags`. `choice_c..f`, `explanation`, `hint`, `source` and `tags` are optional; separate tags with `;`.
  - Commit with `POST /questions/import/{id}/commit`. The body `{ "include_warnings": false }` is optional, and so is the body itself. By default only `valid` rows are imported; `include_warnings: true` adds `warning` rows (possible duplicates).
- **Exams (`/exams`):**
  - Detail responses use the schema `AdminExamDetail { exam, configs[] }`, distinct from the learner's `ExamDetail`.
  - `PATCH /exams/{id}`: omitting `subject_id` keeps it, `null` clears it (rejected for `mock_board`), and an id sets it.
- **Attempts (`/attempts`):**
  - `GET` takes `status`, `exam_id`, `user_id` and the cursor.
  - `POST /attempts/{id}/extend` takes `{ minutes: 1..120, reason: string (1..500, required) }` and returns `{ id, previous_deadline_at, deadline_at, server_now }`.
  - Extend works only on live timed attempts; others return 409 (`attempt_closed`, or `conflict` when untimed). It is audit-logged with the reason and notifies the learner, who sees the new `deadline_at` on the next read.
- **Reports:** `GET /reports?from=&to=&subject_id=` takes inclusive learner-local dates, defaulting to the last 30 days, with a maximum of 366 days.
  - It returns `{ from, to, attempts_by_day:[{date,count,avg_score|null}], pass_rate_by_mode:[{mode,attempts,passed}], subject_accuracy:[{subject,kind,accuracy_pct,answers}], score_distribution:[{bucket,count}] }`.
  - `pass_rate_by_mode` covers challenge and mock_board only. `score_distribution` has 10 buckets, "0-9" to "90-100".
  - Everything is computed in SQL over finished attempts, by `submitted_at`.
- **Audit logs:** `GET /audit-logs` filters by `actor_id`, `entity_type`, `action` (exact) and `from`/`to` (inclusive local dates), plus the cursor.
- **Users:** `GET /users` filters by `q`, `role`, `status` (`active` | `suspended`) and the cursor.
- **Settings:** `PUT /settings` takes a `{key: value}` map and accepts only these keys, with types and ranges checked:
  - `readiness.passing_mark` and `readiness.part_floor`: integers 0..100.
  - `readiness.mock_recency_decay`: 0.01..1.
  - `readiness.practice_weight`: 0..10.
  - `mastery.min_answers`: 1..100000.
  - `mastery.accuracy_pct`: 0..100.
  - `review.set_size`: 1..100.
  - Unknown keys and the read-only `dev.sample_seed` marker return 422 with `fields.<key>`.

## Known limitations

- The rate limiter is in-memory (single instance). With several instances, move it to Postgres or Redis.
- The email sender is a trait. Only the dev `LogMailer` (link logged via tracing) and the test `MemoryMailer` exist; no real provider is wired.
- Goal progress, XP and achievements update at finalization. Answers in an unfinished attempt don't count toward goals, although they do count for the streak.
- The readiness `change_pct` compares against the estimate without the latest mock. `evidence.exams` counts finished Mock Board and Challenge attempts.
- The Dockerfile and compose file are untested (no Docker on the dev box).
- **Future work:** attempt integrity flags (tab switches, focus loss, answer-rate anomalies) are not implemented yet. Monitoring offers only the live list and time extensions.
