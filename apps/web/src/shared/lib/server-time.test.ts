import { describe, expect, it } from "vitest";
import { createServerClock, crossedThreshold } from "./server-time";

describe("createServerClock", () => {
  const serverNow = "2026-11-29T12:00:00Z";
  const deadline = "2026-11-29T13:00:00Z"; // one hour after server_now

  it("computes remaining time from deadline_at - server_now, not the client clock", () => {
    // receivedAt = 1000 on the monotonic clock; the wall clock is irrelevant.
    const clock = createServerClock(serverNow, deadline, 1000, () => 1000);
    expect(clock.remainingMs()).toBe(3_600_000);
  });

  it("subtracts local monotonic elapsed time since the response", () => {
    const clock = createServerClock(serverNow, deadline, 1000);
    expect(clock.remainingMs(1000 + 90_000)).toBe(3_600_000 - 90_000);
    expect(clock.serverNowMs(1000 + 5_000)).toBe(Date.parse(serverNow) + 5_000);
  });

  it("ignores a skewed device clock", () => {
    // Device clock is two hours fast: server-offset math must not care.
    const realNow = Date.now;
    Date.now = () => Date.parse("2026-11-29T14:00:00Z");
    try {
      const clock = createServerClock(serverNow, deadline, 0, () => 0);
      expect(clock.remainingMs()).toBe(3_600_000);
      expect(clock.expired()).toBe(false);
    } finally {
      Date.now = realNow;
    }
  });

  it("never goes below zero and reports expiry", () => {
    const clock = createServerClock(serverNow, deadline, 0);
    expect(clock.remainingMs(3_600_000 + 10_000)).toBe(0);
    expect(clock.expired(3_600_000)).toBe(true);
  });

  it("returns null for untimed attempts", () => {
    const clock = createServerClock(serverNow, null, 0);
    expect(clock.remainingMs(10_000)).toBeNull();
    expect(clock.expired(10_000)).toBe(false);
  });

  it("treats an elapsed value earlier than receipt as zero", () => {
    const clock = createServerClock(serverNow, deadline, 5000);
    expect(clock.remainingMs(1000)).toBe(3_600_000);
  });

  it("rejects an invalid server_now", () => {
    expect(() => createServerClock("not-a-date", deadline)).toThrow();
  });
});

describe("crossedThreshold", () => {
  it("announces only when a threshold is crossed", () => {
    expect(crossedThreshold(10 * 60_000 + 500, 10 * 60_000 - 500)).toBe(10 * 60_000);
    expect(crossedThreshold(9 * 60_000, 8 * 60_000)).toBeNull();
    expect(crossedThreshold(null, 1000)).toBeNull();
  });
});
