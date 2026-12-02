"use client";

import * as React from "react";
import { ACCOUNT, INDEPENDENCE_STATEMENT, MESSAGES, PRODUCT_NAME, REASONS, SAVE_STATUS, TAGLINE, TERMS } from "@/shared/content";
import { useOnline } from "@/shared/lib/connectivity";
import { Button } from "@/shared/ui/button";
import { FormError } from "@/shared/ui/field";
import { PageHeader, Section, SectionHeader } from "@/shared/ui/section";
import { Skeleton } from "@/shared/ui/skeleton";
import { ErrorState, SuccessNote } from "@/shared/ui/states";
import { Switch } from "@/shared/ui/switch";
import { Content } from "@/shared/components/app-shell";
import { ChangePasswordForm } from "@/features/auth/components/change-password-form";
import { apiFormError, zodFieldErrors } from "@/features/auth/components/form-helpers";
import { OfflineNote } from "@/features/auth/components/offline-note";
import { toUpdate, useProfile, useSpecializations, useUpdateProfile } from "../api/profile";
import { TrackFields, trackSchema, type TrackValues } from "./track-fields";

type Theme = "system" | "light" | "dark";

/** Applies or clears the theme override on <html>. Outside the component: it touches the DOM, not React state. */
function applyThemeToDocument(t: Theme) {
  const root = document.documentElement;
  if (t === "system") {
    localStorage.removeItem("sulong-theme");
    root.removeAttribute("data-theme");
  } else {
    localStorage.setItem("sulong-theme", t);
    root.setAttribute("data-theme", t);
  }
}

function ThemeSetting() {
  const [theme, setTheme] = React.useState<Theme>("system");
  React.useEffect(() => {
    const t = localStorage.getItem("sulong-theme");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from storage after mount
    if (t === "light" || t === "dark") setTheme(t);
  }, []);
  const apply = (t: Theme) => {
    setTheme(t);
    applyThemeToDocument(t);
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="label mb-1.5">Theme</legend>
      <div className="flex flex-wrap">
        {(["system", "light", "dark"] as Theme[]).map((t) => (
          <Button
            key={t}
            variant={theme === t ? "primary" : "secondary"}
            aria-pressed={theme === t}
            onClick={() => apply(t)}
            className="flex-1 [&+&]:-ml-px md:flex-none"
          >
            {t === "system" ? "Match device" : t === "light" ? "Light" : "Dark"}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

/** B21 Settings: track change, leaderboard opt-in, password, theme and About (independence statement). */
export function SettingsScreen() {
  const online = useOnline();
  const profile = useProfile();
  const specs = useSpecializations();
  const update = useUpdateProfile();
  const [values, setValues] = React.useState<TrackValues | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const p = profile.data;

  React.useEffect(() => {
    if (p && !values)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- seed the form once from the server profile
      setValues({
        level: p.level,
        specialization_id: p.specialization?.id ?? "",
        target_exam_date: p.target_exam_date ?? "",
        daily_goal_size: p.daily_goal_size,
      });
  }, [p, values]);

  const saveTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!p || !values) return;
    setFormError(null);
    setSaved(false);
    const parsed = trackSchema.safeParse(values);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    update.mutate(
      toUpdate(p, {
        level: parsed.data.level,
        specialization_id: parsed.data.specialization_id || null,
        target_exam_date: parsed.data.target_exam_date || null,
        daily_goal_size: parsed.data.daily_goal_size,
      }),
      {
        onSuccess: () => setSaved(true),
        onError: (err) => {
          const r = apiFormError(err);
          setErrors(r.fields);
          setFormError(r.form);
        },
      },
    );
  };

  return (
    <Content wide={false}>
      <PageHeader title={TERMS.settings} />

      <Section aria-labelledby="track-h" busy={profile.isPending}>
        <SectionHeader id="track-h" title="Track" />
        {profile.isPending || (p && !values) ? (
          <Skeleton className="h-40" />
        ) : !p || !values ? (
          <ErrorState message="We couldn't load your settings." error={profile.error} onRetry={() => void profile.refetch()} />
        ) : (
          <form noValidate onSubmit={saveTrack} className="flex flex-col gap-5">
            <p className="text-sm text-ink-2">Changing your track changes which exams you see. Your history stays.</p>
            <FormError message={formError} />
            <TrackFields
              values={values}
              onChange={(patch) =>
                setValues((v) => (v ? { ...v, ...patch, ...(patch.level && patch.level !== v.level ? { specialization_id: "" } : {}) } : v))
              }
              errors={errors}
              specializations={specs.data}
              specsPending={specs.isPending}
              specsError={specs.error}
              onRetrySpecs={() => void specs.refetch()}
            />
            {!online ? <OfflineNote id="settings-offline">{REASONS.needsConnection}</OfflineNote> : null}
            <div className="flex items-center gap-3">
              <Button type="submit" variant="primary" loading={update.isPending} disabledReasonId={!online ? "settings-offline" : undefined}>
                Save Track
              </Button>
              <SuccessNote>{saved ? SAVE_STATUS.saved : null}</SuccessNote>
            </div>
          </form>
        )}
      </Section>

      <Section aria-labelledby="lb-h">
        <SectionHeader id="lb-h" title={TERMS.leaderboard} />
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <label htmlFor="lb-switch" className="font-semibold">
              Show me on the Leaderboard
            </label>
            <p id="lb-desc" className="text-sm text-ink-2">
              Off by default. Only learners who opt in are listed. {MESSAGES.leaderboard}
            </p>
          </div>
          <Switch
            id="lb-switch"
            aria-describedby="lb-desc"
            checked={p?.leaderboard_opt_in ?? false}
            disabled={!p || !online || update.isPending}
            onCheckedChange={(checked) => p && update.mutate(toUpdate(p, { leaderboard_opt_in: checked }))}
          />
          <span className="label w-8 text-ink">{p?.leaderboard_opt_in ? "On" : "Off"}</span>
        </div>
      </Section>

      <Section aria-labelledby="password-h">
        <SectionHeader id="password-h" title={ACCOUNT.changePasswordTitle} />
        <ChangePasswordForm idPrefix="settings-pw" />
      </Section>

      <Section aria-labelledby="look-h">
        <SectionHeader id="look-h" title="Display" />
        <ThemeSetting />
      </Section>

      <Section aria-labelledby="about-h">
        <SectionHeader id="about-h" title="About" />
        <p className="font-semibold">
          {PRODUCT_NAME}. {TAGLINE}
        </p>
        <p className="mt-1 text-sm text-ink-2">{INDEPENDENCE_STATEMENT}</p>
        <p className="mt-1 text-sm text-ink-2">Readiness is an estimate, not a prediction of your LET result.</p>
      </Section>
    </Content>
  );
}
