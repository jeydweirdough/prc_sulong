import { describe, expect, it, vi } from "vitest";
import { ApiError, buildUrl, createApiClient, parseErrorBody } from "./api";

function json(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    return handler(url, init ?? {});
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

const header = (init: RequestInit, name: string) => (init.headers as Record<string, string> | undefined)?.[name];

describe("api client: CSRF", () => {
  it("fetches the CSRF token once and sends it on every mutation, not on GETs", async () => {
    const { fn, calls } = mockFetch((url) => (url.endsWith("/auth/csrf") ? json(200, { csrf_token: "tok-1" }) : json(200, { ok: true })));
    const api = createApiClient({ fetch: fn });
    await api.get("/me/overview");
    await api.post("/auth/sign-in", { email: "a@b.c", password: "x" });
    await api.put("/attempts/1/items/2", { selected_key: "A", op_id: "op" });
    await api.del("/thing");

    const csrfCalls = calls.filter((c) => c.url.endsWith("/auth/csrf"));
    expect(csrfCalls).toHaveLength(1);
    const get = calls.find((c) => c.url.endsWith("/me/overview"))!;
    expect(header(get.init, "X-CSRF-Token")).toBeUndefined();
    for (const c of calls.filter((c) => c.init.method && c.init.method !== "GET")) {
      expect(header(c.init, "X-CSRF-Token")).toBe("tok-1");
    }
  });

  it("always uses relative /api/v1 and credentials: include", async () => {
    const { fn, calls } = mockFetch(() => json(200, {}));
    const api = createApiClient({ fetch: fn });
    await api.get("/exams", { query: { mode: "challenge", cursor: null } });
    expect(calls[0].url).toBe("/api/v1/exams?mode=challenge");
    expect(calls[0].init.credentials).toBe("include");
  });

  it("refreshes the token once and replays after a CSRF 403", async () => {
    let token = 0;
    let attempts = 0;
    const { fn } = mockFetch((url, init) => {
      if (url.endsWith("/auth/csrf")) return json(200, { csrf_token: `tok-${++token}` });
      attempts++;
      if (header(init, "X-CSRF-Token") === "tok-1")
        return json(403, { error: { code: "forbidden", message: "CSRF token mismatch" } });
      return json(200, { ok: true });
    });
    const api = createApiClient({ fetch: fn });
    await expect(api.post("/me/notifications/1/read")).resolves.toEqual({ ok: true });
    expect(attempts).toBe(2);
    expect(token).toBe(2);
  });

  it("sends Idempotency-Key when given", async () => {
    const { fn, calls } = mockFetch((url) => (url.endsWith("/auth/csrf") ? json(200, { csrf_token: "t" }) : json(200, {})));
    const api = createApiClient({ fetch: fn });
    await api.post("/practice/sync", { op_id: "abc" }, { idempotencyKey: "abc" });
    expect(header(calls[1].init, "Idempotency-Key")).toBe("abc");
  });
});

describe("api client: errors", () => {
  it("parses the error envelope into a typed ApiError", async () => {
    const { fn } = mockFetch(() =>
      json(422, { error: { code: "validation_failed", message: "Check the fields.", fields: { email: "Enter your email." } } }),
    );
    const api = createApiClient({ fetch: fn });
    const err = (await api.get("/x").catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(422);
    expect(err.code).toBe("validation_failed");
    expect(err.message).toBe("Check the fields.");
    expect(err.fields).toEqual({ email: "Enter your email." });
  });

  it("keeps exam_unavailable reasons and maps 401 to unauthenticated", () => {
    const e = parseErrorBody(409, { error: { code: "exam_unavailable", message: "No attempts left. Next on Dec 1" } });
    expect(e.code).toBe("exam_unavailable");
    expect(e.message).toContain("Dec 1");
    expect(parseErrorBody(401, null).isUnauthenticated).toBe(true);
  });

  it("falls back by status for non-JSON or unknown bodies", () => {
    expect(parseErrorBody(500, "<html>").code).toBe("internal");
    expect(parseErrorBody(429, {}).code).toBe("rate_limited");
    expect(parseErrorBody(409, { error: { code: "weird", message: "?" } }).code).toBe("unknown");
  });

  it("turns a failed fetch into a network ApiError and reports offline", async () => {
    const onNetwork = vi.fn();
    const api = createApiClient({
      fetch: (async () => {
        throw new TypeError("Failed to fetch");
      }) as typeof fetch,
      onNetwork,
    });
    const err = (await api.get("/me/overview").catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.isNetwork).toBe(true);
    expect(onNetwork).toHaveBeenCalledWith(false);
  });

  it("returns undefined for 204", async () => {
    const { fn } = mockFetch((url) => (url.endsWith("/auth/csrf") ? json(200, { csrf_token: "t" }) : new Response(null, { status: 204 })));
    const api = createApiClient({ fetch: fn });
    await expect(api.post("/auth/sign-out")).resolves.toBeUndefined();
  });
});

describe("buildUrl", () => {
  it("skips empty query values", () => {
    expect(buildUrl("/api/v1", "me/attempts", { cursor: "", limit: 25, x: undefined })).toBe("/api/v1/me/attempts?limit=25");
  });
});
