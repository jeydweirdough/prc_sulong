/** Formats from content-guidelines §5. Times and dates are shown in Philippine time. */
export const PH_TZ = "Asia/Manila";

const nf = new Intl.NumberFormat("en-PH");

export function pct(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "–";
  return `${Math.round(value)}%`;
}

export function signedPct(value: number): string {
  const v = Math.round(value);
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}%`;
}

export function xp(value: number): string {
  return `${nf.format(Math.round(value))} XP`;
}

export function num(value: number): string {
  return nf.format(value);
}

export function ofCount(n: number, m: number, noun?: string): string {
  return `${nf.format(n)} of ${nf.format(m)}${noun ? ` ${noun}` : ""}`;
}

function parts(date: Date) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: PH_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => Number(f.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), min: get("minute") };
}

/** Philippine calendar day of an instant, as YYYY-MM-DD. */
export function phDateKey(input: string | Date = new Date()): string {
  const { y, m, d } = parts(typeof input === "string" ? new Date(input) : input);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Minutes since Philippine midnight. */
export function phMinutes(input: string | Date = new Date()): number {
  const { h, min } = parts(typeof input === "string" ? new Date(input) : input);
  return h * 60 + min;
}

/** Shift a YYYY-MM-DD key by days (and optionally months, clamping the day). */
export function shiftDateKey(key: string, days: number, months = 0): string {
  const [y, m, d] = key.split("-").map(Number);
  let date: Date;
  if (months) {
    const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
    date = new Date(Date.UTC(y, m - 1 + months, Math.min(d, last)));
  } else {
    date = new Date(Date.UTC(y, m - 1, d + days));
  }
  return date.toISOString().slice(0, 10);
}

/** "Fri", "February", "24th" style pieces of a YYYY-MM-DD key. */
export function dateKeyParts(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(date);
  const suffix = d % 10 === 1 && d !== 11 ? "st" : d % 10 === 2 && d !== 12 ? "nd" : d % 10 === 3 && d !== 13 ? "rd" : "th";
  return {
    year: y,
    day: d,
    ordinal: `${d}${suffix}`,
    weekdayShort: fmt({ weekday: "short" }),
    weekdayLong: fmt({ weekday: "long" }),
    month: fmt({ month: "long" }),
  };
}

/** Hour of day (0–23) in Philippine time. */
export function phHour(date = new Date()): number {
  return parts(date).h;
}

/** "Thu" within the last 6 days, otherwise "Nov 27". */
export function shortDate(input: string | Date, now = new Date()): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const a = parts(date);
  const b = parts(now);
  const dayA = Date.UTC(a.y, a.m - 1, a.d);
  const dayB = Date.UTC(b.y, b.m - 1, b.d);
  const diffDays = Math.round((dayB - dayA) / 86_400_000);
  if (diffDays >= 0 && diffDays < 7) {
    return new Intl.DateTimeFormat("en-US", { timeZone: PH_TZ, weekday: "short" }).format(date);
  }
  return new Intl.DateTimeFormat("en-US", { timeZone: PH_TZ, month: "short", day: "numeric" }).format(date);
}

export function longDate(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: PH_TZ,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

/** Calendar dates (YYYY-MM-DD) are not instants; format them without a time zone shift. */
export function calendarDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(
    new Date(Date.UTC(y, (m || 1) - 1, d || 1)),
  );
}

export function weekdayInitial(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "narrow" }).format(
    new Date(Date.UTC(y, (m || 1) - 1, d || 1)),
  );
}

export function weekdayLong(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(
    new Date(Date.UTC(y, (m || 1) - 1, d || 1)),
  );
}

/** 12-hour clock in Philippine time: "8:42 PM". */
export function clockTime(input: string | Date | number): string {
  const date = input instanceof Date ? input : new Date(input);
  return new Intl.DateTimeFormat("en-US", { timeZone: PH_TZ, hour: "numeric", minute: "2-digit" }).format(date);
}

/** Countdown: "1:12:40" or "12:40" under an hour. Never negative. */
export function countdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h > 0 ? 2 : 1, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Summary duration: "1h 12m", "45m", "3.5 hours" style is left to the API's labels. */
export function durationShort(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  if (m) return `${m}m`;
  return `${total}s`;
}

/** Exam duration for overviews: "60 minutes", "2 hours", "3 h 30 min". */
export function durationLong(seconds: number | null): string {
  if (seconds == null) return "Untimed";
  const mins = Math.round(seconds / 60);
  if (mins < 120 && mins % 60 !== 0) return `${mins} minutes`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!m) return `${h} ${h === 1 ? "hour" : "hours"}`;
  return `${h} h ${m} min`;
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
