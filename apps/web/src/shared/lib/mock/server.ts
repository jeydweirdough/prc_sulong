/**
 * DEV-ONLY MOCK API. Loaded only when NEXT_PUBLIC_API_MOCK=1 and NODE_ENV is not
 * "production" (see api.ts). It implements the v1 contract in the browser with
 * SAMPLE DATA so screens can be checked while the Rust API is not running.
 * Scoring and XP here are stand-ins; the real rules live on the server.
 *
 * Scenario: add `?mock=first|returning|progress|expired` to any URL.
 */
import type {
  AttemptItem,
  AttemptResult,
  AttemptState,
  AttemptSummary,
  ExamCard,
  ExamMode,
  FeedbackPolicy,
  Overview,
  Profile,
  User,
} from "@sulong/contracts";
import {
  ACHIEVEMENTS,
  DAILY_GOALS,
  EXAMS,
  FIRST_GOALS,
  MODES,
  NOTIFICATIONS,
  RANKS,
  READINESS,
  READINESS_LOCKED,
  REWARDS,
  SPECIALIZATIONS,
  WEEK,
  WEEKLY_GOALS,
  mockId,
  recentAttempts,
  sampleItem,
} from "./data";

type Scenario = "returning" | "first" | "progress" | "expired";

interface MockItem extends AttemptItem {
  correct_key: string;
  explanation: string;
  topic: string;
  hint_text: string;
}
interface MockAttempt {
  id: string;
  exam_id: string;
  exam_title: string;
  mode: ExamMode;
  subject: string | null;
  feedback: FeedbackPolicy;
  hints_enabled: boolean;
  started_at: string;
  deadline_at: string | null;
  status: AttemptState["status"];
  submitted_at: string | null;
  current_position: number;
  items: MockItem[];
  ops: string[];
}
interface MockState {
  scenario: Scenario;
  signedIn: boolean;
  user: User;
  profile: Profile;
  attempts: Record<string, MockAttempt>;
  read: string[];
  leaderboardOptIn: boolean;
  syncOps: Record<string, string>;
}

const KEY = "sulong-mock-state-v1";
const now = () => new Date();
const iso = (d: Date) => d.toISOString();

function makeAttempt(exam: ExamCard, opts: { id?: string; answered?: number; deadlineMs?: number | null; status?: MockAttempt["status"] } = {}): MockAttempt {
  const n = exam.item_count;
  const answered = opts.answered ?? 0;
  const items: MockItem[] = Array.from({ length: n }, (_, i) => {
    const s = sampleItem(i);
    return {
      position: i + 1,
      question_id: mockId(10_000 + i),
      stem: s.stem,
      choices: s.choices,
      selected_key: i < answered ? s.choices[(i * 3) % 4].key : null,
      marked: i === 3 || i === 17,
      hint: null,
      feedback: null,
      correct_key: s.correct_key,
      explanation: s.explanation,
      topic: s.topic,
      hint_text: s.hint,
    };
  });
  const started = now();
  const deadline =
    opts.deadlineMs !== undefined
      ? opts.deadlineMs === null
        ? null
        : new Date(started.getTime() + opts.deadlineMs)
      : exam.duration_seconds
        ? new Date(started.getTime() + exam.duration_seconds * 1000)
        : null;
  return {
    id: opts.id ?? crypto.randomUUID(),
    exam_id: exam.id,
    exam_title: exam.title,
    mode: exam.mode,
    subject: exam.subject?.name ?? null,
    feedback: exam.feedback,
    hints_enabled: exam.hints_enabled,
    started_at: iso(started),
    deadline_at: deadline ? iso(deadline) : null,
    status: opts.status ?? "in_progress",
    submitted_at: opts.status && opts.status !== "in_progress" ? iso(started) : null,
    current_position: Math.min(n, answered + 1),
    items,
    ops: [],
  };
}

function initialState(scenario: Scenario): MockState {
  const first = scenario === "first";
  const state: MockState = {
    scenario,
    signedIn: true,
    user: {
      id: mockId(1),
      email: "andrea@example.com",
      display_name: "Andrea Santos",
      role: "learner",
      email_verified: true,
      setup_completed: true,
    },
    profile: {
      level: "secondary",
      specialization: SPECIALIZATIONS[0],
      target_exam_date: "2027-03-15",
      daily_goal_size: "standard",
      leaderboard_opt_in: false,
      setup_completed: true,
    },
    attempts: {},
    read: [],
    leaderboardOptIn: false,
    syncOps: {},
  };
  if (scenario === "progress") {
    const exam = EXAMS.find((e) => e.mode === "mock_board")!;
    const a = makeAttempt(exam, { id: mockId(801), answered: 64, deadlineMs: (1 * 3600 + 12 * 60 + 40) * 1000 });
    state.attempts[a.id] = a;
  }
  if (scenario === "expired") {
    const exam = EXAMS.find((e) => e.mode === "mock_board")!;
    const a = makeAttempt(exam, { id: mockId(802), answered: 142, deadlineMs: -60_000, status: "expired" });
    state.attempts[a.id] = a;
  }
  if (first) state.read = [];
  return state;
}

let memory: string | null = null;
function readStore(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return memory; // storage blocked (e.g. a sandboxed iframe): keep state in memory
  }
}
function writeStore(v: string) {
  memory = v;
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* in-memory only */
  }
}

function load(): MockState {
  const qs = typeof location !== "undefined" ? new URLSearchParams(location.search).get("mock") : null;
  const raw = readStore();
  let state: MockState | null = raw ? (JSON.parse(raw) as MockState) : null;
  if (qs && (!state || state.scenario !== qs)) state = initialState(qs as Scenario);
  if (!state) state = initialState("returning");
  return state;
}
function save(s: MockState) {
  writeStore(JSON.stringify(s));
}

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", Date: new Date().toUTCString() },
  });
}
const err = (status: number, code: string, message: string, fields?: Record<string, string>) =>
  json(status, { error: { code, message, ...(fields ? { fields } : {}) } });

function finalize(a: MockAttempt) {
  if (a.status === "in_progress" && a.deadline_at && Date.parse(a.deadline_at) <= Date.now()) {
    a.status = "expired";
    a.submitted_at = a.deadline_at;
  }
}

function publicItem(a: MockAttempt, it: MockItem): AttemptItem {
  const showFeedback = a.feedback === "immediate" && it.selected_key != null;
  return {
    position: it.position,
    question_id: it.question_id,
    stem: it.stem,
    choices: it.choices,
    selected_key: it.selected_key,
    marked: it.marked,
    hint: a.hints_enabled ? it.hint_text : null,
    feedback: showFeedback
      ? { is_correct: it.selected_key === it.correct_key, correct_key: it.correct_key, explanation: it.explanation }
      : null,
  };
}

function attemptState(a: MockAttempt): AttemptState {
  return {
    id: a.id,
    exam_title: a.exam_title,
    mode: a.mode,
    status: a.status,
    feedback: a.feedback,
    hints_enabled: a.hints_enabled,
    started_at: a.started_at,
    deadline_at: a.deadline_at,
    server_now: iso(now()),
    current_position: a.current_position,
    items: a.items.map((it) => publicItem(a, it)),
  };
}

function summary(a: MockAttempt): AttemptSummary {
  const correct = a.items.filter((i) => i.selected_key === i.correct_key).length;
  const done = a.status !== "in_progress";
  const score = Math.round((correct / a.items.length) * 100);
  return {
    id: a.id,
    exam_id: a.exam_id,
    exam_title: a.exam_title,
    mode: a.mode,
    subject: a.subject,
    status: a.status,
    score_pct: done ? score : null,
    passed: done && (a.mode === "mock_board" || a.mode === "challenge") ? score >= 75 : null,
    answered: a.items.filter((i) => i.selected_key != null).length,
    total: a.items.length,
    started_at: a.started_at,
    submitted_at: a.submitted_at,
    deadline_at: a.deadline_at,
    server_now: iso(now()),
  };
}

function result(a: MockAttempt): AttemptResult {
  const correct = a.items.filter((i) => i.selected_key === i.correct_key).length;
  const total = a.items.length;
  const score = Math.round((correct / total) * 100);
  const graded = a.mode === "mock_board" || a.mode === "challenge";
  const passed = graded ? score >= 75 : null;
  const topics = new Map<string, { correct: number; total: number }>();
  for (const it of a.items) {
    const t = topics.get(it.topic) ?? { correct: 0, total: 0 };
    t.total++;
    if (it.selected_key === it.correct_key) t.correct++;
    topics.set(it.topic, t);
  }
  return {
    id: a.id,
    exam_title: a.exam_title,
    mode: a.mode,
    status: a.status,
    score_pct: score,
    correct,
    total,
    passed,
    passing_score: graded ? 75 : null,
    duration_seconds_used: Math.round(((a.submitted_at ? Date.parse(a.submitted_at) : Date.now()) - Date.parse(a.started_at)) / 1000),
    xp_awarded: [
      { event: "Correct answers", amount: Math.min(correct * 10, 200) },
      ...(a.mode === "practice" ? [{ event: "Practice complete", amount: 100 }] : []),
      ...(passed && a.mode === "mock_board" ? [{ event: "Mock Board passed", amount: 300 }] : []),
    ],
    goals_completed: [DAILY_GOALS[0]].map((g) => ({ ...g, progress: g.target, completed: true })),
    topics: [...topics.entries()].map(([topic, t]) => ({
      topic,
      subject: topic === "English" ? "Specialization: English" : "Professional Education",
      correct: t.correct,
      total: t.total,
      accuracy_pct: Math.round((t.correct / t.total) * 100),
    })),
    message: passed === false ? "Every attempt is an opportunity to improve." : "Your preparation is paying off.",
  };
}

function liveTimed(s: MockState) {
  return Object.values(s.attempts).find(
    (a) => (finalize(a), a.status === "in_progress") && (a.mode === "challenge" || a.mode === "mock_board"),
  );
}

function examCard(s: MockState, e: ExamCard): ExamCard {
  const live = liveTimed(s);
  if (live && (e.mode === "challenge" || e.mode === "mock_board") && e.available) {
    return { ...e, available: false, unavailable_reason: "Finish your current exam first" };
  }
  return e;
}

function overview(s: MockState): Overview {
  const first = s.scenario === "first";
  const attempts = Object.values(s.attempts);
  attempts.forEach(finalize);
  const live = attempts.find((a) => a.status === "in_progress");
  const expired = attempts.find((a) => a.status === "expired");
  const recommended = first ? EXAMS[0] : EXAMS.find((e) => e.mode === "challenge")!;
  const next_step: Overview["next_step"] = live
    ? { kind: "resume", attempt: summary(live), exam: null, reason: "Your answers are saved. The timer keeps running while you're away." }
    : expired
      ? { kind: "expired", attempt: summary(expired), exam: null, reason: "Your exam was submitted when time ran out." }
      : {
          kind: "recommended",
          attempt: null,
          exam: examCard(s, recommended),
          reason: first ? "A gentle start. See the answer after each question." : "Builds on your Nov 26 Challenge.",
        };
  return {
    greeting_name: s.user.display_name,
    first_visit: first,
    progress: first
      ? {
          level: 1,
          rank: { name: "Recruit" },
          total_xp: 0,
          xp_into_level: 0,
          xp_for_next_level: 100,
          xp_to_next_level: 100,
          next_level: 2,
          streak: { current_days: 0, week: WEEK.map((d) => ({ ...d, state: d.state === "today" ? "today" : "future" })) },
        }
      : {
          level: 7,
          rank: { name: "Silver" },
          total_xp: 3350,
          xp_into_level: 250,
          xp_for_next_level: 400,
          xp_to_next_level: 150,
          next_level: 8,
          streak: { current_days: 5, week: WEEK.map((d) => ({ ...d })) },
        },
    next_step,
    daily_goals: first ? FIRST_GOALS : DAILY_GOALS,
    readiness: first ? READINESS_LOCKED : READINESS,
    review_topics: first
      ? []
      : [
          { topic_id: mockId(1001), topic: "Assessment of Learning", subject: "Professional Education", accuracy_pct: 48, question_count: 14 },
          { topic_id: mockId(1002), topic: "Literary Criticism", subject: "Specialization: English", accuracy_pct: 55, question_count: 9 },
        ],
    recent_attempts: first ? [] : recentAttempts(iso(now())).slice(0, 3),
  };
}

async function readJson(init?: RequestInit): Promise<Record<string, unknown>> {
  if (!init?.body || typeof init.body !== "string") return {};
  try {
    return JSON.parse(init.body);
  } catch {
    return {};
  }
}

export const mockFetch: typeof fetch = async (input, init) => {
  await new Promise((r) => setTimeout(r, 150)); // simulate latency so loading states are visible
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, "http://mock.local");
  const method = (init?.method ?? "GET").toUpperCase();
  const path = url.pathname.replace(/^\/api\/v1/, "");
  const s = load();
  const body = await readJson(init);
  const res = route(s, method, path, url.searchParams, body);
  save(s);
  return res;
};

function route(s: MockState, method: string, path: string, q: URLSearchParams, body: Record<string, unknown>): Response {
  const seg = path.split("/").filter(Boolean);
  const is = (m: string, p: string) => method === m && new RegExp(`^${p}$`).test(path);

  // ---- auth
  if (is("GET", "/auth/csrf")) return json(200, { csrf_token: "mock-csrf-token" });
  if (is("POST", "/auth/sign-in")) {
    if (!body.email || !body.password) return err(422, "validation_failed", "Check the highlighted fields.", { email: "Enter your email." });
    s.signedIn = true;
    return json(200, { user: s.user });
  }
  if (is("POST", "/auth/sign-up")) {
    s.signedIn = true;
    s.user = { ...s.user, email: String(body.email), display_name: String(body.display_name), email_verified: false, setup_completed: false };
    s.profile = { ...s.profile, setup_completed: false };
    return json(201, { user: s.user });
  }
  if (is("POST", "/auth/sign-out")) {
    s.signedIn = false;
    return json(204);
  }
  if (is("POST", "/auth/forgot-password") || is("POST", "/auth/reset-password") || is("POST", "/auth/resend-verification")) return json(204);
  if (is("POST", "/auth/verify-email")) {
    s.user.email_verified = true;
    return json(200, { user: s.user });
  }
  if (!s.signedIn) return err(401, "unauthenticated", "Sign in to continue.");
  if (is("GET", "/auth/me")) return json(200, { user: s.user });

  // ---- profile
  if (is("POST", "/me/password")) return json(204);
  if (is("GET", "/me/profile")) return json(200, s.profile);
  if (is("PUT", "/me/profile")) {
    const spec = SPECIALIZATIONS.find((x) => x.id === body.specialization_id) ?? null;
    if (body.level === "secondary" && !spec) return err(422, "validation_failed", "Choose your major.", { specialization_id: "Choose your major." });
    s.profile = {
      level: (body.level as Profile["level"]) ?? null,
      specialization: spec,
      target_exam_date: (body.target_exam_date as string) || null,
      daily_goal_size: (body.daily_goal_size as Profile["daily_goal_size"]) ?? "standard",
      leaderboard_opt_in: Boolean(body.leaderboard_opt_in),
      setup_completed: true,
    };
    s.user.setup_completed = true;
    return json(200, s.profile);
  }
  if (is("GET", "/catalog/specializations")) return json(200, SPECIALIZATIONS);

  // ---- overview & exams
  if (is("GET", "/me/overview")) return json(200, overview(s));
  if (is("GET", "/exams/modes")) {
    const live = liveTimed(s);
    return json(
      200,
      MODES.map((m) => {
        if (s.scenario === "first" && m.mode === "review") return { ...m, available: false, unavailable_reason: "Available after your first exam", status_line: null };
        if (live && (m.mode === "challenge" || m.mode === "mock_board")) return { ...m, available: false, unavailable_reason: "Finish your current exam first", recommended: false };
        if (s.scenario === "first" && m.mode === "challenge") return { ...m, recommended: false };
        if (s.scenario === "first" && m.mode === "practice") return { ...m, recommended: true };
        return m;
      }),
    );
  }
  if (is("GET", "/exams")) {
    const mode = q.get("mode");
    return json(200, EXAMS.filter((e) => !mode || e.mode === mode).map(({ rules: _r, weighting_note: _w, ...card }) => examCard(s, card)));
  }
  if (method === "GET" && seg[0] === "exams" && seg.length === 2) {
    const e = EXAMS.find((x) => x.id === seg[1]);
    return e ? json(200, { ...e, ...examCard(s, e) }) : err(404, "not_found", "Exam not found.");
  }
  if (method === "POST" && seg[0] === "exams" && seg[2] === "attempts") {
    const e = EXAMS.find((x) => x.id === seg[1]);
    if (!e) return err(404, "not_found", "Exam not found.");
    const card = examCard(s, e);
    if (!card.available) return err(409, "exam_unavailable", card.unavailable_reason ?? "This exam is not available.");
    const a = makeAttempt(e);
    s.attempts[a.id] = a;
    return json(201, attemptState(a));
  }
  if (is("POST", "/review/attempts")) {
    const a = makeAttempt({ ...EXAMS[1], id: mockId(130), title: "Review Set", mode: "review", item_count: 10 });
    s.attempts[a.id] = a;
    return json(201, attemptState(a));
  }

  // ---- attempts
  if (seg[0] === "attempts" && seg[1]) {
    const a = s.attempts[seg[1]];
    if (!a) return err(404, "not_found", "Exam not found.");
    finalize(a);
    if (method === "GET" && seg.length === 2) return json(200, attemptState(a));
    if (method === "PUT" && seg[2] === "items") {
      if (a.status !== "in_progress") return err(409, "attempt_closed", "This exam has ended.");
      const it = a.items.find((i) => i.position === Number(seg[3]));
      if (!it) return err(404, "not_found", "Question not found.");
      const op = String(body.op_id ?? "");
      if (!a.ops.includes(op)) {
        a.ops.push(op);
        if ("selected_key" in body) it.selected_key = (body.selected_key as string | null) ?? null;
        if (typeof body.marked === "boolean") it.marked = body.marked;
      }
      return json(200, { item: publicItem(a, it), server_now: iso(now()) });
    }
    if (method === "PUT" && seg[2] === "position") {
      a.current_position = Number(body.position) || 1;
      return json(204);
    }
    if (method === "POST" && seg[2] === "submit") {
      if (a.status === "in_progress") {
        a.status = "submitted";
        a.submitted_at = iso(now());
      }
      return json(200, result(a));
    }
    if (method === "GET" && seg[2] === "results") {
      if (a.status === "in_progress") return err(409, "conflict", "Submit the exam to see results.");
      return json(200, result(a));
    }
    if (method === "GET" && seg[2] === "review") {
      if (a.status === "in_progress") return err(409, "conflict", "Answer Review opens after submission.");
      return json(200, {
        items: a.items.map((it) => ({
          position: it.position,
          stem: it.stem,
          choices: it.choices,
          selected_key: it.selected_key,
          correct_key: it.correct_key,
          is_correct: it.selected_key === it.correct_key,
          explanation: it.explanation,
          topic: it.topic,
          marked: it.marked,
        })),
      });
    }
  }
  if (is("GET", "/me/attempts")) {
    const own = Object.values(s.attempts).map((a) => (finalize(a), summary(a)));
    const all = s.scenario === "first" ? own : [...own, ...recentAttempts(iso(now()))];
    const limit = Number(q.get("limit") ?? 25);
    const start = Number(q.get("cursor") ?? 0);
    const items = all.slice(start, start + limit);
    return json(200, { items, next_cursor: start + limit < all.length ? String(start + limit) : null });
  }

  // ---- progress & rewards
  if (is("GET", "/me/goals")) return json(200, q.get("period") === "weekly" ? WEEKLY_GOALS : s.scenario === "first" ? FIRST_GOALS : DAILY_GOALS);
  if (is("GET", "/me/progress")) {
    const o = overview(s).progress;
    return json(200, {
      ...o,
      ranks: RANKS.map((r) => ({ ...r, reached: o.total_xp >= r.min_xp })),
      xp_history: WEEK.map((d, i) => ({ date: d.date, amount: [120, 90, 0, 160, 140, 210, 60][i] })),
    });
  }
  if (is("GET", "/me/analytics")) {
    const first = s.scenario === "first";
    return json(200, {
      readiness: first ? READINESS_LOCKED : READINESS,
      subjects: first
        ? []
        : [
            { subject: "General Education", kind: "gen_ed", accuracy_pct: 72, answered: 180 },
            { subject: "Professional Education", kind: "prof_ed", accuracy_pct: 66, answered: 150 },
            { subject: "Specialization: English", kind: "specialization", accuracy_pct: 48, answered: 82 },
          ],
      topics: first
        ? []
        : [
            { topic: "Assessment of Learning", subject: "Professional Education", accuracy_pct: 48, answered: 40 },
            { topic: "Literary Criticism", subject: "Specialization: English", accuracy_pct: 55, answered: 22 },
            { topic: "Principles of Teaching", subject: "Professional Education", accuracy_pct: 74, answered: 38 },
            { topic: "Mathematics", subject: "General Education", accuracy_pct: 81, answered: 45 },
          ],
      completion_rate: first ? 0 : 0.92,
      avg_seconds_per_question: first ? 0 : 41,
      personal_bests: first
        ? []
        : [
            { exam_title: "Professional Education Challenge", score_pct: 84, date: "2026-11-26" },
            { exam_title: "Mock Board Exam · General Education", score_pct: 72, date: "2026-11-27" },
          ],
      trend: first
        ? []
        : [
            { date: "2026-10-30", score_pct: 58 },
            { date: "2026-11-06", score_pct: 61 },
            { date: "2026-11-13", score_pct: 63 },
            { date: "2026-11-20", score_pct: 64 },
            { date: "2026-11-27", score_pct: 68 },
          ],
    });
  }
  if (is("GET", "/me/achievements")) return json(200, ACHIEVEMENTS);
  if (is("GET", "/me/rewards")) return json(200, REWARDS);
  if (is("GET", "/leaderboard"))
    return json(200, {
      opted_in: s.profile.leaderboard_opt_in,
      entries: s.profile.leaderboard_opt_in
        ? [
            { rank: 1, display_name: "Learner 1042", weekly_xp: 1820, is_me: false },
            { rank: 2, display_name: "Andrea Santos", weekly_xp: 1540, is_me: true },
            { rank: 3, display_name: "Learner 2210", weekly_xp: 1490, is_me: false },
          ]
        : [],
    });
  if (is("GET", "/me/notifications"))
    return json(200, { items: NOTIFICATIONS.map((n) => ({ ...n, read: n.read || s.read.includes(n.id) })), next_cursor: null });
  if (method === "POST" && seg[0] === "me" && seg[1] === "notifications" && seg[3] === "read") {
    s.read.push(seg[2]);
    return json(204);
  }
  if (is("GET", "/announcements")) return json(200, []);

  // ---- offline
  if (method === "GET" && seg[0] === "practice" && seg[1] === "sets" && seg[3] === "download") {
    const e = EXAMS.find((x) => x.id === seg[2]);
    if (!e || e.mode !== "practice") return err(403, "forbidden", "Only practice sets can be downloaded.");
    const { rules: _r, weighting_note: _w, ...card } = e;
    return json(200, {
      exam: card,
      items: Array.from({ length: e.item_count }, (_, i) => {
        const it = sampleItem(i);
        return { question_version_id: mockId(20_000 + i), stem: it.stem, choices: it.choices, correct_key: it.correct_key, explanation: it.explanation };
      }),
    });
  }
  if (is("POST", "/practice/sync")) {
    const op = String(body.op_id);
    const attemptId = s.syncOps[op] ?? crypto.randomUUID();
    s.syncOps[op] = attemptId;
    const answers = Array.isArray(body.answers) ? body.answers.length : 0;
    return json(200, { attempt_id: attemptId, xp_awarded: [{ event: "Practice complete", amount: answers ? 100 : 0 }] });
  }

  return err(404, "not_found", `Mock has no handler for ${method} ${path}`);
}
