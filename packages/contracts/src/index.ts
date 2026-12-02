/**
 * Sulong API contract v1, mirrored by hand from docs/architecture/api-contract.md.
 *
 * `pnpm --filter @sulong/contracts gen` writes the OpenAPI-generated types to
 * `src/generated.ts` once the Rust API is running. Until the generated file is
 * adopted everywhere, these hand-written types are the source the web app uses.
 *
 * Conventions: snake_case fields, UUID v7 string ids, RFC 3339 UTC timestamps.
 */

export type Uuid = string;
/** RFC 3339 UTC timestamp. */
export type Timestamp = string;
/** Calendar date, YYYY-MM-DD. */
export type IsoDate = string;

// ---------------------------------------------------------------- enums

export type Role = "learner" | "admin";
export type ExamLevel = "elementary" | "secondary";
export type SubjectKind = "gen_ed" | "prof_ed" | "specialization";
export type Difficulty = "easy" | "medium" | "hard";
export type ContentStatus = "draft" | "published" | "archived";
export type ExamMode = "practice" | "challenge" | "mock_board" | "review";
export type FeedbackPolicy = "immediate" | "end" | "after_submit";
export type AttemptStatus = "in_progress" | "submitted" | "expired";
export type GoalPeriod = "daily" | "weekly";
export type GoalKind =
  | "answer_questions"
  | "review_incorrect"
  | "complete_practice"
  | "complete_challenge"
  | "complete_mock"
  | "study_minutes";
export type DailyGoalSize = "light" | "standard" | "intensive";
export type StreakDayState = "studied" | "rest" | "missed" | "today" | "future";
export type ChoiceKey = string;

// ---------------------------------------------------------------- errors

export type ErrorCode =
  | "validation_failed"
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "rate_limited"
  | "exam_unavailable"
  | "attempt_closed"
  | "internal";

export interface ErrorEnvelope {
  error: {
    code: ErrorCode | string;
    message: string;
    fields?: Record<string, string>;
  };
}

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

// ---------------------------------------------------------------- auth

export interface User {
  id: Uuid;
  email: string;
  display_name: string;
  role: Role;
  email_verified: boolean;
  setup_completed: boolean;
}

export interface UserResponse {
  user: User;
}

export interface CsrfResponse {
  csrf_token: string;
}

export interface SignUpRequest {
  email: string;
  password: string;
  display_name: string;
}

export interface SignInRequest {
  email: string;
  password: string;
}

export interface VerifyEmailRequest {
  token: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
}

// ---------------------------------------------------------------- profile

export interface NamedRef {
  id: Uuid;
  name: string;
}

export interface Profile {
  level: ExamLevel | null;
  specialization: NamedRef | null;
  target_exam_date: IsoDate | null;
  daily_goal_size: DailyGoalSize;
  leaderboard_opt_in: boolean;
  setup_completed: boolean;
}

export interface ProfileUpdate {
  level: ExamLevel | null;
  specialization_id: Uuid | null;
  target_exam_date: IsoDate | null;
  daily_goal_size: DailyGoalSize;
  leaderboard_opt_in: boolean;
}

export type Specialization = NamedRef;

// ---------------------------------------------------------------- overview

export interface StreakDay {
  date: IsoDate;
  state: StreakDayState;
}

export interface ProgressSummary {
  level: number;
  rank: { name: string };
  total_xp: number;
  xp_into_level: number;
  xp_for_next_level: number;
  xp_to_next_level: number;
  next_level: number;
  streak: { current_days: number; week: StreakDay[] };
}

export interface ReadinessPart {
  subject_kind: SubjectKind;
  weight: number;
  estimate: number;
  below_floor: boolean;
}

export interface Readiness {
  locked: boolean;
  unlock_hint: string | null;
  estimate_low: number | null;
  estimate_high: number | null;
  passing_mark: number;
  part_floor: number;
  average_score: number | null;
  change_pct: number | null;
  evidence: { exams: number; answers: number };
  parts: ReadinessPart[];
}

export interface GoalProgress {
  id: Uuid;
  title: string;
  kind: GoalKind;
  period: GoalPeriod;
  progress: number;
  target: number;
  xp: number;
  completed: boolean;
}

export interface AttemptSummary {
  id: Uuid;
  exam_id: Uuid;
  exam_title: string;
  mode: ExamMode;
  subject: string | null;
  status: AttemptStatus;
  score_pct: number | null;
  passed: boolean | null;
  answered: number;
  total: number;
  started_at: Timestamp;
  submitted_at: Timestamp | null;
  deadline_at: Timestamp | null;
  server_now: Timestamp;
}

export interface ReviewTopic {
  topic_id: Uuid;
  topic: string;
  subject: string;
  accuracy_pct: number;
  question_count: number;
}

export type NextStepKind = "resume" | "expired" | "recommended";

export interface NextStep {
  kind: NextStepKind;
  attempt: AttemptSummary | null;
  exam: ExamCard | null;
  reason: string;
}

export interface Overview {
  greeting_name: string;
  first_visit: boolean;
  progress: ProgressSummary;
  next_step: NextStep;
  daily_goals: GoalProgress[];
  readiness: Readiness;
  review_topics: ReviewTopic[];
  recent_attempts: AttemptSummary[];
}

// ---------------------------------------------------------------- exams

export interface ExamAttemptsInfo {
  limit: number | null;
  used: number;
  period: "day" | "week" | "month" | null;
  resets_at: Timestamp | null;
}

export interface ExamCard {
  id: Uuid;
  title: string;
  mode: ExamMode;
  subject: { id: Uuid; name: string; kind: SubjectKind } | null;
  item_count: number;
  duration_seconds: number | null;
  feedback: FeedbackPolicy;
  hints_enabled: boolean;
  xp_hint: string;
  attempts: ExamAttemptsInfo;
  available: boolean;
  unavailable_reason: string | null;
  downloadable: boolean;
}

export interface ExamDetail extends ExamCard {
  rules: string[];
  weighting_note: string | null;
  /** Added by the API (not in contract v1 table). */
  description?: string | null;
}

/**
 * Mode summary for B02. The contract defines the first five fields. The
 * optional fact labels drive the desktop comparison table; when the API does
 * not send them the UI shows "Set per exam" instead of inventing values.
 */
export interface ExamModeSummary {
  mode: ExamMode;
  available: boolean;
  unavailable_reason: string | null;
  recommended: boolean;
  status_line: string | null;
  timing_label?: string | null;
  xp_label?: string | null;
  attempts_label?: string | null;
  hints_label?: string | null;
}

// ---------------------------------------------------------------- attempts

export interface Choice {
  key: ChoiceKey;
  text: string;
}

export interface ItemFeedback {
  is_correct: boolean;
  correct_key: ChoiceKey;
  explanation: string;
}

export interface AttemptItem {
  position: number;
  question_id: Uuid;
  stem: string;
  choices: Choice[];
  selected_key: ChoiceKey | null;
  marked: boolean;
  hint: string | null;
  feedback: ItemFeedback | null;
}

export interface AttemptState {
  id: Uuid;
  exam_title: string;
  mode: ExamMode;
  status: AttemptStatus;
  feedback: FeedbackPolicy;
  hints_enabled: boolean;
  started_at: Timestamp;
  deadline_at: Timestamp | null;
  server_now: Timestamp;
  current_position: number;
  items: AttemptItem[];
}

/**
 * Omitting `selected_key` keeps the stored answer; `null` clears it. In `immediate`
 * mode, changing an answered item returns 409 `conflict`.
 */
export interface SaveItemRequest {
  selected_key?: ChoiceKey | null;
  marked?: boolean;
  op_id: Uuid;
}

export interface SaveItemResponse {
  item: AttemptItem;
  server_now: Timestamp;
}

export interface SubmitRequest {
  op_id: Uuid;
}

export interface XpAward {
  event: string;
  amount: number;
}

export interface TopicResult {
  topic: string;
  subject: string;
  correct: number;
  total: number;
  accuracy_pct: number;
}

export interface AttemptResult {
  id: Uuid;
  exam_title: string;
  mode: ExamMode;
  status: AttemptStatus;
  score_pct: number;
  correct: number;
  total: number;
  passed: boolean | null;
  passing_score: number | null;
  duration_seconds_used: number;
  xp_awarded: XpAward[];
  goals_completed: GoalProgress[];
  topics: TopicResult[];
  message: string;
}

export interface ReviewItem {
  position: number;
  stem: string;
  choices: Choice[];
  selected_key: ChoiceKey | null;
  correct_key: ChoiceKey;
  is_correct: boolean;
  explanation: string;
  topic: string;
  /** Not in the contract table; read when present so the Marked filter works. */
  marked?: boolean;
}

export interface AttemptReview {
  items: ReviewItem[];
}

// ---------------------------------------------------------------- progress

export interface RankStep {
  name: string;
  min_xp: number;
  reached: boolean;
}

export interface ProgressDetail extends ProgressSummary {
  ranks: RankStep[];
  xp_history: { date: IsoDate; amount: number }[];
}

export interface Analytics {
  readiness: Readiness;
  subjects: { subject: string; kind: SubjectKind; accuracy_pct: number; answered: number }[];
  topics: { topic: string; subject: string; accuracy_pct: number; answered: number }[];
  completion_rate: number;
  avg_seconds_per_question: number;
  personal_bests: { exam_title: string; score_pct: number; date: IsoDate }[];
  trend: { date: IsoDate; score_pct: number }[];
}

export interface Achievement {
  id: Uuid;
  name: string;
  description: string;
  earned_at: Timestamp | null;
  requirement: string;
}

export interface Reward {
  id: Uuid;
  name: string;
  description: string;
  unlocked: boolean;
  requirement: string;
}

export interface LeaderboardEntry {
  rank: number;
  display_name: string;
  weekly_xp: number;
  is_me: boolean;
}

export interface Leaderboard {
  opted_in: boolean;
  entries: LeaderboardEntry[];
}

/** Shape as implemented by the API: `{ id, kind, title, body, link, read, created_at }`. */
export interface NotificationItem {
  id: Uuid;
  kind: string;
  title: string;
  body: string;
  created_at: Timestamp;
  read: boolean;
  link?: string | null;
}

/** Assumed shape: the contract only says "published announcements". */
export interface Announcement {
  id: Uuid;
  title: string;
  body: string;
  published_at: Timestamp;
}

// ---------------------------------------------------------------- offline

export interface PracticeSetItem {
  question_version_id: Uuid;
  stem: string;
  choices: Choice[];
  correct_key: ChoiceKey;
  explanation: string;
}

export interface PracticeSetDownload {
  exam: ExamCard;
  items: PracticeSetItem[];
}

export interface PracticeSyncRequest {
  op_id: Uuid;
  exam_id: Uuid;
  started_at: Timestamp;
  answers: { question_version_id: Uuid; selected_key: ChoiceKey; answered_at: Timestamp }[];
}

export interface PracticeSyncResponse {
  attempt_id: Uuid;
  /** The API returns a list; a bare total is tolerated for safety. */
  xp_awarded: XpAward[] | number;
}

// ---------------------------------------------------------------- admin

export * from "./admin";
