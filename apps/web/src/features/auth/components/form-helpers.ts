import type { ZodError } from "zod";
import { ERRORS } from "@/shared/content";
import { isApiError } from "@/shared/lib/api";

export type FieldErrors = Record<string, string>;

/** Only same-origin relative paths are honored for ?next= (no protocol-relative or absolute URLs). */
export function safeNext(next: string | null | undefined, fallback = "/home"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

export function zodFieldErrors(error: ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Maps an API failure to a form-level message plus per-field messages from the error envelope. */
export function apiFormError(e: unknown, opts: { generic?: string } = {}): { form: string | null; fields: FieldErrors } {
  if (!isApiError(e)) return { form: ERRORS.generic, fields: {} };
  // Network failures and server errors (including an unreachable API behind the rewrite) are not credential problems.
  if (e.isNetwork || e.status >= 500) return { form: ERRORS.network, fields: {} };
  if (e.code === "rate_limited") return { form: ERRORS.rateLimited, fields: {} };
  if (e.code === "validation_failed" && Object.keys(e.fields).length) {
    return { form: null, fields: e.fields };
  }
  return { form: opts.generic ?? e.message ?? ERRORS.generic, fields: e.fields };
}
