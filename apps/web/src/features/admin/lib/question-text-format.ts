/**
 * C08 Question Import, text mode: a forgiving bracketed text format (easy to get
 * from ChatGPT, Claude or Gemini), parsed in the browser and converted to the
 * same CSV the import endpoint already validates (see csv-template.ts).
 *
 *   [subject: GENED] [topic: gened-english] [difficulty: easy]
 *   [q1] [ Which word is a noun? ] [multiple_choice]
 *   [ A: quickly ]
 *   [ B: happiness ] [correct_answer]
 *   Explanation: ...   Hint: ...   Tags: a, b   Source: ...
 */
import { buildTemplateCsv, IMPORT_COLUMNS, type ImportColumn } from "./csv-template";

export const MAX_TEXT_CHOICES = 6;
const KEYS = ["A", "B", "C", "D", "E", "F"] as const;
const DIFFICULTIES = ["easy", "medium", "hard"] as const;

export interface ParsedChoice {
  key: string;
  text: string;
}

export interface ParsedQuestion {
  /** 1-based line of the question's first line in the pasted text. */
  line: number;
  /** The number written in the tag ([q12] gives "12"), or the position when none was written. */
  number: string;
  subject_code: string;
  topic_code: string;
  difficulty: string;
  stem: string;
  choices: ParsedChoice[];
  /** Upper-case key of the one correct choice, or "" when none (or several) were marked. */
  correct_key: string;
  explanation: string;
  hint: string;
  source: string;
  tags: string[];
  /** Problems found in this question (also listed in the result's issues with line numbers). */
  problems: string[];
}

export interface TextIssue {
  line: number;
  message: string;
}

export interface TextParseResult {
  questions: ParsedQuestion[];
  issues: TextIssue[];
}

type Meta = { subject_code: string; topic_code: string; difficulty: string };
type TextField = "explanation" | "hint" | "source";

const META_TAG = /\[\s*(subject|topic|difficulty|competency)\s*:\s*([^\]]*)\]/gi;
const TYPE_TAG = /\[\s*(?:multiple[_ -]?choice|mcq|single[_ -]?choice)\s*\]/gi;
const CORRECT_TAG = /\[\s*(?:correct(?:[_ ]answer)?|answer|right)\s*\]/gi;
const QUESTION_TAG = /^\[\s*q(?:uestion)?\s*(\d*)\s*\]\s*(.*)$/i;
const NUMBERED_QUESTION = /^(?:q(?:uestion)?\s*)?(\d{1,4})\s*[.)]\s+(.+)$/i;
const CHOICE = /^([A-Ha-h])\s*[:.)]\s*(.*)$/;
const FIELD =
  /^(explanation|rationale|hint|tags?|source|reference|answer|correct(?:[ _]answer)?|subject|topic|difficulty|points?|type)\s*:\s*(.*)$/i;

function stripOuterBrackets(s: string): string {
  const t = s.trim();
  if (t.startsWith("[") && t.endsWith("]")) return t.slice(1, -1).trim();
  return t;
}

function splitTags(s: string): string[] {
  return s
    .split(/[,;]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Parses pasted text. Never throws: anything it can't read becomes an issue with a line number. */
export function parseQuestionText(raw: string): TextParseResult {
  const lines = raw.replace(/^﻿/, "").split(/\r\n|\r|\n/);
  const questions: ParsedQuestion[] = [];
  const issues: TextIssue[] = [];
  const defaults: Meta = { subject_code: "", topic_code: "", difficulty: "" };

  const st: { q: ParsedQuestion | null } = { q: null };
  let correctMarks: string[] = [];
  let explicitAnswer: { key: string; line: number } | null = null;
  /** The field the next unrecognised line continues (multi-line stems and explanations). */
  const flow: { continues: "stem" | TextField | null; stemOpen: boolean } = { continues: null, stemOpen: false };

  const issue = (line: number, message: string) => issues.push({ line, message });

  const applyMeta = (target: Meta, key: string, value: string, line: number) => {
    const v = value.trim();
    switch (key.toLowerCase()) {
      case "subject":
        target.subject_code = v.toUpperCase();
        break;
      case "topic":
        target.topic_code = v.toLowerCase();
        break;
      case "difficulty":
        target.difficulty = v.toLowerCase();
        break;
      default:
        issue(line, `"${key}" is not used by the import. Remove it, or set it later in the Question Editor.`);
    }
  };

  const finish = () => {
    const q = st.q;
    if (!q) return;
    const label = `Question ${q.number}`;
    const p = q.problems;
    q.stem = q.stem.trim();
    q.explanation = q.explanation.trim();
    q.hint = q.hint.trim();
    if (!q.stem) p.push(`${label} has no question text.`);
    if (q.choices.length < 2) p.push(`${label} needs at least 2 choices.`);
    if (!q.subject_code) p.push(`${label} has no subject. Add [subject: CODE] above it.`);
    if (!q.topic_code) p.push(`${label} has no topic. Add [topic: code] above it.`);
    if (!q.difficulty) p.push(`${label} has no difficulty. Add [difficulty: easy], medium or hard.`);
    else if (!(DIFFICULTIES as readonly string[]).includes(q.difficulty))
      p.push(`${label}: difficulty must be easy, medium or hard, not "${q.difficulty}".`);
    const marks = [...new Set([...correctMarks, ...(explicitAnswer ? [explicitAnswer.key] : [])])];
    if (explicitAnswer && !q.choices.some((c) => c.key === explicitAnswer?.key))
      p.push(`${label}: the answer ${explicitAnswer.key} is not one of its choices.`);
    if (marks.length === 0) p.push(`${label} has no correct answer. Add [correct_answer] after the right choice.`);
    else if (marks.length > 1) p.push(`${label} has more than one correct answer (${marks.join(", ")}). Mark exactly one.`);
    q.correct_key = marks.length === 1 && q.choices.some((c) => c.key === marks[0]) ? marks[0] : "";
    for (const m of p) issue(q.line, m);
    questions.push(q);
    st.q = null;
    correctMarks = [];
    explicitAnswer = null;
    flow.continues = null;
    flow.stemOpen = false;
  };

  const start = (line: number, number: string, rest: string) => {
    finish();
    const q: ParsedQuestion = {
      line,
      number: number || String(questions.length + 1),
      ...defaults,
      stem: "",
      choices: [],
      correct_key: "",
      explanation: "",
      hint: "",
      source: "",
      tags: [],
      problems: [],
    };
    st.q = q;
    // Inline settings on the question line apply to this question only.
    let body = rest.replace(META_TAG, (_m, k: string, v: string) => {
      applyMeta(q, k, v, line);
      return " ";
    });
    body = body.replace(TYPE_TAG, " ").trim();
    if (body.startsWith("[") && !body.endsWith("]")) {
      flow.stemOpen = true;
      body = body.slice(1);
    } else body = stripOuterBrackets(body);
    q.stem = body.trim();
    flow.continues = "stem";
  };

  for (let i = 0; i < lines.length; i++) {
    const n = i + 1;
    const q = st.q;
    const original = lines[i];
    const line = original.trim();
    if (!line) {
      if (!flow.stemOpen) flow.continues = null;
      continue;
    }
    if (/^```/.test(line) || /^-{3,}$/.test(line)) continue;

    // Header line: only [subject: ...] [topic: ...] [difficulty: ...] tags.
    if (line.replace(META_TAG, "").trim() === "" && /\[\s*(subject|topic|difficulty|competency)\s*:/i.test(line)) {
      finish();
      for (const m of line.matchAll(META_TAG)) applyMeta(defaults, m[1], m[2], n);
      continue;
    }

    // A stem that opened with "[" and continues over several lines.
    if (q && flow.stemOpen) {
      let part = line.replace(TYPE_TAG, " ").trim();
      if (part.endsWith("]")) {
        part = part.slice(0, -1);
        flow.stemOpen = false;
      }
      q.stem = `${q.stem}\n${part.trim()}`.trim();
      continue;
    }

    const qm = QUESTION_TAG.exec(line);
    if (qm) {
      start(n, qm[1], qm[2]);
      continue;
    }

    // Choice: "[ A: text ] [correct]", "A. text *", "A) text", "*B: text".
    let correct = false;
    let body = line;
    if (CORRECT_TAG.test(body)) {
      correct = true;
      body = body.replace(CORRECT_TAG, " ").trim();
    }
    CORRECT_TAG.lastIndex = 0;
    body = stripOuterBrackets(body);
    if (body.startsWith("*")) {
      correct = true;
      body = body.slice(1).trim();
    }
    if (/\s\*$|^[^*]*\*$/.test(body) && !body.endsWith("**")) {
      correct = true;
      body = body.slice(0, -1).trim();
    }
    body = stripOuterBrackets(body);
    // Once an explanation or hint has started, "e.g. ..." on the next line is prose, not choice E.
    const inProse = flow.continues === "explanation" || flow.continues === "hint";
    const cm = q && !inProse ? CHOICE.exec(body) : null;
    if (q && cm) {
      const cur = q;
      const written = cm[1].toUpperCase();
      const text = stripOuterBrackets(cm[2]);
      const pos = cur.choices.length;
      if (pos >= MAX_TEXT_CHOICES) {
        issue(n, `Question ${cur.number}: only ${MAX_TEXT_CHOICES} choices (A to F) are supported.`);
        continue;
      }
      const key = KEYS[pos];
      if (written !== key) issue(n, `Question ${cur.number}: choice ${written} is in position ${key}. Letter the choices A, B, C… in order.`);
      if (!text) issue(n, `Question ${cur.number}: choice ${key} is empty.`);
      cur.choices.push({ key, text });
      if (correct) correctMarks.push(key);
      flow.continues = null;
      continue;
    }

    // Labelled field: "Explanation: ...", "Rationale: ...", "Tags: a, b", "Answer: C".
    const fm = FIELD.exec(stripOuterBrackets(line));
    if (fm) {
      const key = fm[1].toLowerCase();
      const value = fm[2].trim();
      if (key.startsWith("point") || key === "type") continue;
      if (!q) {
        if (key === "subject" || key === "topic" || key === "difficulty") applyMeta(defaults, key, value, n);
        else issue(n, "This line is not part of a question. Start each question with [q1], [q2]…");
        continue;
      }
      const cur = q;
      flow.continues = null;
      if (key === "explanation" || key === "rationale") {
        cur.explanation = value;
        flow.continues = "explanation";
      } else if (key === "hint") {
        cur.hint = value;
        flow.continues = "hint";
      } else if (key === "source" || key === "reference") cur.source = value;
      else if (key === "tag" || key === "tags") cur.tags = splitTags(value);
      else if (key === "subject" || key === "topic" || key === "difficulty") applyMeta(cur, key, value, n);
      else {
        // "C", "C.", "(C)", "C) Manila" all mean C.
        const am = /^[[(]?\s*([A-Ha-h])(?![A-Za-z])/.exec(value);
        if (!am) issue(n, `Question ${cur.number}: write the answer as one letter, for example "Answer: C".`);
        else explicitAnswer = { key: am[1].toUpperCase(), line: n };
      }
      continue;
    }

    const nm = NUMBERED_QUESTION.exec(line);
    if (nm && (!q || q.choices.length > 0)) {
      start(n, nm[1], nm[2]);
      continue;
    }

    if (q && flow.continues) {
      const cur = q;
      const text = stripOuterBrackets(line.replace(TYPE_TAG, " "));
      if (flow.continues === "stem") {
        if (cur.choices.length === 0) cur.stem = `${cur.stem}\n${text}`.trim();
      } else cur[flow.continues] = `${cur[flow.continues]}\n${original.trim()}`;
      continue;
    }

    issue(
      n,
      q
        ? `Question ${q.number}: this line was not understood. Use "[ A: text ]" for choices or "Explanation:", "Hint:", "Tags:", "Source:".`
        : "This line is not part of a question. Start each question with [q1], [q2]…",
    );
  }
  finish();
  issues.sort((a, b) => a.line - b.line);
  return { questions, issues };
}

/** A question is ready when the browser found nothing wrong (the server still validates codes and duplicates). */
export function isReady(q: ParsedQuestion): boolean {
  return q.problems.length === 0;
}

function toRow(q: ParsedQuestion): Record<ImportColumn, string> {
  const row = Object.fromEntries(IMPORT_COLUMNS.map((c) => [c, ""])) as Record<ImportColumn, string>;
  row.subject_code = q.subject_code;
  row.topic_code = q.topic_code;
  row.difficulty = q.difficulty;
  row.stem = q.stem;
  q.choices.slice(0, MAX_TEXT_CHOICES).forEach((c, i) => {
    row[`choice_${KEYS[i].toLowerCase()}` as ImportColumn] = c.text;
  });
  row.correct_key = q.correct_key;
  row.explanation = q.explanation;
  row.hint = q.hint;
  row.source = q.source;
  row.tags = q.tags.join(";");
  return row;
}

/** The CSV the import endpoint accepts: header row, RFC 4180 quoting, CRLF line endings. */
export function toCsv(questions: readonly ParsedQuestion[]): string {
  return buildTemplateCsv(questions.map(toRow));
}

/** Two-question example for "Insert example". */
export const TEXT_FORMAT_EXAMPLE = `[subject: GENED] [topic: gened-english] [difficulty: easy]
[q1] [ Which word is a noun? ]
[ A: quickly ]
[ B: happiness ] [correct_answer]
[ C: beautiful ]
[ D: run ]
Explanation: "Happiness" names a feeling, so it is a noun. The others are an adverb, an adjective and a verb.
Hint: A noun names a person, place, thing or idea.
Tags: grammar, parts of speech
Source: Your reference, e.g. a textbook and page

[subject: GENED] [topic: gened-socsci] [difficulty: medium]
[q2] [ Who is known as the "Father of the Philippine Revolution"? ]
[ A: Jose Rizal ]
[ B: Emilio Aguinaldo ]
[ C: Andres Bonifacio ] [correct_answer]
[ D: Apolinario Mabini ]
Explanation: Andres Bonifacio founded the Katipunan, which started the revolution in 1896.
Tags: philippine history
Source: Your reference, e.g. a textbook and page
`;

/** Copyable instructions that make an AI convert any document into the text format above. */
export const AI_IMPORT_PROMPT = `You convert exam reviewer material into the Sulong question text format.
Convert the document I give you (PDF, Word, image or pasted text) into multiple-choice questions in EXACTLY this format.

OUTPUT RULES
- Output raw plain text only. No markdown, no code fences (\`\`\`), no headings, no introduction or closing remarks.
- Keep every question from the document. Do not invent, merge, skip or duplicate questions.
- Every question is multiple choice with 4 choices (A to D) and exactly ONE correct answer.
- Put [correct_answer] after the correct choice, on the same line.
- Always include an Explanation line saying why the answer is correct. Hint, Tags and Source are optional.
- Keep each question's text and each choice on one line.

FORMAT
Start with a settings line. It applies to every question below it until you write a new settings line:
[subject: SUBJECT_CODE] [topic: topic-code] [difficulty: easy|medium|hard]

Then each question:
[q1] [ Question text? ]
[ A: First choice ]
[ B: Second choice ] [correct_answer]
[ C: Third choice ]
[ D: Fourth choice ]
Explanation: Why B is correct.
Hint: A short clue (optional).
Tags: tag one, tag two (optional)
Source: Book or document and page (optional)

Leave one blank line between questions. Number them [q1], [q2], [q3]…
Use only the subject and topic codes listed below. Pick the topic that best fits each question and start a new settings line when the topic or difficulty changes.`;

export interface PromptCatalogEntry {
  code: string;
  name: string;
  topics: { code: string; name: string }[];
}

/** The AI prompt with the real subject and topic codes appended. */
export function buildAiPrompt(catalog: readonly PromptCatalogEntry[]): string {
  if (catalog.length === 0) return AI_IMPORT_PROMPT;
  const lines = catalog.map((s) => {
    const topics = s.topics.length ? s.topics.map((t) => `  - ${t.code} (${t.name})`).join("\n") : "  - (no topics yet)";
    return `${s.code} (${s.name})\n${topics}`;
  });
  return `${AI_IMPORT_PROMPT}\n\nVALID SUBJECT AND TOPIC CODES\n${lines.join("\n")}`;
}
