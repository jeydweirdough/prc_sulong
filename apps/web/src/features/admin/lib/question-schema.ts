/**
 * C07 Question Editor validation. Mirrors the API's `check_content`
 * (apps/api/src/questions/service.rs) so errors appear inline before a round trip;
 * the API stays the authority.
 */
import { z } from "zod";
import type { QuestionBody } from "@sulong/contracts";

export const CHOICE_KEYS = ["A", "B", "C", "D", "E", "F"] as const;
export const MIN_CHOICES = 2;
export const MAX_CHOICES = 6;
export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 40;

/** Same as the API's normalize_tags: collapse whitespace, lower-case, drop empties and duplicates. */
export function normalizeTags(tags: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.trim().split(/\s+/).join(" ").toLowerCase();
    if (t && !out.includes(t)) out.push(t);
  }
  return out;
}

/** Splits typed input on commas or semicolons into normalized tags. */
export function parseTagInput(text: string): string[] {
  return normalizeTags(text.split(/[,;]/));
}

/** Same normalization as the API's `normalize_stem`: collapse whitespace, lower-case. */
export function normalizeText(s: string): string {
  return s.trim().split(/\s+/).join(" ").toLowerCase();
}

const choiceSchema = z.object({
  key: z.string(),
  text: z
    .string()
    .trim()
    .min(1, "Enter text for this choice.")
    .max(500, "Keep each choice to 500 characters."),
});

const baseSchema = z.object({
  subject_id: z.string().min(1, "Choose a subject."),
  topic_id: z.string().min(1, "Choose a topic."),
  competency_id: z.string().nullable().optional(),
  difficulty: z.enum(["easy", "medium", "hard"], { error: "Choose a difficulty." }),
  stem: z.string().trim().min(1, "Enter the question stem.").max(4000, "Keep the stem to 4000 characters."),
  choices: z
    .array(choiceSchema)
    .min(MIN_CHOICES, `Provide ${MIN_CHOICES} to ${MAX_CHOICES} choices.`)
    .max(MAX_CHOICES, `Provide ${MIN_CHOICES} to ${MAX_CHOICES} choices.`),
  correct_key: z.string().min(1, "Choose the correct answer."),
  explanation: z.string().max(4000, "Keep the explanation under 4000 characters."),
  hint: z.string().max(1000, "Keep the hint under 1000 characters."),
  source: z.string().max(1000, "Keep the source under 1000 characters."),
  tags: z
    .array(z.string())
    .transform((t) => normalizeTags(t))
    .pipe(
      z
        .array(z.string().max(MAX_TAG_LENGTH, `Keep each tag to ${MAX_TAG_LENGTH} characters.`))
        .max(MAX_TAGS, `Use at most ${MAX_TAGS} tags.`),
    ),
});

export type QuestionForm = z.input<typeof baseSchema>;

function refineContent(v: z.output<typeof baseSchema>, ctx: z.RefinementCtx) {
  const keysOk = v.choices.every((c, i) => c.key === CHOICE_KEYS[i]);
  if (!keysOk) ctx.addIssue({ code: "custom", path: ["choices"], message: "Choice keys must be A, B, C... in order." });
  const texts = v.choices.map((c) => normalizeText(c.text)).filter(Boolean);
  if (new Set(texts).size !== texts.length) {
    ctx.addIssue({ code: "custom", path: ["choices"], message: "Choices must be different from each other." });
  }
  if (v.correct_key && !v.choices.some((c) => c.key === v.correct_key)) {
    ctx.addIssue({ code: "custom", path: ["correct_key"], message: "The correct answer must be one of the choices." });
  }
}

/** Save draft: content rules only. */
export const draftSchema = baseSchema.superRefine(refineContent);

/** Publish: content rules plus a source or reference. */
export const publishSchema = baseSchema.superRefine((v, ctx) => {
  refineContent(v, ctx);
  if (!v.source.trim()) {
    ctx.addIssue({ code: "custom", path: ["source"], message: "Add a source or reference before publishing." });
  }
});

/** Flattens Zod issues to `{ field: message }` (first message per top-level field). */
export function issuesToFields(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const [head, idx, leaf] = issue.path;
    const key = head === "tags" ? "tags" : head === "choices" && typeof idx === "number" && leaf === "text" ? `choices.${idx}` : String(head ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export function validateQuestion(form: QuestionForm, mode: "draft" | "publish"):
  | { ok: true; body: QuestionBody }
  | { ok: false; fields: Record<string, string> } {
  const r = (mode === "publish" ? publishSchema : draftSchema).safeParse(form);
  if (!r.success) return { ok: false, fields: issuesToFields(r.error) };
  return { ok: true, body: toBody(r.data) };
}

export function toBody(v: z.output<typeof baseSchema>): QuestionBody {
  const opt = (s: string) => (s.trim() ? s.trim() : null);
  return {
    subject_id: v.subject_id,
    topic_id: v.topic_id,
    competency_id: v.competency_id || null,
    difficulty: v.difficulty,
    stem: v.stem.trim(),
    choices: v.choices.map((c) => ({ key: c.key, text: c.text.trim() })),
    correct_key: v.correct_key,
    explanation: v.explanation.trim(),
    hint: opt(v.hint),
    source: opt(v.source),
    tags: v.tags,
  };
}

/** Re-letters choices A, B, C... after an add or remove, keeping the correct answer on the same text. */
export function reletter(choices: { key: string; text: string }[], correctKey: string) {
  const idx = choices.findIndex((c) => c.key === correctKey);
  const next = choices.map((c, i) => ({ key: CHOICE_KEYS[i], text: c.text }));
  return { choices: next, correct_key: idx >= 0 ? CHOICE_KEYS[idx] : "" };
}

export function emptyQuestionForm(): QuestionForm {
  return {
    subject_id: "",
    topic_id: "",
    competency_id: null,
    difficulty: "medium",
    stem: "",
    choices: CHOICE_KEYS.slice(0, 4).map((key) => ({ key, text: "" })),
    correct_key: "",
    explanation: "",
    hint: "",
    source: "",
    tags: [],
  };
}
