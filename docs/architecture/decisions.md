# Architecture decisions (API)

Short ADRs for the Rust API. Status: accepted, 2026-11-29.

## ADR-001: Modular monolith
One `sulong-api` binary. Domain modules (auth, users, catalog, questions, exams, attempts, gamification, learning, analytics, notifications, sync, audit, settings) each own `routes.rs`, `service.rs` and `repo.rs`; admin handlers live in `admin.rs`. This keeps the code simple to deploy, and the modules can split later along these seams.

## ADR-002: Runtime SQLx queries, TEXT+CHECK enums
We use `sqlx::query_as::<_, T>` with `FromRow` and binds, not the `query!` macros, so builds need no live DB or offline cache. Enums are `text` with `CHECK` constraints, which map to `String` without custom type plumbing. The database enforces invariants: FKs, CHECKs, a partial unique index for one live timed attempt, and an append-only trigger on `xp_ledger`.

## ADR-003: UUID v7 everywhere
The app uses `Uuid::now_v7()`. The DB default `sulong_uuid_v7()` is a portable SQL function, because Neon may run Postgres versions without the native `uuidv7()`. IDs that sort by time keep `(created_at, id)` cursor pagination index-friendly.

## ADR-004: Opaque sessions plus session-bound double-submit CSRF
A random 256-bit token goes in the `sulong_session` cookie (HttpOnly, SameSite=Lax); only its SHA-256 hash is stored. Expiry slides over 30 days, with at most one write per hour. CSRF: `X-CSRF-Token` must equal the `sulong_csrf` cookie, and for signed-in users it must also equal the token stored on the session. That stops cookie-tossing from sibling subdomains. No JWTs: sessions are revocable (password reset or suspension deletes them).

## ADR-005: Server-authoritative exam engine
`deadline_at` is fixed at start, and every payload carries `server_now`. Finalization is one transaction: grade from the pinned `question_version_id`, score, review queue, XP, goals, achievements, notifications. It runs under a per-user advisory lock and is idempotent (a no-op on finalized attempts). Three paths trigger it: submit, lazy finalize on read or write, and a 30 s sweeper. A single `item_dto` function decides answer visibility, so `end` and `after_submit` attempts never serialize `correct_key` or `explanation` before submission.

## ADR-006: Display keys for shuffled choices
`choice_order` stores the original keys in display order. Clients always see and send A–F by position; the server maps them back to original keys for storage and grading. Offline practice uses the original keys, unshuffled.

## ADR-007: XP as an idempotent ledger
Each award has a deterministic `idempotency_key`, for example `correct_answer:{user}:{question}:{day}`, `practice_complete:{attempt}` or `goal:{goal}:{user}:{period}`, inserted with `ON CONFLICT DO NOTHING`. Replays, retries and sweeper races cannot double-award. Daily caps are checked against the ledger under the per-user lock.

## ADR-008: Idempotency table for retried mutations
`idempotency_keys(user_id, op_id)` stores the scope and response for answer saves, submits and practice sync. Reusing an `op_id` for a different scope returns 409. Rows older than 7 days are purged by the sweeper.

## ADR-009: Learner-day clock
Day boundaries for caps, streaks, goals, attempt periods and review due dates use a fixed offset (`APP_TZ_OFFSET_MINUTES`, default +08:00 Manila) rather than per-user time zones, because all LET learners share it.

## ADR-010: TLS and toolchain
sqlx uses `tls-rustls` (ring) so Neon `sslmode=require` works without OpenSSL. On the Windows GNU dev box this needs a full MinGW (`gcc`, `as`, `dlltool`); the rustup-bundled one can only link. Production builds on Debian (see `apps/api/Dockerfile`).

## ADR-011: Configuration in the database
XP values and caps, the level curve, ranks, goals, achievements, rewards, exam configs and readiness parameters are rows that admins edit. Each change is versioned where results depend on it (`exam_configs`, `question_versions`) and audit-logged. Migrations only seed defaults.

## ADR-012: In-memory rate limiting
A token bucket keyed by `route:ip:email` (5/min) is enough for one instance and needs no extra crate. It is listed as a known limitation for horizontal scaling.
