# @sulong/web

The learner PWA for Sulong (Next.js 16 App Router, TypeScript strict, Tailwind v4, shadcn/ui primitives restyled from our tokens, TanStack Query, Zustand, Zod, Dexie, Recharts, Serwist). The Rust API is the only authority for business logic; this app has no API routes with logic.

## Run

```bash
pnpm install                          # from the repo root
cd apps/api && cargo run              # API on 127.0.0.1:8080 (Postgres on 54329)
pnpm --filter @sulong/web dev         # http://localhost:3000
```

- `/api/*` is rewritten to `${API_ORIGIN:-http://127.0.0.1:8080}/api/*`, so the browser stays same-origin and cookies work.
- **Sample data:** `pnpm --filter @sulong/web dev:mock` (sets `NEXT_PUBLIC_API_MOCK=1`) serves a browser-side mock of the v1 contract with clearly labelled sample data. Add `?mock=first|returning|progress|expired` to any URL to switch scenario. It is off by default and compiled out of production builds (`NODE_ENV` is inlined; verified absent from `.next/static`).
- Checks: `pnpm --filter @sulong/web lint | typecheck | test | build`.
- Types: `pnpm gen:contracts` (`packages/contracts/scripts/gen.mjs`) regenerates `packages/contracts/src/generated.ts` from `/api/openapi.json`. `packages/contracts/src/index.ts` holds the hand-mirrored types the app imports.
- E2E (needs the API and a learner who finished setup): `cd tests/e2e && pnpm install --ignore-workspace`, then `E2E_EMAIL=... E2E_PASSWORD=... E2E_CHANNEL=chrome pnpm test` (`E2E_BASE_URL` to target a running server; otherwise it runs `next start`).

## Layout

```
src/app            routes: (auth) public shell, (learner) AppShell, (focus) exam shell, admin (AdminShell), ~offline, serwist/[path] (service worker file), manifest
src/features/<f>/{components,hooks,api,types}
  auth           session hooks, guards, A01–A06 forms
  overview       B01
  exams          B02 Exam Selection, B03 Subject Selection, B04 Exam Overview, B10 Practice
  examination    B05 Examination, B06 navigator, B07 submit dialog, timer, session hook, Zustand store
  results        B08 Exam Results, B09 Answer Review
  review         B11 Review, ReviewTopicItem
  progress       B12/B13 Goals, B17 Analytics (readiness, Recharts trend), B18 History
  rewards        B14 Achievements, B15 Leaderboard, B16 Rewards, ProgressSummary
  profile        A07 Learner Setup, B19 Profile, B21 Settings
  notifications  B20
  offline        B22 Offline Library and the offline practice runner
src/shared/ui          Button, Field, Section, StatusTag, ProgressBar, Skeleton, EmptyState/ErrorState, Sheet, Dialog, Tabs, Table, Switch, Oval
src/shared/components  AppShell (bottom nav < 768, 80 px rail 768–1199, 240 px sidebar ≥ 1200, one nav config), TopBar, ConnectivityStrip, ExamInProgressStrip, Providers
src/shared/content     the single source for terminology, motivational messages and status labels
src/shared/lib         api client, query keys, formats, server time, connectivity store, offline (Dexie), dev mock
src/styles/tokens.css  visual tokens (light and dark)
```

## State

- **Server state:** TanStack Query (`shared/lib/query.ts` holds every key). Queries use `networkMode: offlineFirst`.
- **Exam UI state:** Zustand (`features/examination/hooks/exam-store.ts`): position, navigator and dialog state, save status. Answers live in the query cache and are patched optimistically.
- **API client** (`shared/lib/api.ts`): relative `/api/v1`, `credentials: "include"`, fetches the CSRF token once and sends `X-CSRF-Token` on mutations (refreshes once on a CSRF 403), parses the error envelope into `ApiError`, and sends `Idempotency-Key` for retryable mutations.
- **Guards:** `src/proxy.ts` redirects requests without a `sulong_session` cookie to `/sign-in`; `Guard` checks `/auth/me` for setup completion and role (`/admin` requires `admin`).

## Admin portal (`/admin`, C01–C23)

- **Access:** `app/admin/layout.tsx` wraps every route in `AdminGuard` and `AdminShell`. Signed-out users go to sign-in, and learners get a 403 page. The API enforces admin-only access too.
- **Shell** (`features/admin/components/shell`):
  - `admin-nav.ts` drives the sidebar (≥ 1024 px), the menu sheet (< 1024 px) and the breadcrumbs.
  - The groups follow IA §4: Overview, then Content, Learners, Motivation and System.
- **Routes:**

  | Group | Routes |
  |---|---|
  | Overview | `/admin` (C01) |
  | Users | `/admin/users`, `/admin/users/[id]` (C02, C03) |
  | Subjects | `/admin/subjects`, `/admin/subjects/[id]` (C04; C05 topics with nested competencies) |
  | Question Bank | `/admin/questions`, `/admin/questions/new`, `/admin/questions/[id]`, `/admin/questions/import` (C06–C08) |
  | Exams | `/admin/exams`, `/admin/exams/new`, `/admin/exams/[id]`, `/admin/exams/[id]/results`, `/admin/exams/monitoring`, `/admin/attempts/[id]` (C09–C13) |
  | Reports | `/admin/reports` (C20) |
  | Motivation | `/admin/goals` (C17), `/admin/achievements` (C16) |
  | Rewards | `/admin/rewards` (C18), with route tabs `xp` (C14), `ranks` (C15), `levels` and `leaderboard` (C19) |
  | System | `/admin/announcements` (C21), `/admin/audit-logs` (C22), `/admin/settings` (C23) |

- **Data:** `features/admin/api/admin.ts` provides three hooks. Admin queries use `networkMode: "online"` and keys under `qk.admin.*`.
  - `useCursorList` runs server-side filters with cursor Load More.
  - `useAdminQuery` handles single reads.
  - `useAdminMutation` invalidates the listed keys on success.
- **Patterns** (`features/admin/components/common.tsx`):
  - `AdminPage`: the page frame with the one h1.
  - `MutationFeedback`: inline success and error feedback for every mutation. Toasts are not used.
  - `ConfirmDialog`: for role changes, suspension, archive and delete.
  - `ContentStatusTag`, `FilterBar`, `StatList`, `LoadMore`.
  - Editors call `useUnsavedChanges(dirty)`. It guards reloads with `beforeunload` and in-app links with a capture-phase click check.
- **Rules mirrored client-side, with the API as the authority:**
  - `lib/question-schema.ts`: the draft rules from `check_content`, plus tags normalized like `normalize_tags` (at most 20, each 1–40 characters, lower-case and de-duplicated). Publishing also requires a source. The API enforces this too; its 422 `fields.source` is shown on the field.
  - `lib/levels.ts`: the step to level n+1 is `round(base*(1+g/100)^(n-1))` (minimum 1), and the thresholds are cumulative.
  - `lib/csv-template.ts`: builds the import template. Its columns run `choice_a` to `choice_f`, plus an optional `tags` column separated by `;`.
  - Settings: the key ranges from `apps/api/README.md`. The server's 422 `fields.<key>` is shown inline, and `dev.sample_seed` is read-only.
- **Server-side behaviour the UI relies on:**
  - Import commits valid rows only. Rows with warnings need "Also import rows with warnings", which sends `{ include_warnings: true }`.
  - Reports come from `GET /admin/reports`. Each chart has a "Show data table" alternative.
  - Extend Time calls `POST /admin/attempts/{id}/extend` after a confirmation step. A 409 shows as "attempt ended".
  - Sending `subject_id: null` on an exam update clears its subject. This is not allowed for Mock Board Exams.
- **Not configurable through the API:** the leaderboard, and subject weighting (the Exam Builder uses pool rule counts instead).
- **Types:**
  - `AdminExamDetail` is re-exported from the generated schema and narrowed in `exam-model.ts`.
  - `packages/contracts/scripts/gen.mjs` renames duplicate `operationId`s, with a warning. Without this, the generated file would not compile.

## Timer

Remaining time is `(deadline_at - server_now) - monotonic time since the response arrived` (`shared/lib/server-time.ts`). The device clock is never used. Screen readers hear the time only at 30, 10, 5 and 1 minute. The deadline shows Time's Up and routes to results; the server auto-submits.

## Offline and PWA

- **Service worker** (Serwist, `src/app/sw.ts`, served from `/serwist/sw.js`, production only): precaches the app shell and `/~offline`; API GETs are network-first with a cached fallback (CSRF never cached); documents fall back to `/~offline`. Sign-out clears the API cache and IndexedDB.
- **Answer queue** (Dexie `answerQueue`): an answer that cannot reach the server is stored keyed by `op_id` (enqueueing the same op is a no-op) and a newer answer for the same position supersedes older unsent ones. It flushes in order on reconnect; the header shows "Saved", "Saving…" or "Saved offline". Reloading resumes at `current_position` with queued answers overlaid.
- **Offline practice:** sets are downloaded from B10 into `practiceSets`. The runner scores locally for feedback only, stores a session with a fixed `op_id`, and syncs to `/practice/sync` when online. It shows "Waiting to sync" until the server confirms, and XP is shown only from the server's response.
- Manifest: `src/app/manifest.ts`, with icons in `public/icons`.

## Accessibility and motion

44 px minimum targets (48 px exam choices), visible 2 px focus rings, labelled landmarks, one h1 per page, and status always in text plus an icon. Exam choices are a radio group: arrows move, A–F select. Motion is limited to 150–200 ms state changes and is disabled under `prefers-reduced-motion`. Light and dark themes follow the system, with an override in Settings.
