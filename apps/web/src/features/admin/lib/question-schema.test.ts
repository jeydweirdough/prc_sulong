import { describe, expect, it } from "vitest";
import { emptyQuestionForm, parseTagInput, reletter, validateQuestion, type QuestionForm } from "./question-schema";

function valid(): QuestionForm {
  return {
    ...emptyQuestionForm(),
    subject_id: "s1",
    topic_id: "t1",
    stem: "  Which is a prime number?  ",
    choices: [
      { key: "A", text: "4" },
      { key: "B", text: "7" },
      { key: "C", text: "9" },
    ],
    correct_key: "B",
  };
}

describe("question editor schema", () => {
  it("accepts a valid draft and trims into the API body", () => {
    const r = validateQuestion(valid(), "draft");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.body.stem).toBe("Which is a prime number?");
      expect(r.body.hint).toBeNull();
      expect(r.body.source).toBeNull();
      expect(r.body.competency_id).toBeNull();
    }
  });

  it("requires 2 to 6 choices", () => {
    const one = validateQuestion({ ...valid(), choices: [{ key: "A", text: "4" }], correct_key: "A" }, "draft");
    expect(one.ok).toBe(false);
    if (!one.ok) expect(one.fields.choices).toMatch(/2 to 6/);
    const seven = validateQuestion(
      { ...valid(), choices: ["A", "B", "C", "D", "E", "F", "G"].map((key, i) => ({ key, text: `c${i}` })), correct_key: "A" },
      "draft",
    );
    expect(seven.ok).toBe(false);
    if (!seven.ok) expect(seven.fields.choices).toMatch(/2 to 6/);
  });

  it("rejects duplicate choices after normalization", () => {
    const r = validateQuestion({ ...valid(), choices: [{ key: "A", text: "Seven" }, { key: "B", text: "  seven " }], correct_key: "A" }, "draft");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fields.choices).toMatch(/different/);
  });

  it("flags an empty choice on its own field", () => {
    const r = validateQuestion({ ...valid(), choices: [{ key: "A", text: "4" }, { key: "B", text: " " }], correct_key: "A" }, "draft");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fields["choices.1"]).toBeTruthy();
  });

  it("requires the correct key to be one of the choices", () => {
    const r = validateQuestion({ ...valid(), correct_key: "E" }, "draft");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fields.correct_key).toMatch(/one of the choices/);
    const none = validateQuestion({ ...valid(), correct_key: "" }, "draft");
    expect(none.ok).toBe(false);
  });

  it("enforces stem, explanation and hint lengths", () => {
    const r = validateQuestion({ ...valid(), stem: "x".repeat(4001), hint: "h".repeat(1001), explanation: "e".repeat(4001) }, "draft");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fields.stem).toBeTruthy();
      expect(r.fields.hint).toBeTruthy();
      expect(r.fields.explanation).toBeTruthy();
    }
  });

  it("needs a source to publish but not to save a draft", () => {
    expect(validateQuestion(valid(), "draft").ok).toBe(true);
    const pub = validateQuestion(valid(), "publish");
    expect(pub.ok).toBe(false);
    if (!pub.ok) expect(pub.fields.source).toMatch(/source/i);
    expect(validateQuestion({ ...valid(), source: "DepEd K-12 guide, p. 4" }, "publish").ok).toBe(true);
  });

  it("re-letters choices and keeps the correct answer on the same text", () => {
    const removed = [
      { key: "A", text: "4" },
      { key: "C", text: "9" },
    ];
    expect(reletter(removed, "C")).toEqual({ choices: [{ key: "A", text: "4" }, { key: "B", text: "9" }], correct_key: "B" });
    expect(reletter(removed, "B").correct_key).toBe("");
  });

  it("normalizes tags like the API: lower-case, collapsed, de-duplicated", () => {
    expect(parseTagInput("Reading,  reading ; Grammar  Rules,,")).toEqual(["reading", "grammar rules"]);
    const r = validateQuestion({ ...valid(), tags: ["Assessment", "assessment", " "] }, "draft");
    expect(r.ok && r.body.tags).toEqual(["assessment"]);
  });

  it("limits tags to 20 of at most 40 characters", () => {
    const many = Array.from({ length: 21 }, (_, i) => `tag${i}`);
    const tooMany = validateQuestion({ ...valid(), tags: many }, "draft");
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.fields.tags).toMatch(/20/);
    const tooLong = validateQuestion({ ...valid(), tags: ["x".repeat(41)] }, "draft");
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.fields.tags).toMatch(/40/);
    expect(validateQuestion({ ...valid(), tags: ["x".repeat(40)] }, "draft").ok).toBe(true);
  });
});
