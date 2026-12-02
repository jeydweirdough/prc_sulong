import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as content from "./index";

const { BANNED_TERMS, MESSAGES, TERMS, greeting, firstName, modeFromSlug, MODE_SLUG } = content;

function allStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => allStrings(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => allStrings(v, out));
  return out;
}

describe("content module", () => {
  it("never uses banned terminology", () => {
    const { BANNED_TERMS: _b, ...rest } = content;
    const text = allStrings(rest).join("\n").toLowerCase();
    for (const term of BANNED_TERMS) expect(text, term).not.toMatch(new RegExp(`\\b${term}\\b`));
  });

  it("keeps motivational messages under 12 words, unique, without exclamation marks", () => {
    const values = Object.values(MESSAGES);
    for (const m of values) {
      expect(m.split(/\s+/).length, m).toBeLessThan(12);
      expect(m).not.toContain("!");
    }
    expect(new Set(values).size).toBe(values.length);
  });

  it("matches the approved messages for key screens", () => {
    expect(MESSAGES.overview).toBe("Small progress is still progress.");
    expect(MESSAGES.examOverview).toBe("Trust what you've learned.");
    expect(MESSAGES.mockBoard).toBe("Prepare with purpose. Perform with confidence.");
    expect(MESSAGES.examinationStart).toBe("Stay focused. One question at a time.");
    expect(MESSAGES.leaderboard).toBe("Compete with who you were yesterday.");
  });

  it("uses approved terms", () => {
    expect(TERMS.timesUp).toBe("Time's Up");
    expect(TERMS.needsImprovement).toBe("Needs Improvement");
    expect(TERMS.mockBoardExam).toBe("Mock Board Exam");
    expect(TERMS.startExam).toBe("Start Exam");
  });

  it("greets by Philippine hour, first visit and long absence without guilt", () => {
    expect(greeting("Andrea", { hour: 6 })).toBe("Good morning, Andrea");
    expect(greeting("Andrea", { hour: 13 })).toBe("Good afternoon, Andrea");
    expect(greeting("Andrea", { hour: 20 })).toBe("Good evening, Andrea");
    expect(greeting("Andrea", { hour: 3 })).toBe("Good evening, Andrea");
    expect(greeting("Andrea", { hour: 9, firstVisit: true })).toBe("Welcome, Andrea");
    expect(greeting("Andrea", { hour: 9, daysAway: 8 })).toBe("Welcome back, Andrea");
    expect(firstName("Andrea Santos")).toBe("Andrea");
  });

  it("round-trips mode slugs", () => {
    for (const [mode, slug] of Object.entries(MODE_SLUG)) expect(modeFromSlug(slug)).toBe(mode);
    expect(modeFromSlug("boss")).toBeNull();
  });
});

describe("UI source", () => {
  it("contains no banned terms in user-facing source files", () => {
    const root = path.resolve(__dirname, "../..");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = path.join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx$/.test(f)) files.push(p);
      }
    };
    walk(root);
    const offenders = files.filter((f) => /\b(player|battle|quests?)\b/i.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
