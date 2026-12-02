import { describe, expect, it } from "vitest";
import { levelPreview, xpForLevel } from "./levels";

describe("level curve (matches the API formula round(base*(1+g/100)^(n-1)))", () => {
  it("computes the per-level step for base 100, growth 15%", () => {
    // 100, 115, 132.25, 152.0875, 174.900625, 201.13571875, 231.30607656, 266.00198805, 305.90228625, 351.78762919
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => xpForLevel(100, 15, n))).toEqual([
      100, 115, 132, 152, 175, 201, 231, 266, 306, 352,
    ]);
  });

  it("builds cumulative thresholds for the first 10 levels", () => {
    const rows = levelPreview(100, 15);
    expect(rows).toHaveLength(10);
    expect(rows.map((r) => r.threshold)).toEqual([0, 100, 215, 347, 499, 674, 875, 1106, 1372, 1678]);
    expect(rows[9]).toEqual({ level: 10, threshold: 1678, toNext: 352 });
  });

  it("is flat when growth is 0", () => {
    expect(levelPreview(250, 0, 4).map((r) => [r.threshold, r.toNext])).toEqual([
      [0, 250],
      [250, 250],
      [500, 250],
      [750, 250],
    ]);
  });

  it("rounds half up like Rust f64::round and never drops below 1", () => {
    expect(xpForLevel(1, 50, 2)).toBe(2); // 1.5 -> 2
    expect(xpForLevel(1, 0, 1)).toBe(1);
    expect(xpForLevel(0, 0, 1)).toBe(1); // max(1)
    expect(xpForLevel(100, 15, 0)).toBe(100); // level clamps to 1
  });
});
