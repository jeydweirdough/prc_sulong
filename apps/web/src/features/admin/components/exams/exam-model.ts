import { z } from "zod";
import type { AdminExam, AdminExamDetail, Difficulty, ExamConfig, ExamConfigBody, ExamMode, FeedbackPolicy, AttemptPeriod } from "@sulong/contracts";

/** The generated AdminExamDetail types enums as strings; narrow once at the boundary. */
export function narrowExamDetail(d: AdminExamDetail): { exam: AdminExam; configs: ExamConfig[] } {
  return {
    exam: { ...d.exam, mode: d.exam.mode as ExamMode, status: d.exam.status as AdminExam["status"], feedback_policy: (d.exam.feedback_policy ?? null) as FeedbackPolicy | null, subject_id: d.exam.subject_id ?? null, subject_name: d.exam.subject_name ?? null, current_config_id: d.exam.current_config_id ?? null, config_version: d.exam.config_version ?? null, item_count: d.exam.item_count ?? null, duration_seconds: d.exam.duration_seconds ?? null, published_at: d.exam.published_at ?? null },
    configs: d.configs.map((c) => ({
      ...c,
      duration_seconds: c.duration_seconds ?? null,
      passing_score: c.passing_score ?? null,
      attempt_limit: c.attempt_limit ?? null,
      attempt_period: (c.attempt_period ?? null) as AttemptPeriod | null,
      feedback_policy: c.feedback_policy as FeedbackPolicy,
      created_by: c.created_by ?? null,
      pool_rules: c.pool_rules.map((r) => ({ ...r, difficulty: (r.difficulty ?? null) as Difficulty | null })),
    })),
  };
}

/** Form state for an exam configuration (C10 and C11). Numbers stay strings while typing. */
export interface RuleRow {
  key: string;
  subject_id: string;
  topic_id: string;
  difficulty: "" | Difficulty;
  count: string;
}

export interface ConfigValues {
  duration_min: string;
  item_count: string;
  passing_score: string;
  part_floor: string;
  randomize_questions: boolean;
  randomize_choices: boolean;
  hints_enabled: boolean;
  feedback_policy: FeedbackPolicy;
  attempt_limit: string;
  attempt_period: "" | AttemptPeriod;
  pool_rules: RuleRow[];
}

export const MODES: ExamMode[] = ["practice", "challenge", "mock_board", "review"];
export const TIMED_MODES: ExamMode[] = ["challenge", "mock_board"];
export const isTimed = (mode: ExamMode) => TIMED_MODES.includes(mode);

export function defaultPolicy(mode: ExamMode): FeedbackPolicy {
  if (mode === "challenge") return "end";
  if (mode === "mock_board") return "after_submit";
  return "immediate";
}

let rowSeq = 0;
export function newRule(partial: Partial<RuleRow> = {}): RuleRow {
  rowSeq += 1;
  return { key: `r${rowSeq}`, subject_id: "", topic_id: "", difficulty: "", count: "10", ...partial };
}

/** Defaults mirror the API (exams/admin.rs validate_config). */
export function defaultConfig(mode: ExamMode): ConfigValues {
  const timed = isTimed(mode);
  return {
    duration_min: timed ? (mode === "mock_board" ? "120" : "30") : "",
    item_count: "20",
    passing_score: timed ? "75" : "",
    part_floor: "50",
    randomize_questions: true,
    randomize_choices: false,
    hints_enabled: mode === "practice",
    feedback_policy: defaultPolicy(mode),
    attempt_limit: "",
    attempt_period: "",
    pool_rules: [],
  };
}

export function configToValues(c: ExamConfig): ConfigValues {
  return {
    duration_min: c.duration_seconds == null ? "" : String(Math.round(c.duration_seconds / 60)),
    item_count: String(c.item_count),
    passing_score: c.passing_score == null ? "" : String(c.passing_score),
    part_floor: String(c.part_floor),
    randomize_questions: c.randomize_questions,
    randomize_choices: c.randomize_choices,
    hints_enabled: c.hints_enabled,
    feedback_policy: c.feedback_policy,
    attempt_limit: c.attempt_limit == null ? "" : String(c.attempt_limit),
    attempt_period: c.attempt_period ?? "",
    pool_rules: c.pool_rules.map((r) =>
      newRule({
        subject_id: r.subject_id ?? "",
        topic_id: r.topic_id ?? "",
        difficulty: r.difficulty ?? "",
        count: String(r.count),
      }),
    ),
  };
}

const intIn = (min: number, max: number, msg: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, msg)
    .transform(Number)
    .refine((n) => n >= min && n <= max, msg);

const optionalInt = (min: number, max: number, msg: string) =>
  z.union([z.literal("").transform(() => null), intIn(min, max, msg)]);

function schemaFor(mode: ExamMode) {
  const timed = isTimed(mode);
  return z
    .object({
      duration_min: timed
        ? intIn(1, 720, "Timed modes need a duration of 1 to 720 minutes.")
        : optionalInt(1, 720, "Use 1 to 720 minutes, or leave empty for untimed."),
      item_count: intIn(1, 500, "Use 1 to 500 items."),
      passing_score: optionalInt(0, 100, "Use 0 to 100."),
      part_floor: intIn(0, 100, "Use 0 to 100."),
      randomize_questions: z.boolean(),
      randomize_choices: z.boolean(),
      hints_enabled: z.boolean(),
      feedback_policy: z.enum(["immediate", "end", "after_submit"]),
      attempt_limit: optionalInt(1, 10_000, "Use at least 1."),
      attempt_period: z.enum(["", "day", "week", "month"]),
      pool_rules: z
        .array(
          z.object({
            key: z.string(),
            subject_id: z.string(),
            topic_id: z.string(),
            difficulty: z.enum(["", "easy", "medium", "hard"]),
            count: intIn(1, 500, "Each rule needs a count of 1 to 500."),
          }),
        )
        .max(50, "Use at most 50 pool rules."),
    })
    .superRefine((v, ctx) => {
      if ((v.attempt_limit == null) !== (v.attempt_period === "")) {
        ctx.addIssue({ code: "custom", path: ["attempt_period"], message: "Set the attempt limit and its period together." });
      }
      v.pool_rules.forEach((r, i) => {
        if (!r.subject_id && !r.topic_id) {
          ctx.addIssue({ code: "custom", path: ["pool_rules", i], message: "Each rule needs a subject or a topic." });
        }
      });
    });
}

export type ConfigErrors = Record<string, string>;

/** Validates form values for `mode` and returns the API body, or field errors keyed like the form. */
export function buildConfig(values: ConfigValues, mode: ExamMode): { body: ExamConfigBody | null; errors: ConfigErrors } {
  const r = schemaFor(mode).safeParse(values);
  if (!r.success) {
    const errors: ConfigErrors = {};
    for (const issue of r.error.issues) {
      const path = issue.path.slice(0, issue.path[0] === "pool_rules" ? 2 : 1).join(".");
      if (!errors[path]) errors[path] = issue.message;
    }
    return { body: null, errors };
  }
  const v = r.data;
  return {
    errors: {},
    body: {
      duration_seconds: v.duration_min == null ? null : v.duration_min * 60,
      item_count: v.item_count,
      passing_score: v.passing_score,
      part_floor: v.part_floor,
      randomize_questions: v.randomize_questions,
      randomize_choices: v.randomize_choices,
      hints_enabled: v.hints_enabled,
      feedback_policy: v.feedback_policy,
      attempt_limit: v.attempt_limit,
      attempt_period: v.attempt_period === "" ? null : v.attempt_period,
      pool_rules: v.pool_rules.map((p) => ({
        count: p.count,
        subject_id: p.subject_id || null,
        topic_id: p.topic_id || null,
        difficulty: p.difficulty || null,
      })),
    },
  };
}

/** Server field names (`config.duration_seconds`, `config.pool_rules.0`) mapped to form keys. */
export function serverConfigErrors(fields: Record<string, string>): ConfigErrors {
  const out: ConfigErrors = {};
  for (const [k, msg] of Object.entries(fields)) {
    const key = k.replace(/^config\./, "").replace(/^duration_seconds$/, "duration_min");
    out[key] = msg;
  }
  return out;
}

export function ruleCountSum(rules: RuleRow[]): number {
  return rules.reduce((s, r) => s + (Number.parseInt(r.count, 10) || 0), 0);
}
