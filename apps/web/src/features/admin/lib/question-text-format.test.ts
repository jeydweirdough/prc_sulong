import { describe, expect, it } from "vitest";
import { IMPORT_COLUMNS, parseCsv } from "./csv-template";
import type { QuestionForm } from "./question-schema";
import {
  AI_IMPORT_PROMPT,
  AI_SINGLE_PROMPT,
  applyParsedToForm,
  buildAiPrompt,
  formToTextInput,
  isReady,
  parseQuestionText,
  parseSingleQuestion,
  questionToText,
  SINGLE_TEXT_EXAMPLE,
  TEXT_FORMAT_EXAMPLE,
  toCsv,
} from "./question-text-format";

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

  it("uses the single-question prompt as the base when asked", () => {
    expect(buildAiPrompt([], AI_SINGLE_PROMPT)).toBe(AI_SINGLE_PROMPT);
    const p = buildAiPrompt([{ code: "GENED", name: "General Education", topics: [] }], AI_SINGLE_PROMPT);
    expect(p.startsWith(AI_SINGLE_PROMPT)).toBe(true);
    expect(p).toContain("GENED (General Education)");
  });

  it("keeps paragraphs in bracketed stems and explanations", () => {
    const { questions, issues } = parseQuestionText(`[subject: G] [topic: t] [difficulty: easy]
[q1] [ First paragraph.

Second paragraph? ]
[ A: a ] [correct]
[ B: b ]
Explanation: One.

Two.`);
    expect(issues).toEqual([]);
    expect(questions[0].stem).toBe("First paragraph.\n\nSecond paragraph?");
    expect(questions[0].explanation).toBe("One.\n\nTwo.");
  });

  it("reports [competency] as unused in the import, but reads it for the editor", () => {
    const text = "[subject: G] [topic: t] [difficulty: easy] [competency: C-1.2]\n[q1] [ x ]\n[ A: a ] [correct]\n[ B: b ]";
    const imp = parseQuestionText(text);
    expect(imp.issues.some((i) => /"competency" is not used/.test(i.message))).toBe(true);
    expect(imp.questions[0].competency_code).toBe("");
    const ed = parseQuestionText(text, { competency: true });
    expect(ed.issues).toEqual([]);
    expect(ed.questions[0].competency_code).toBe("C-1.2");
  });
});

describe("single question (Question Editor text mode)", () => {
  const full = {
    subject_code: "GENED",
    topic_code: "gened-english",
    competency_code: "EN-1",
    difficulty: "hard",
    stem: "Read the passage.\n\nWhich word is a noun?",
    choices: [
      { key: "A", text: "quickly" },
      { key: "B", text: "happiness, joy" },
      { key: "C", text: "beautiful [adj]" },
    ],
    correct_key: "B",
    explanation: "Happiness names a feeling.\nSo it is a noun.\n\nSecond paragraph.",
    hint: "A noun names a thing.",
    source: "Textbook p. 12",
    tags: ["grammar", "parts of speech"],
  };

  it("parses the format-help example with no issues", () => {
    const r = parseSingleQuestion(SINGLE_TEXT_EXAMPLE);
    expect(r.issues).toEqual([]);
    expect(r.question?.correct_key).toBe("B");
  });

  it("round-trips through text", () => {
    const text = questionToText(full);
    const r = parseSingleQuestion(text);
    expect(r.issues).toEqual([]);
    expect(r.blocking).toBe(false);
    expect(r.question).toMatchObject({ ...full, choices: full.choices, tags: full.tags });
    // Writing it again gives the same text.
    expect(questionToText(r.question!)).toBe(text);
  });

  it("writes the expected format and leaves out empty fields", () => {
    const text = questionToText({ ...full, competency_code: "", explanation: "", hint: "", source: "", tags: [], subject_code: "" });
    expect(text).toBe(
      "[topic: gened-english] [difficulty: hard]\n[q1] [ Read the passage.\n\nWhich word is a noun? ]\n[ A: quickly ]\n[ B: happiness, joy ] [correct_answer]\n[ C: beautiful [adj] ]\n",
    );
  });

  it("round-trips a blank new question without blocking", () => {
    const blank = {
      subject_code: "",
      topic_code: "",
      difficulty: "medium",
      stem: "",
      choices: ["A", "B", "C", "D"].map((key) => ({ key, text: "" })),
      correct_key: "",
      explanation: "",
      hint: "",
      source: "",
      tags: [],
    };
    const r = parseSingleQuestion(questionToText(blank));
    expect(r.blocking).toBe(false);
    expect(r.issues.length).toBeGreaterThan(0);
    expect(r.issues.every((i) => i.soft)).toBe(true);
    expect(r.question?.choices).toHaveLength(4);
    expect(r.question?.stem).toBe("");
  });

  it("blocks on no question, several questions, or unreadable lines", () => {
    expect(parseSingleQuestion("").blocking).toBe(true);
    expect(parseSingleQuestion("").question).toBeNull();
    const two = parseSingleQuestion(`${questionToText(full)}\n${questionToText(full)}`);
    expect(two.blocking).toBe(true);
    expect(two.question?.stem).toBe(full.stem);
    expect(two.issues.some((i) => /Only one question/.test(i.message))).toBe(true);
    const odd = parseSingleQuestion(`${questionToText(full)}something odd`);
    expect(odd.blocking).toBe(true);
    expect(odd.issues.find((i) => !i.soft)?.line).toBe(15);
  });

  describe("form mapping", () => {
    const cat = {
      subjects: [
        { id: "s1", code: "GENED" },
        { id: "s2", code: "PROFED" },
      ],
      topics: [
        { id: "t1", subject_id: "s1", code: "gened-english" },
        { id: "t2", subject_id: "s2", code: "profed-child" },
      ],
      competencies: [{ id: "c1", topic_id: "t1", code: "EN-1" }],
    };
    const form: QuestionForm = {
      subject_id: "s2",
      topic_id: "t2",
      competency_id: null,
      difficulty: "medium",
      stem: "old",
      choices: [],
      correct_key: "",
      explanation: "",
      hint: "",
      source: "",
      tags: [],
    };

    it("turns codes into ids and back", () => {
      const text = questionToText(full);
      const q = parseSingleQuestion(text).question!;
      const r = applyParsedToForm(form, q, cat, text);
      expect(r.issues).toEqual([]);
      expect(r.form).toEqual({
        subject_id: "s1",
        topic_id: "t1",
        competency_id: "c1",
        difficulty: "hard",
        stem: full.stem,
        choices: full.choices,
        correct_key: "B",
        explanation: full.explanation,
        hint: full.hint,
        source: full.source,
        tags: full.tags,
      });
      expect(questionToText(formToTextInput(r.form, cat))).toBe(text);
    });

    it("leaves fields unchanged for unknown codes and reports the line", () => {
      const text = "[difficulty: easy]\n[subject: NOPE]\n[topic: nope]\n[q1] [ x ]\n[ A: a ] [correct]\n[ B: b ]";
      const q = parseSingleQuestion(text).question!;
      const r = applyParsedToForm(form, q, cat, text);
      expect(r.form.subject_id).toBe("s2");
      expect(r.form.topic_id).toBe("t2");
      expect(r.issues.map((i) => [i.line, /Unknown (subject|topic) code/.test(i.message)])).toEqual([
        [2, true],
        [3, true],
      ]);
    });

    it("clears codes that were removed and keeps a valid difficulty only", () => {
      const text = "[difficulty: tricky]\n[q1] [ x ]\n[ A: a ] [correct]\n[ B: b ]";
      const q = parseSingleQuestion(text).question!;
      const r = applyParsedToForm(form, q, cat, text);
      expect(r.form).toMatchObject({ subject_id: "", topic_id: "", competency_id: null, difficulty: "medium" });
    });

    it("waits for competencies to load before reporting an unknown one", () => {
      const text = "[subject: GENED] [topic: gened-english] [difficulty: easy] [competency: EN-9]\n[q1] [ x ]\n[ A: a ] [correct]\n[ B: b ]";
      const q = parseSingleQuestion(text).question!;
      expect(applyParsedToForm(form, q, { ...cat, competencies: undefined }, text).issues).toEqual([]);
      const r = applyParsedToForm(form, q, cat, text);
      expect(r.form.competency_id).toBeNull();
      expect(r.issues[0]).toMatchObject({ line: 1, message: expect.stringMatching(/Unknown competency code "EN-9"/) });
    });
  });
});
