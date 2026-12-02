import { z } from "zod";
import { ACCOUNT } from "@/shared/content";

/** Minimum length for any new password (matches the API's rule). */
export const PASSWORD_MIN = 10;

/** A new password field (sign-up, reset, change, admin set). */
export const newPasswordField = z.string().min(PASSWORD_MIN, ACCOUNT.passwordTooShort(PASSWORD_MIN));

/** Client-only "confirm password" check: the error lands on `confirmKey`. Runs even if other fields fail. */
export function passwordsMatch<K extends string, C extends string>(passwordKey: K, confirmKey: C) {
  return {
    check: (v: Record<K | C, string>) => v[passwordKey] === v[confirmKey],
    params: {
      message: ACCOUNT.passwordsDontMatch,
      path: [confirmKey] as PropertyKey[],
      when: (payload: { value: unknown }) => {
        const v = payload.value as Partial<Record<K | C, unknown>> | undefined;
        return typeof v?.[passwordKey] === "string" && typeof v?.[confirmKey] === "string";
      },
    },
  };
}
