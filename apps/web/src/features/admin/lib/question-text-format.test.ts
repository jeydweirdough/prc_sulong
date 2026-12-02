import { describe, expect, it } from "vitest";
import { IMPORT_COLUMNS, parseCsv } from "./csv-template";
import { AI_IMPORT_PROMPT, buildAiPrompt, isReady, parseQuestionText, TEXT_FORMAT_EXAMPLE, toCsv } from "./question-text-format";

const col = (name: (typeof IMPORT_COLUMNS)[number]) => IMPORT_COLUMNS.indexOf(name);

describe("question text format", () => {
  it("parses the canonical bracketed format", () => {
    const { questions, issues } = parseQuestionText(`[subject: GENED] [topic: GENED-ENG] [difficulty: easy]
[q1] [ What is the capital of the Philippines? ] [multiple_choice]
[ A: Quezon City ]
[ B: Cebu City ]
[ C: Manila ] [correct_answer]
[ D: Davao City ]
Explanation: Manila is the capital.
Hint: Think of the seat of government.
Tags: geography, capitals
Source: DepEd module 3`);
    expect(issues).toEqual([]);
    expect(questions).toHaveLength(1);
    const q = questions[0];
    expect(q).toMatchObject({
      line: 2,
      number: "1",
      subject_code: "GENED",
      topic_code: "gened-eng",
      difficulty: "easy",
      stem: "What is the capital of the Philippines?",
      correct_key: "C",
      explanation: "Manila is the capital.",
      hint: "Think of the seat of government.",
      source: "DepEd module 3",
      tags: ["geography", "capitals"],
    });
    expect(q.choices.map((c) => c.key)).toEqual(["A", "B", "C", "D"]);
    expect(q.choices[2].text).toBe("Manila");
    expect(isReady(q)).toBe(true);
  });

  it("parses the built-in example with no issues", () => {
    const { questions, issues } = parseQuestionText(TEXT_FORMAT_EXAMPLE);
    expect(issues).toEqual([]);
    expect(questions.map((q) => [q.topic_code, q.difficulty, q.correct_key])).toEqual([
      ["gened-english", "easy", "B"],
      ["gened-socsci", "medium", "C"],
    ]);
  });

  it("carries header defaults forward until changed, and inline settings override one question", () => {
    const { questions } = parseQuestionText(`[subject: PROFED] [topic: profed-child] [difficulty: hard]
[q1] [ One ]
A. a *
B. b
[q2] [difficulty: easy] [ Two ]
A) a
B) b [correct]
[q3] [ Three ]
[ A: a ]
[ B: b ] [correct_answer]
[topic: profed-assess]
[q4] [ Four ]
[ A: a ] [correct]
[ B: b ]`);
    expect(questions.map((q) => [q.topic_code, q.difficulty])).toEqual([
      ["profed-child", "hard"],
      ["profed-child", "easy"],
      ["profed-child", "hard"],
      ["profed-assess", "hard"],
    ]);
    expect(questions.map((q) => q.correct_key)).toEqual(["A", "B", "B", "A"]);
  });

  it("accepts [q] without a number, Rationale, * markers, Answer: lines and ignores code fences", () => {
    const { questions, issues } = parseQuestionText("```text\n[subject: GENED] [topic: gened-math] [difficulty: medium]\n[q] [ 2 + 2 = ? ]\n*A: 4\nB: 5\nRationale: Basic addition.\n\n[q] [ 3 + 3 = ? ]\nA: 5\nB: 6\nAnswer: B\n```");
    expect(issues).toEqual([]);
    expect(questions.map((q) => [q.number, q.correct_key, q.explanation])).toEqual([
      ["1", "A", "Basic addition."],
      ["2", "B", ""],
    ]);
  });

  it("reads Answer: lines written with the choice text", () => {
    const base = "[subject: G] [topic: t] [difficulty: easy]\n[q1] [ x ]\nA. one\nB. two\nC. three\n";
    expect(parseQuestionText(`${base}Answer: C) three`).questions[0].correct_key).toBe("C");
    expect(parseQuestionText(`${base}Correct answer: (b)`).questions[0].correct_key).toBe("B");
    expect(parseQuestionText(`${base}Answer: three`).issues.some((i) => /one letter/.test(i.message))).toBe(true);
  });

  it("supports multi-line stems and explanations", () => {
    const { questions, issues } = parseQuestionText(`[subject: GENED] [topic: gened-english] [difficulty: easy]
[q1] [ Read the passage.
Which word is a verb? ]
[ A: run ] [correct_answer]
[ B: blue ]
Explanation: First line.
e.g. second line.`);
    expect(issues).toEqual([]);
    expect(questions[0].stem).toBe("Read the passage.\nWhich word is a verb?");
    expect(questions[0].explanation).toBe("First line.\ne.g. second line.");
  });

  it("reports problems with line numbers", () => {
    const { questions, issues } = parseQuestionText(`stray text
[q1] [ No settings, no answer ]
[ A: a ]
[ B: b ]

[subject: GENED] [topic: gened-math] [difficulty: tricky]
[q2] [ Two answers ]
[ A: a ] [correct]
[ B: b ] [correct]
something odd`);
    expect(questions).toHaveLength(2);
    expect(questions.every((q) => !isReady(q))).toBe(true);
    const lines = issues.map((i) => i.line);
    expect(lines[0]).toBe(1);
    expect(issues.filter((i) => i.line === 2).map((i) => i.message).join(" ")).toMatch(/no subject.*no topic.*no difficulty.*no correct answer/);
    expect(issues.some((i) => i.line === 7 && /difficulty must be easy, medium or hard/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.line === 7 && /more than one correct answer \(A, B\)/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.line === 10)).toBe(true);
    expect(questions[1].correct_key).toBe("");
  });

  it("flags too few or too many choices", () => {
    const many = ["[subject: G] [topic: t] [difficulty: easy]", "[q1] [ x ]", ..."ABCDEFG".split("").map((k) => `[ ${k}: ${k} ]`), "Answer: A"].join("\n");
    const r = parseQuestionText(many);
    expect(r.questions[0].choices).toHaveLength(6);
    expect(r.issues.some((i) => /only 6 choices/.test(i.message))).toBe(true);
    const one = parseQuestionText("[subject: G] [topic: t] [difficulty: easy]\n[q1] [ x ]\n[ A: a ] [correct]");
    expect(one.issues.some((i) => /at least 2 choices/.test(i.message))).toBe(true);
  });

  it("converts to the import CSV with RFC 4180 quoting", () => {
    const { questions } = parseQuestionText(`[subject: GENED] [topic: gened-english] [difficulty: easy]
[q1] [ Which is "correct", grammatically? ]
[ A: It's, fine ] [correct_answer]
[ B: Its fine ]
Explanation: Line one.
Line two.
Tags: grammar; usage, apostrophes`);
    const csv = toCsv(questions);
    expect(csv.endsWith("\r\n")).toBe(true);
    const rows = parseCsv(csv);
    expect(rows[0]).toEqual([...IMPORT_COLUMNS]);
    const r = rows[1];
    expect(r[col("stem")]).toBe('Which is "correct", grammatically?');
    expect(r[col("choice_a")]).toBe("It's, fine");
    expect(r[col("choice_c")]).toBe("");
    expect(r[col("correct_key")]).toBe("A");
    expect(r[col("explanation")]).toBe("Line one.\nLine two.");
    expect(r[col("tags")]).toBe("grammar;usage;apostrophes");
    expect(r[col("subject_code")]).toBe("GENED");
  });

  it("appends real catalog codes to the AI prompt", () => {
    expect(buildAiPrompt([])).toBe(AI_IMPORT_PROMPT);
    const p = buildAiPrompt([{ code: "GENED", name: "General Education", topics: [{ code: "gened-math", name: "Mathematics" }] }]);
    expect(p.startsWith(AI_IMPORT_PROMPT)).toBe(true);
    expect(p).toContain("GENED (General Education)");
    expect(p).toContain("- gened-math (Mathematics)");
    expect(AI_IMPORT_PROMPT).toMatch(/no code fences/i);
  });
});
