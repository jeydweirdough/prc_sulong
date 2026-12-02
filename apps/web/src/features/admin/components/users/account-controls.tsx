"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, KeyRound, LogOut, Mail, type LucideIcon } from "lucide-react";
import { z } from "zod";
import type { AdminUser, AdminUserDetail } from "@sulong/contracts";
import { useAdminMutation } from "@/features/admin/api/admin";
import { ConfirmDialog, MutationFeedback, fieldErrors } from "@/features/admin/components/common";
import { zodFieldErrors, type FieldErrors } from "@/features/auth/components/form-helpers";
import { PASSWORD_MIN, newPasswordField, passwordsMatch } from "@/features/auth/components/password-schema";
import { ACCOUNT, ADMIN_ACCOUNT_CONTROLS as COPY } from "@/shared/content";
import { qk } from "@/shared/lib/query";
import { Button } from "@/shared/ui/button";
import { MoreActions } from "@/shared/ui/disclosure";
import { Field } from "@/shared/ui/field";
import { PasswordInput } from "@/shared/ui/password-input";
import { Section, SectionHeader } from "@/shared/ui/section";

/** Body for POST /admin/users/{id}/password. Local until @sulong/contracts is regenerated. */
interface AdminSetPasswordBody {
  new_password: string;
}

type Control = "password" | "reset" | "verify" | "signout";

const match = passwordsMatch("new_password", "confirm");
const setPasswordSchema = z
  .object({ new_password: newPasswordField, confirm: z.string() })
  .refine(match.check, match.params);

const EMPTY = { new_password: "", confirm: "" };

/**
 * C03 Account controls: set a password, send a reset email, mark the email verified, and end
 * every session. Each action is confirmed first; the detail query refreshes afterwards.
 */
export function AccountControlsSection({ user }: { user: AdminUser }) {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState<Control | null>(null);
  const [last, setLast] = React.useState<Control | null>(null);
  const [pw, setPw] = React.useState(EMPTY);
  const [pwErrors, setPwErrors] = React.useState<FieldErrors>({});

  const base = `/admin/users/${user.id}`;
  const refresh = [qk.admin.user(user.id), ["admin", "audit-logs"]];
  const closeDialog = () => setOpen(null);
  const noBody = { body: () => undefined, onSuccess: closeDialog };

  const mutations = {
    password: useAdminMutation<AdminSetPasswordBody, void>("post", `${base}/password`, refresh, {
      onSuccess: () => {
        setPw(EMPTY);
        closeDialog();
      },
    }),
    reset: useAdminMutation<void, void>("post", `${base}/send-password-reset`, refresh, noBody),
    verify: useAdminMutation<void, AdminUserDetail>("post", `${base}/verify-email`, [...refresh, ["admin", "users", "list"]], {
      body: () => undefined,
      onSuccess: (detail) => {
        qc.setQueryData(qk.admin.user(user.id), detail);
        closeDialog();
      },
    }),
    signout: useAdminMutation<void, void>("post", `${base}/sign-out`, refresh, noBody),
  };
  const anyPending = Object.values(mutations).some((m) => m.isPending);

  const start = (c: Control) => {
    mutations[c].reset();
    if (c === "password") {
      setPw(EMPTY);
      setPwErrors({});
    }
    setLast(c);
    setOpen(c);
  };

  const confirmSetPassword = () => {
    const parsed = setPasswordSchema.safeParse(pw);
    if (!parsed.success) return setPwErrors(zodFieldErrors(parsed.error));
    setPwErrors({});
    mutations.password.mutate({ new_password: parsed.data.new_password });
  };

  const controls: { id: Control; label: string; icon: LucideIcon; show: boolean }[] = [
    { id: "password", label: COPY.setPassword, icon: KeyRound, show: true },
    { id: "reset", label: COPY.sendReset, icon: Mail, show: true },
    { id: "verify", label: COPY.verifyEmail, icon: BadgeCheck, show: !user.email_verified },
    { id: "signout", label: COPY.signOut, icon: LogOut, show: true },
  ];

  const dialog: Record<Control, { title: string; description: React.ReactNode; confirm: string; destructive?: boolean; onConfirm: () => void }> = {
    password: { title: COPY.setPassword, description: COPY.setPasswordNote, confirm: COPY.setPasswordConfirm, onConfirm: confirmSetPassword },
    reset: { title: COPY.sendReset, description: COPY.sendResetNote(user.email), confirm: COPY.sendResetConfirm, onConfirm: () => mutations.reset.mutate() },
    verify: { title: COPY.verifyEmail, description: COPY.verifyEmailNote(user.email), confirm: COPY.verifyEmailConfirm, onConfirm: () => mutations.verify.mutate() },
    signout: { title: COPY.signOut, description: COPY.signOutNote, confirm: COPY.signOutConfirm, destructive: true, onConfirm: () => mutations.signout.mutate() },
  };
  const success: Record<Control, string> = {
    password: COPY.setPasswordDone,
    reset: COPY.sendResetDone,
    verify: COPY.verifyEmailDone,
    signout: COPY.signOutDone,
  };

  const active = last ? mutations[last] : null;
  // 422 field errors from the API land on the password fields; anything else shows in the dialog.
  const apiPwErrors = last === "password" ? fieldErrors(mutations.password.error) : {};
  const dialogError = active?.isError && !Object.keys(apiPwErrors).length ? active.error : undefined;

  return (
    <Section aria-labelledby="ud-controls">
      <SectionHeader id="ud-controls" title={COPY.title} />
      {/* One everyday action stays visible; the rarer and destructive ones sit in the ⋮ menu. */}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled={anyPending} onClick={() => start("password")}>
          <KeyRound aria-hidden />
          {COPY.setPassword}
        </Button>
        <MoreActions
          label={`More account actions for ${user.display_name}`}
          actions={controls
            .filter((c) => c.show && c.id !== "password")
            .map((c) => ({
              label: c.label,
              icon: c.icon,
              disabled: anyPending,
              tone: c.id === "signout" ? ("danger" as const) : ("default" as const),
              separated: c.id === "signout",
              onSelect: () => start(c.id),
            }))}
        />
      </div>
      <MutationFeedback
        className="mt-3"
        status={open || !active ? "idle" : active.status}
        error={active?.error}
        success={last ? success[last] : null}
      />
      {last ? (
        <ConfirmDialog
          open={open !== null}
          onOpenChange={(o) => {
            if (o) return;
            // Cancelled: drop any error so it doesn't linger under the buttons.
            if (!mutations[last].isPending) mutations[last].reset();
            closeDialog();
          }}
          title={`${dialog[last].title}: ${user.display_name}`}
          description={dialog[last].description}
          confirmLabel={dialog[last].confirm}
          destructive={dialog[last].destructive}
          pending={active?.isPending}
          error={dialogError}
          onConfirm={dialog[last].onConfirm}
        >
          {last === "password" ? (
            <div className="flex flex-col gap-4">
              <Field
                id="ud-new-password"
                label={ACCOUNT.newPassword}
                hint={ACCOUNT.passwordHint(PASSWORD_MIN)}
                error={pwErrors.new_password ?? apiPwErrors.new_password}
              >
                {(p) => (
                  <PasswordInput
                    {...p}
                    autoComplete="new-password"
                    value={pw.new_password}
                    onChange={(e) => setPw((v) => ({ ...v, new_password: e.target.value }))}
                  />
                )}
              </Field>
              <Field id="ud-confirm-password" label={ACCOUNT.confirmPassword} error={pwErrors.confirm}>
                {(p) => (
                  <PasswordInput
                    {...p}
                    autoComplete="new-password"
                    value={pw.confirm}
                    onChange={(e) => setPw((v) => ({ ...v, confirm: e.target.value }))}
                  />
                )}
              </Field>
            </div>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </Section>
  );
}
