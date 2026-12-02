import { describe, expect, it } from "vitest";
import { buildTemplateCsv, csvField, IMPORT_COLUMNS, parseCsv, REQUIRED_COLUMNS, TEMPLATE_EXAMPLE } from "./csv-template";

describe("CSV import template", () => {
  it("uses the API column order in the header", () => {
    const header = buildTemplateCsv().split("\r\n")[0];
    expect(header).toBe(
      "subject_code,topic_code,difficulty,stem,choice_a,choice_b,choice_c,choice_d,choice_e,choice_f,correct_key,explanation,hint,source,tags",
    );
    for (const c of REQUIRED_COLUMNS) expect(IMPORT_COLUMNS).toContain(c);
  });

  it("quotes commas, quotes and newlines and doubles inner quotes", () => {
    expect(csvField("plain")).toBe("plain");
    expect(csvField("a,b")).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("line1\nline2")).toBe('"line1\nline2"');
  });

  it("round-trips the example row through a CSV parser", () => {
    const rows = parseCsv(buildTemplateCsv());
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual([...IMPORT_COLUMNS]);
    expect(rows[1]).toEqual(IMPORT_COLUMNS.map((c) => TEMPLATE_EXAMPLE[c]));
  });

  it("round-trips awkward values", () => {
    const tricky = { ...TEMPLATE_EXAMPLE, stem: 'A "quoted", multi\r\nline stem', hint: "" };
    const rows = parseCsv(buildTemplateCsv([tricky]));
    expect(rows[1][IMPORT_COLUMNS.indexOf("stem")]).toBe(tricky.stem);
    expect(rows[1][IMPORT_COLUMNS.indexOf("hint")]).toBe("");
    expect(rows[1]).toHaveLength(IMPORT_COLUMNS.length);
  });
});
