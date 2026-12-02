/**
 * Hand-mirrored admin types (`/api/v1/admin/*`), verified against the live API (the authority).
 * Where the generated schema is precise enough it is re-exported instead (`AdminExamDetail`).
 */
import type {
  Choice,
  ContentStatus,
  Difficulty,
  ExamMode,
  FeedbackPolicy,
  GoalKind,
  GoalPeriod,
  Role,
  SubjectKind,
  Timestamp,
  Uuid,
} from "./index";
import type { components } from "./generated";

export type UserStatus = "active" | "suspended";

export interface AdminOverview {
  learners: number;
  active_7d: number;
  attempts_7d: number;
  avg_score_7d: number | null;
  questions: { draft: number; published: number; archived: number };
  live_attempts: number;
}

export interface AdminUser {
  id: Uuid;
  email: string;
  display_name: string;
  role: Role;
  status: UserStatus;
  email_verified: boolean;
  setup_completed: boolean;
  created_at: Timestamp;
}

export interface AdminUserDetail {
  user: AdminUser;
  profile: {
    level: string | null;
    specialization_id: Uuid | null;
    specialization_name: string | null;
    target_exam_date: string | null;
    daily_goal_size: string;
    leaderboard_opt_in: boolean;
    setup_completed_at: Timestamp | null;
  } | null;
  attempt_stats: { total: number; finished: number; avg_score: number | null };
  xp: { total: number };
}

export interface PatchUserBody {
  role?: Role;
  status?: UserStatus;
}

export interface AdminSubject {
  id: Uuid;
  code: string;
  name: string;
  kind: SubjectKind;
  applies_elementary: boolean;
  applies_secondary: boolean;
  status: ContentStatus;
  sort_order: number;
  topic_count: number;
  question_count: number;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type SubjectBody = Partial<
  Pick<AdminSubject, "code" | "name" | "kind" | "applies_elementary" | "applies_secondary" | "status" | "sort_order">
>;

export interface AdminTopic {
  id: Uuid;
  subject_id: Uuid;
  subject_name: string;
  code: string;
  name: string;
  status: ContentStatus;
  sort_order: number;
  question_count: number;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type TopicBody = Partial<Pick<AdminTopic, "subject_id" | "code" | "name" | "status" | "sort_order">>;

export interface AdminCompetency {
  id: Uuid;
  topic_id: Uuid;
  code: string;
  description: string;
  status: ContentStatus;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type CompetencyBody = Partial<Pick<AdminCompetency, "code" | "description" | "status">>;

export interface AdminQuestion {
  id: Uuid;
  subject_id: Uuid;
  subject_name: string;
  topic_id: Uuid;
  topic_name: string;
  competency_id: Uuid | null;
  difficulty: Difficulty;
  status: ContentStatus;
  current_version_id: Uuid | null;
  version: number;
  stem: string;
  /** Lower-case, de-duplicated; filter with `?tag=`. */
  tags: string[];
  created_at: Timestamp;
  updated_at: Timestamp;
  published_at: Timestamp | null;
}

export interface QuestionVersion {
  id: Uuid;
  version: number;
  stem: string;
  choices: Choice[];
  correct_key: string;
  explanation: string;
  hint: string | null;
  source: string | null;
  content_hash: string;
  created_by: Uuid | null;
  created_at: Timestamp;
}

export interface AdminQuestionDetail extends AdminQuestion {
  current: QuestionVersion | null;
  versions: QuestionVersion[];
}

export interface QuestionBody {
  subject_id: Uuid;
  topic_id: Uuid;
  competency_id?: Uuid | null;
  difficulty: Difficulty;
  stem: string;
  choices: Choice[];
  correct_key: string;
  explanation: string;
  hint?: string | null;
  /** Required (non-empty) before publishing; the API returns 422 `fields.source`. */
  source?: string | null;
  /** Up to 20 tags of 1–40 characters. Stored lower-case and de-duplicated. */
  tags?: string[];
}

export interface DuplicateMatch {
  question_id: Uuid;
  stem: string;
  status: ContentStatus;
  match: "exact" | "similar";
}

export type ImportRowStatus = "valid" | "warning" | "error";

export interface ImportRow {
  row: number;
  status: ImportRowStatus;
  messages: string[];
  data: {
    subject_code: string;
    topic_code: string;
    difficulty: string;
    stem: string;
    choices: Choice[];
    correct_key: string;
    explanation: string;
    hint: string | null;
    source: string | null;
    subject_id: Uuid | null;
    topic_id: Uuid | null;
    tags?: string[];
  };
}

export interface ImportPreview {
  import_id: Uuid;
  rows: ImportRow[];
}

export interface ImportCommitBody {
  /** Also import rows flagged warning (possible duplicates). Default false. */
  include_warnings?: boolean;
}

export interface ImportCommitResult {
  import_id: Uuid;
  imported: number;
  question_ids: Uuid[];
}

export type AttemptPeriod = "day" | "week" | "month";

export interface PoolRule {
  count: number;
  subject_id?: Uuid | null;
  topic_id?: Uuid | null;
  difficulty?: Difficulty | null;
}

export interface AdminExam {
  id: Uuid;
  title: string;
  description: string;
  mode: ExamMode;
  subject_id: Uuid | null;
  subject_name: string | null;
  status: ContentStatus;
  sort_order: number;
  current_config_id: Uuid | null;
  config_version: number | null;
  item_count: number | null;
  duration_seconds: number | null;
  feedback_policy: FeedbackPolicy | null;
  attempt_count: number;
  created_at: Timestamp;
  updated_at: Timestamp;
  published_at: Timestamp | null;
}

export interface ExamConfig {
  id: Uuid;
  exam_id: Uuid;
  version: number;
  duration_seconds: number | null;
  item_count: number;
  passing_score: number | null;
  part_floor: number;
  randomize_questions: boolean;
  randomize_choices: boolean;
  hints_enabled: boolean;
  feedback_policy: FeedbackPolicy;
  attempt_limit: number | null;
  attempt_period: AttemptPeriod | null;
  pool_rules: PoolRule[];
  created_by: Uuid | null;
  created_at: Timestamp;
}

/** Generated from the OpenAPI schema `AdminExamDetail` (distinct from the learner ExamDetail). */
export type AdminExamDetail = components["schemas"]["AdminExamDetail"];

export interface ExamConfigBody {
  duration_seconds?: number | null;
  item_count: number;
  passing_score?: number | null;
  part_floor?: number | null;
  randomize_questions?: boolean | null;
  randomize_choices?: boolean | null;
  hints_enabled?: boolean | null;
  feedback_policy?: FeedbackPolicy | null;
  attempt_limit?: number | null;
  attempt_period?: AttemptPeriod | null;
  pool_rules?: PoolRule[];
}

export interface CreateExamBody {
  title: string;
  description?: string;
  mode: ExamMode;
  subject_id?: Uuid | null;
  sort_order?: number | null;
  config: ExamConfigBody;
}

export interface UpdateExamBody {
  title?: string;
  description?: string;
  /** Omit to keep, `null` to clear (rejected for mock_board), an id to set. */
  subject_id?: Uuid | null;
  sort_order?: number | null;
}

export interface AttemptUserRef {
  id: Uuid;
  display_name: string;
  email: string;
}

export interface AdminAttempt {
  id: Uuid;
  exam_id: Uuid;
  exam_title: string;
  mode: ExamMode;
  subject: string | null;
  status: "in_progress" | "submitted" | "expired";
  score_pct: number | null;
  passed: boolean | null;
  answered: number;
  total: number;
  started_at: Timestamp;
  submitted_at: Timestamp | null;
  deadline_at: Timestamp | null;
  server_now: Timestamp;
  user: AttemptUserRef;
}

export interface AdminAttemptItem {
  position: number;
  stem: string;
  choices: Choice[];
  selected_key: string | null;
  correct_key: string;
  is_correct: boolean;
  explanation: string;
  topic: string;
}

export interface AdminAttemptDetail extends AdminAttempt {
  items: AdminAttemptItem[];
}

export interface ExtendAttemptBody {
  /** 1..120 minutes added to the current deadline. */
  minutes: number;
  /** Required, 1..500 characters. Stored in the audit log. */
  reason: string;
}

export interface ExtendAttemptResult {
  id: Uuid;
  previous_deadline_at: Timestamp;
  deadline_at: Timestamp;
  server_now: Timestamp;
}

export interface AdminReports {
  from: string;
  to: string;
  attempts_by_day: { date: string; count: number; avg_score: number | null }[];
  /** Challenge and Mock Board only (the modes with pass/fail). */
  pass_rate_by_mode: { mode: ExamMode; attempts: number; passed: number }[];
  subject_accuracy: { subject: string; kind: SubjectKind; accuracy_pct: number; answers: number }[];
  /** Ten buckets, "0-9" to "90-100". */
  score_distribution: { bucket: string; count: number }[];
}

export interface XpConfigItem {
  event: string;
  amount: number;
  daily_cap: number | null;
  enabled: boolean;
}

export interface LevelConfig {
  base_xp: number;
  growth_pct: number;
}

export interface RankItem {
  name: string;
  min_xp: number;
}

export interface AdminGoal {
  id: Uuid;
  title: string;
  period: GoalPeriod;
  kind: GoalKind;
  target: number;
  xp: number;
  active: boolean;
  sort_order: number;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type GoalBody = Partial<Pick<AdminGoal, "title" | "period" | "kind" | "target" | "xp" | "active" | "sort_order">>;

export type CriteriaType =
  | "answers_total"
  | "attempts_completed"
  | "mock_passed"
  | "streak_days"
  | "score_at_least"
  | "total_xp"
  | "level";

export interface Criteria {
  type: CriteriaType;
  threshold: number;
  mode?: ExamMode;
}

/** Achievement or reward definition (same shape). */
export interface CriteriaItem {
  id: Uuid;
  code: string;
  name: string;
  description: string;
  requirement: string;
  criteria: Criteria;
  active: boolean;
  sort_order: number;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type CriteriaBody = Partial<
  Pick<CriteriaItem, "code" | "name" | "description" | "requirement" | "criteria" | "active" | "sort_order">
>;

export type AnnouncementStatus = "draft" | "published" | "archived";

export interface AdminAnnouncement {
  id: Uuid;
  title: string;
  body: string;
  status: AnnouncementStatus;
  created_by: Uuid | null;
  published_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface AnnouncementBody {
  title: string;
  body: string;
}

export interface AuditLogEntry {
  id: Uuid;
  actor_id: Uuid | null;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string | null;
  request_id: string | null;
  created_at: Timestamp;
}

export type SystemSettings = Record<string, unknown>;
