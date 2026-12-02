# Sulong API Contract v1 (Phase 3)

This is the single source of truth for the API. The Rust API implements it and publishes OpenAPI at `GET /api/openapi.json` (generated with utoipa). `packages/contracts` generates TypeScript types from that file (`pnpm gen:contracts`). The web app only talks to the API through `/api/v1/*`, using a Next.js rewrite to the API, so the browser stays same-origin.

## Conventions

- **Base path:** `/api/v1`.
- **Format:** JSON with `snake_case` fields. IDs are UUID v7 strings. Timestamps are RFC 3339 UTC strings.
- **Errors:** any non-2xx response has the body `{ "error": { "code": "string", "message": "string", "fields": { "field": "message" }? } }`. The codes are:
  - `validation_failed` (422)
  - `unauthenticated` (401)
  - `forbidden` (403)
  - `not_found` (404)
  - `conflict` (409)
  - `rate_limited` (429)
  - `exam_unavailable` (409, with a human reason in `message`)
  - `attempt_closed` (409)
  - `internal` (500)
- **Pagination:** cursor-based. The query is `?cursor=&limit=` (limit defaults to 25, maximum 100). The response is `{ "items": [...], "next_cursor": "string|null" }`.
- **Auth:** an opaque session token goes in the cookie `sulong_session` (HttpOnly, SameSite=Lax, Secure outside dev, 30-day sliding expiry). Only the token's SHA-256 hash is stored.
- **CSRF:** a double-submit token. `GET /auth/csrf` sets the cookie `sulong_csrf` (readable by JS) and returns `{ csrf_token }`. Every POST, PUT, PATCH or DELETE request must send the header `X-CSRF-Token` with the same value. A mismatch returns 403 `forbidden`.
- **Authorization:** deny by default.
  - `/admin/*` requires role `admin`.
  - Learner routes require any authenticated user and only ever touch the caller's own data.
  - Every attempt access checks that `attempt.user_id == caller`.
- **Server time:** every attempt payload includes `server_now`. Clients compute the remaining time as `deadline_at - server_now`, plus local elapsed time since the response. The client clock is never authoritative.
- **Idempotency:** mutations that can be retried by the offline queue take the header `Idempotency-Key: <uuid>`, or an `op_id` in the body. Replays return the original result.

## Enums

| Enum | Values |
|---|---|
| `role` | `learner`, `admin` |
| `exam_level` | `elementary`, `secondary` |
| `subject_kind` | `gen_ed`, `prof_ed`, `specialization` |
| `difficulty` | `easy`, `medium`, `hard` |
| `content_status` | `draft`, `published`, `archived` |
| `exam_mode` | `practice`, `challenge`, `mock_board`, `review` |
| `feedback_policy` | `immediate` (Practice and Review), `end` (Challenge), `after_submit` (Mock Board) |
| `attempt_status` | `in_progress`, `submitted`, `expired` (auto-submitted by the server at the deadline) |
| `goal_period` | `daily`, `weekly` |
| `goal_kind` | `answer_questions`, `review_incorrect`, `complete_practice`, `complete_challenge`, `complete_mock`, `study_minutes` |

## Auth (A03–A07)

| Method and path | Body | Result |
|---|---|---|
| GET `/auth/csrf` | | `{ csrf_token }` |
| POST `/auth/sign-up` | `{ email, password (min 10), display_name }` | 201 `{ user }`. Sends a verification email; in dev the link is logged. Starts a session. |
| POST `/auth/sign-in` | `{ email, password }` | `{ user }`. Rate limited to 5 per minute per IP+email. Generic error message on failure. |
| POST `/auth/sign-out` | | 204 |
| GET `/auth/me` | | `{ user }`, or 401 |
| POST `/auth/verify-email` | `{ token }` | `{ user }` |
| POST `/auth/resend-verification` | | 204. Cooldown of 60 s. |
| POST `/auth/forgot-password` | `{ email }` | 204 always, so the response never reveals whether an account exists. |
| POST `/auth/reset-password` | `{ token, password }` | 204. Revokes all of the user's sessions. |

`user` is `{ id, email, display_name, role, email_verified: bool, setup_completed: bool }`.

## Learner

### Profile and setup (A07, B21)

- **GET `/me/profile`** returns `{ level: exam_level|null, specialization: {id,name}|null, target_exam_date: date|null, daily_goal_size: "light"|"standard"|"intensive", leaderboard_opt_in: bool, setup_completed: bool }`.
- **PUT `/me/profile`** takes the same fields (ids instead of objects). It validates that the specialization is a `specialization` subject. It sets `setup_completed` on first save.
- **GET `/catalog/specializations`** returns `[{ id, name }]`.

### Overview (B01)

**GET `/me/overview`** returns:

```json
{
  "greeting_name": "Andrea",
  "first_visit": false,
  "progress": { "level": 7, "rank": {"name":"Silver"}, "total_xp": 3350, "xp_into_level": 250, "xp_for_next_level": 400, "xp_to_next_level": 150, "next_level": 8,
                "streak": { "current_days": 5, "week": [ {"date":"2026-11-23","state":"studied|rest|missed|today|future"} ] } },
  "next_step": { "kind": "resume|expired|recommended", "attempt": AttemptSummary|null, "exam": ExamCard|null, "reason": "string" },
  "daily_goals": [ GoalProgress ],
  "readiness": Readiness,
  "review_topics": [ { "topic_id", "topic": "Assessment of Learning", "subject": "Professional Education", "accuracy_pct": 48, "question_count": 14 } ],
  "recent_attempts": [ AttemptSummary ]
}
```

- **Readiness** is `{ "locked": bool, "unlock_hint": "string|null", "estimate_low": 64, "estimate_high": 70, "passing_mark": 75, "part_floor": 50, "average_score": 68, "change_pct": 4, "evidence": { "exams": 6, "answers": 412 }, "parts": [ { "subject_kind":"gen_ed", "weight": 20, "estimate": 72, "below_floor": false } ] }`.
- **GoalProgress** is `{ "id", "title": "Answer 20 questions", "kind", "period", "progress": 12, "target": 20, "xp": 50, "completed": bool }`.
- **AttemptSummary** is `{ "id", "exam_id", "exam_title", "mode", "subject": "General Education|null", "status", "score_pct": 72|null, "passed": bool|null, "answered": 64, "total": 150, "started_at", "submitted_at", "deadline_at", "server_now" }`.

### Exams (B02, B03, B04)

- **ExamCard** is `{ id, title, mode, subject: {id,name,kind}|null, item_count, duration_seconds|null, feedback, hints_enabled, xp_hint: "string", attempts: { limit: int|null, used: int, period: "day|week|month"|null, resets_at|null }, available: bool, unavailable_reason: string|null, downloadable: bool }`.
- **GET `/exams/modes`** returns `[{ mode, available, unavailable_reason, recommended: bool, status_line: "24 questions due today" }]`.
- **GET `/exams?mode=`** returns `[ExamCard]`, filtered to the learner's track.
- **GET `/exams/{id}`** returns `ExamCard` plus `{ rules: [string], weighting_note: string|null }`.
- **POST `/exams/{id}/attempts`** returns 201 `AttemptState`. It returns 409 `exam_unavailable` when there are no attempts left or when another timed attempt is live: only one live `challenge` or `mock_board` attempt is allowed per learner.
- **POST `/review/attempts`** returns 201 `AttemptState`. It builds a set from the due review queue, or from incorrect answers if nothing is due.

### Attempts (B05–B09)

- **AttemptState** is `{ id, exam_title, mode, status, feedback, hints_enabled, started_at, deadline_at|null, server_now, current_position, items: [ AttemptItem ] }`.
- **AttemptItem** is `{ position, question_id, stem, choices: [{key,text}], selected_key|null, marked: bool, hint|null (only when hints are enabled), feedback: { is_correct, correct_key, explanation }|null }`.
  - `feedback` is filled **only** when the policy is `immediate` and the item is answered.
  - The correct answer is **never** sent for `end` or `after_submit` attempts before submission.
- **GET `/attempts/{id}`** returns `AttemptState`. If the deadline has passed, the server finalizes the attempt first (status `expired`).
- **PUT `/attempts/{id}/items/{position}`** takes `{ selected_key|null, marked?: bool, op_id }` and returns `{ item: AttemptItem, server_now }`. It returns 409 `attempt_closed` after submission or expiry. It is idempotent by `op_id`.
- **PUT `/attempts/{id}/position`** takes `{ position }` and returns 204.
- **POST `/attempts/{id}/submit`** takes `{ op_id }` and returns `AttemptResult`. It is idempotent.
- **GET `/attempts/{id}/results`** returns `AttemptResult`, which is `{ id, exam_title, mode, status, score_pct, correct, total, passed|null, passing_score|null, duration_seconds_used, xp_awarded: [{event, amount}], goals_completed: [GoalProgress], topics: [{topic, subject, correct, total, accuracy_pct}], message: "Your preparation is paying off." }`.
- **GET `/attempts/{id}/review`** returns `{ items: [ { position, stem, choices, selected_key, correct_key, is_correct, explanation, topic } ] }`. It is only available after submission or expiry.
- **GET `/me/attempts`** returns a paginated list of `AttemptSummary` (B18).

### Progress and rewards (B12–B17)

- **GET `/me/goals?period=daily|weekly`** returns `[GoalProgress]`.
- **GET `/me/progress`** returns the overview's `progress` plus `{ ranks: [{name,min_xp,reached}], xp_history: [{date, amount}] }`.
- **GET `/me/analytics`** returns `{ readiness: Readiness, subjects: [{subject, kind, accuracy_pct, answered}], topics: [{topic, subject, accuracy_pct, answered}], completion_rate, avg_seconds_per_question, personal_bests: [{exam_title, score_pct, date}], trend: [{date, score_pct}] }`.
- **GET `/me/achievements`** returns `[{ id, name, description, earned_at|null, requirement }]`.
- **GET `/me/rewards`** returns `[{ id, name, description, unlocked: bool, requirement }]`.
- **GET `/leaderboard`** returns `{ opted_in, entries: [{rank, display_name, weekly_xp, is_me}] }`. It is empty unless the learner has opted in, and only opted-in learners are listed.
- **GET `/me/notifications`** returns a paginated list. **POST `/me/notifications/{id}/read`** marks one as read.
- **GET `/announcements`** returns the published announcements.

### Offline (B22)

- **GET `/practice/sets/{exam_id}/download`** returns `{ exam, items: [{ question_version_id, stem, choices, correct_key, explanation }] }`. It is only allowed for `practice` exams.
- **POST `/practice/sync`** takes `{ op_id, exam_id, started_at, answers: [{ question_version_id, selected_key, answered_at }] }` and returns `{ attempt_id, xp_awarded }`. It is idempotent by `op_id`. The server re-scores the answers, so the client's claims are never trusted.

## Admin (C01–C23), role `admin` only, every mutation audit-logged

| Path | Operations |
|---|---|
| `/admin/overview` | GET: `{ learners, active_7d, attempts_7d, avg_score_7d, questions: {draft,published,archived}, live_attempts }` |
| `/admin/users` | GET (search `q`, `role`, cursor). GET `/{id}` returns user, profile, attempt stats and xp. PATCH `/{id}` takes `{ role?, status? }`. |
| `/admin/subjects` | CRUD. `{ id, code, name, kind, applies_elementary, applies_secondary, status }` |
| `/admin/topics` | CRUD with `?subject_id=`. Competencies are nested at `/admin/topics/{id}/competencies`. |
| `/admin/questions` | GET (filters `q`, `subject_id`, `topic_id`, `difficulty`, `status`, cursor). POST creates a draft. GET `/{id}` returns the question and its `versions[]`. PUT `/{id}` creates a new version. POST `/{id}/publish`. POST `/{id}/archive`. POST `/check-duplicate` takes `{stem}` and returns matches. |
| `/admin/questions/import` | POST multipart CSV returns `{ import_id, rows: [{row, status: valid\|warning\|error, messages, data}] }`. POST `/{import_id}/commit` imports the valid rows as drafts. |
| `/admin/exams` | CRUD. GET `/{id}` returns the exam and its `configs[]`. PUT `/{id}/config` creates a new config version. POST `/{id}/publish`. POST `/{id}/archive`. |
| `/admin/attempts` | GET (`status=in_progress` for monitoring, `exam_id`, cursor). GET `/{id}`. |
| `/admin/xp-config` | GET and PUT `[{ event, amount, daily_cap, enabled }]`. |
| `/admin/levels` | GET and PUT `{ base_xp, growth_pct }`. The XP needed for level n→n+1 is `round(base_xp * (1+growth_pct/100)^(n-1))`. |
| `/admin/ranks` | GET and PUT `[{ name, min_xp }]`. |
| `/admin/goals` | CRUD `{ title, period, kind, target, xp, active }`. |
| `/admin/achievements` | CRUD. |
| `/admin/rewards` | CRUD. |
| `/admin/announcements` | CRUD with publish. |
| `/admin/audit-logs` | GET (`actor_id`, `entity_type`, cursor). |
| `/admin/settings` | GET and PUT, as key/value. |

## Rules owned by the backend

- **Scoring:** `score_pct = round(correct / total * 100)`. Unanswered counts as incorrect.
  - Mock Board passes when `score_pct >= passing_score`, which defaults to 75 from config.
  - Challenge passes at the same threshold.
  - Practice and Review have no pass or fail result: `passed` is null.
- **Readiness:**
  - Locked until at least one `mock_board` attempt has finished.
  - Each part's estimate is a recency-weighted mean of mock scores, plus 0.25 × the accuracy from challenges and practice.
  - The overall estimate uses the PRC weights for the track: Elementary 40/60, or 20/40/40 with a specialization; Secondary 20/40/40.
  - The band half-width is `max(3, 12 - evidence_exams)`.
  - `below_floor` is true when a part's estimate is under the 50% floor.
- **XP** is append-only in `xp_ledger`, with a unique `idempotency_key`:
  - `correct_answer` is awarded once per user per question per day, and capped by `daily_cap`;
  - `practice_complete`, `mock_pass`, `score_90_bonus`, `daily_goal`, `weekly_goal` and `subject_mastery` are also XP events;
  - no XP for repeating a passed Mock Board exam within 7 days.
- **Streak:** a day counts when the learner answers at least one question. One rest day per rolling 7 days keeps the streak alive.
- **Spaced repetition:** an incorrect answer adds the question to `review_queue`, due tomorrow. A correct answer in Review doubles the interval (1, 2, 4, 8, 16 days); an incorrect one resets it to 1. The question is removed after 16 days.
- **Expiry:** a background task runs every 30 s and finalizes overdue `in_progress` attempts. Reads also finalize lazily.
- **Randomization:** questions and choices are shuffled at attempt creation when configured, and the stored `choice_order` is kept.
- **Versioning:** attempts reference `question_version_id` and `exam_config_id`, so editing a question never changes a past result.
