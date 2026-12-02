/**
 * Level curve, mirroring apps/api/src/gamification/levels.rs exactly:
 * - XP needed for level n → n+1 is `round(base_xp * (1 + growth_pct/100)^(n-1))`, at least 1.
 * - Level 1 starts at 0 XP; reaching level n needs the sum of the steps for levels 1..n-1.
 * Rust's `f64::round` rounds half away from zero; for the non-negative values here that
 * equals `Math.round`.
 */
export function xpForLevel(baseXp: number, growthPct: number, level: number): number {
  const n = Math.max(1, Math.trunc(level)) - 1;
  const v = baseXp * Math.pow(1 + growthPct / 100, n);
  return Math.max(1, Math.round(v));
}

export interface LevelRow {
  level: number;
  /** Total XP at which this level is reached. */
  threshold: number;
  /** XP needed from this level to the next. */
  toNext: number;
}

/** The first `count` levels with their cumulative thresholds (the C14 Levels preview). */
export function levelPreview(baseXp: number, growthPct: number, count = 10): LevelRow[] {
  const rows: LevelRow[] = [];
  let threshold = 0;
  for (let level = 1; level <= count; level++) {
    const toNext = xpForLevel(baseXp, growthPct, level);
    rows.push({ level, threshold, toNext });
    threshold += toNext;
  }
  return rows;
}
