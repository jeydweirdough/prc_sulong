/**
 * C08 Question Import: the CSV columns the API accepts
 * (apps/api/src/questions/import.rs) and a downloadable template.
 */
export const IMPORT_COLUMNS = [
  "subject_code",
  "topic_code",
  "difficulty",
  "stem",
  "choice_a",
  "choice_b",
  "choice_c",
  "choice_d",
  "choice_e",
  "choice_f",
  "correct_key",
  "explanation",
  "hint",
  "source",
  "tags",
] as const;

export type ImportColumn = (typeof IMPORT_COLUMNS)[number];

export const REQUIRED_COLUMNS: readonly ImportColumn[] = [
  "subject_code",
  "topic_code",
  "difficulty",
  "stem",
  "choice_a",
  "choice_b",
  "correct_key",
];

export const COLUMN_NOTES: Record<ImportColumn, string> = {
  subject_code: "Upper-case subject code, for example GENED.",
  topic_code: "Lower-case topic code within the subject, for example gened-english.",
  difficulty: "easy, medium or hard.",
  stem: "The question, 1 to 4000 characters.",
  choice_a: "Choice A.",
  choice_b: "Choice B.",
  choice_c: "Choice C. Leave empty for a two-choice item.",
  choice_d: "Choice D.",
  choice_e: "Choice E.",
  choice_f: "Choice F. Fill choices in order without gaps.",
  correct_key: "A to F, matching a filled choice.",
  explanation: "Why the answer is correct, up to 4000 characters.",
  hint: "A short hint, up to 1000 characters.",
  source: "Source or reference. Needed before a question can be published.",
  tags: "Optional labels separated by semicolons, for example reading;grammar. Up to 20, each up to 40 characters.",
};

export const IMPORT_LIMITS = { maxRows: 2000, maxBytes: 5 * 1024 * 1024 } as const;

export const TEMPLATE_EXAMPLE: Record<ImportColumn, string> = {
  subject_code: "GENED",
  topic_code: "gened-english",
  difficulty: "medium",
  stem: 'Which sentence uses the word "affect" correctly?',
  choice_a: "The weather will affect our plans.",
  choice_b: "The affect of the storm was severe.",
  choice_c: "She affected a change, in the policy.",
  choice_d: "None of the above",
  choice_e: "",
  choice_f: "",
  correct_key: "A",
  explanation: '"Affect" is usually a verb meaning to influence.',
  hint: "Think verb, not noun.",
  source: "Your reference, e.g. a textbook and page",
  tags: "usage;vocabulary",
};

/** RFC 4180 field quoting: quote when the value has a comma, quote, CR or LF; double inner quotes. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsvRow(values: readonly string[]): string {
  return values.map(csvField).join(",");
}

/** Header row plus one example row, CRLF line endings, trailing newline. */
export function buildTemplateCsv(rows: Record<ImportColumn, string>[] = [TEMPLATE_EXAMPLE]): string {
  const lines = [toCsvRow(IMPORT_COLUMNS), ...rows.map((r) => toCsvRow(IMPORT_COLUMNS.map((c) => r[c] ?? "")))];
  return `${lines.join("\r\n")}\r\n`;
}

/** Minimal RFC 4180 parser (used by tests to prove the template round-trips). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function downloadTemplate(filename = "sulong-question-import-template.csv") {
  const blob = new Blob([buildTemplateCsv()], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
