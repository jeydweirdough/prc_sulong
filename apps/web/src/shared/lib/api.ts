/**
 * The one typed fetch client for the Sulong API.
 *
 * - Always relative `/api/v1` (Next rewrites /api/* to the Rust API, so the browser stays same-origin).
 * - `credentials: "include"` so the HttpOnly `sulong_session` cookie travels.
 * - Fetches the CSRF token once from `/auth/csrf` and sends `X-CSRF-Token` on every mutation.
 * - Parses the error envelope `{ error: { code, message, fields? } }` into a typed `ApiError`.
 */
import type { ErrorCode, ErrorEnvelope } from "@sulong/contracts";

export const API_BASE = "/api/v1";

export type ClientErrorCode = ErrorCode | "network" | "unknown";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ClientErrorCode;
  readonly fields: Record<string, string>;

  constructor(status: number, code: ClientErrorCode, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }

  get isNetwork() {
    return this.code === "network";
  }
  get isUnauthenticated() {
    return this.status === 401 || this.code === "unauthenticated";
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

const KNOWN_CODES: readonly string[] = [
  "validation_failed",
  "unauthenticated",
  "forbidden",
  "not_found",
  "conflict",
  "rate_limited",
  "exam_unavailable",
  "attempt_closed",
  "internal",
];

const STATUS_FALLBACK: Record<number, ErrorCode> = {
  401: "unauthenticated",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  422: "validation_failed",
  429: "rate_limited",
  500: "internal",
};

/** Turns any non-2xx response body into an ApiError. Tolerates non-JSON bodies. */
export function parseErrorBody(status: number, body: unknown): ApiError {
  const env = body as Partial<ErrorEnvelope> | null;
  const err = env && typeof env === "object" ? env.error : undefined;
  if (err && typeof err === "object" && typeof err.code === "string") {
    const code = (KNOWN_CODES.includes(err.code) ? err.code : "unknown") as ClientErrorCode;
    const fields =
      err.fields && typeof err.fields === "object" ? (err.fields as Record<string, string>) : {};
    return new ApiError(status, code, typeof err.message === "string" ? err.message : "Request failed", fields);
  }
  const code: ClientErrorCode = STATUS_FALLBACK[status] ?? (status >= 500 ? "internal" : "unknown");
  return new ApiError(status, code, `Request failed with status ${status}`);
}

export type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** Sent as `Idempotency-Key` for mutations the offline queue may retry. */
  idempotencyKey?: string;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
const MUTATIONS: ReadonlySet<Method> = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface ApiClientConfig {
  fetch?: typeof fetch;
  base?: string;
  /** Called whenever a request fails at the network level or succeeds (for the connectivity strip). */
  onNetwork?: (ok: boolean, serverDate?: string | null) => void;
}

export function buildUrl(base: string, path: string, query?: Record<string, QueryValue>): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  let url = `${base}${clean}`;
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === "") continue;
      qs.set(k, String(v));
    }
    const s = qs.toString();
    if (s) url += `${url.includes("?") ? "&" : "?"}${s}`;
  }
  return url;
}

export function createApiClient(config: ApiClientConfig = {}) {
  const base = config.base ?? API_BASE;
  const doFetch: typeof fetch = (...args) => (config.fetch ?? globalThis.fetch)(...args);
  let csrfPromise: Promise<string> | null = null;

  async function rawFetch(url: string, init: RequestInit): Promise<Response> {
    try {
      const res = await doFetch(url, init);
      config.onNetwork?.(true, res.headers.get("date"));
      return res;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") throw e;
      config.onNetwork?.(false);
      throw new ApiError(0, "network", "Network request failed");
    }
  }

  async function readBody(res: Response): Promise<unknown> {
    if (res.status === 204 || res.status === 205) return undefined;
    const text = await res.text();
    if (!text) return undefined;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  function csrfToken(): Promise<string> {
    if (!csrfPromise) {
      csrfPromise = (async () => {
        const res = await rawFetch(buildUrl(base, "/auth/csrf"), {
          method: "GET",
          credentials: "include",
          headers: { Accept: "application/json" },
        });
        const body = await readBody(res);
        if (!res.ok) throw parseErrorBody(res.status, body);
        const token = (body as { csrf_token?: unknown } | undefined)?.csrf_token;
        if (typeof token !== "string" || !token) throw new ApiError(res.status, "unknown", "Missing CSRF token");
        return token;
      })().catch((e) => {
        csrfPromise = null; // allow a later retry
        throw e;
      });
    }
    return csrfPromise;
  }

  async function request<T>(method: Method, path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json", ...opts.headers };
    const isMutation = MUTATIONS.has(method);
    if (isMutation) headers["X-CSRF-Token"] = await csrfToken();
    if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
    let body: BodyInit | undefined;
    if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.body);
    }
    const res = await rawFetch(buildUrl(base, path, opts.query), {
      method,
      credentials: "include",
      headers,
      body,
      signal: opts.signal,
    });
    const data = await readBody(res);
    if (res.ok) return data as T;
    const err = parseErrorBody(res.status, data);
    // A rotated or expired CSRF cookie: refresh the token once and replay.
    if (isMutation && !retried && err.status === 403 && err.code === "forbidden" && /csrf|token/i.test(err.message)) {
      csrfPromise = null;
      return request<T>(method, path, opts, true);
    }
    throw err;
  }

  return {
    get: <T>(path: string, opts?: Omit<RequestOptions, "body">) => request<T>("GET", path, opts),
    post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("POST", path, { ...opts, body }),
    put: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PUT", path, { ...opts, body }),
    patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PATCH", path, { ...opts, body }),
    del: <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, opts),
    csrfToken,
    /** Forget the cached CSRF token (after sign-out, the server may issue a new one). */
    resetCsrf() {
      csrfPromise = null;
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

/**
 * Dev-only sample data. Enabled only when NEXT_PUBLIC_API_MOCK=1 and never in a
 * production build: `process.env.NODE_ENV` is inlined at build time, so the mock
 * module is dead code there and is not bundled.
 */
const MOCK_ENABLED = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_API_MOCK === "1";

let mockFetchPromise: Promise<typeof fetch> | null = null;
const mockAwareFetch: typeof fetch = async (input, init) => {
  if (MOCK_ENABLED) {
    if (!mockFetchPromise) mockFetchPromise = import("./mock/server").then((m) => m.mockFetch);
    const f = await mockFetchPromise;
    return f(input, init);
  }
  return globalThis.fetch(input, init);
};

type NetworkListener = (ok: boolean, serverDate?: string | null) => void;
const networkListeners = new Set<NetworkListener>();
export function onApiNetwork(fn: NetworkListener) {
  networkListeners.add(fn);
  return () => {
    networkListeners.delete(fn);
  };
}

export const api = createApiClient({
  fetch: mockAwareFetch,
  onNetwork: (ok, date) => networkListeners.forEach((fn) => fn(ok, date)),
});

export const isMockMode = MOCK_ENABLED;

/** UUID v4 for op_ids and idempotency keys. */
export function newOpId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
