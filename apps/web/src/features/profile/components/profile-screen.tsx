"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Download, History, LogOut, Settings, Target } from "lucide-react";
import { useSession, useSignOut } from "@/features/auth/api/session";
import { ACTIONS, GOAL_SIZE_LABEL, LEVEL_LABEL, TERMS } from "@/shared/content";
import { calendarDate } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { PageHeader, Section, SectionHeader } from "@/shared/ui/section";
import { Skeleton } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { Content } from "@/shared/components/app-shell";
import { useProfile } from "../api/profile";

const LINKS = [
  { href: "/profile/settings", label: TERMS.settings, icon: Settings },
  { href: "/progress/history", label: TERMS.examHistory, icon: History },
  { href: "/progress/goals", label: "Goals", icon: Target },
  { href: "/exams/offline", label: TERMS.offlineLibrary, icon: Download },
];

/** B19 Profile: account, track summary, shortcuts and Sign Out. */
export function ProfileScreen() {
  const router = useRouter();
  const { data: user } = useSession();
  const { data: profile, isPending, error, refetch, isRefetching } = useProfile();
  const signOut = useSignOut();
  return (
    <Content wide={false}>
      <PageHeader title={TERMS.profile}>
        {user ? (
          <p className="text-ink-2">
            {user.display_name} · {user.email}{" "}
            {!user.email_verified ? (
              <Link href="/verify-email" className="link">
                Verify email
              </Link>
            ) : null}
          </p>
        ) : (
          <Skeleton className="h-4 w-1/2" />
        )}
      </PageHeader>

      <Section aria-labelledby="track-h" busy={isPending}>
        <SectionHeader id="track-h" title="Your Track" action={{ href: "/profile/settings", label: ACTIONS.change, ariaLabel: "Change your track" }} />
        {isPending ? (
          <Skeleton className="h-10 w-2/3" />
        ) : !profile ? (
          <ErrorState message="We couldn't load your profile." error={error} onRetry={() => void refetch()} retrying={isRefetching} />
        ) : (
          <dl className="grid grid-cols-1 border-t border-line md:grid-cols-2 md:gap-x-6 [&>div]:border-b [&>div]:border-line [&>div]:py-2.5 [&>div:last-child]:border-b-0">
            <div>
              <dt className="label">Level</dt>
              <dd className="font-semibold">{profile.level ? LEVEL_LABEL[profile.level] : "Not set"}</dd>
            </div>
            <div>
              <dt className="label">{profile.level === "secondary" ? "Major" : "Specialization"}</dt>
              <dd className="font-semibold">{profile.specialization?.name ?? "None"}</dd>
            </div>
            <div>
              <dt className="label">Target exam date</dt>
              <dd className="font-semibold">{profile.target_exam_date ? calendarDate(profile.target_exam_date) : "Not set"}</dd>
            </div>
            <div>
              <dt className="label">Daily goal</dt>
              <dd className="font-semibold">{GOAL_SIZE_LABEL[profile.daily_goal_size]}</dd>
            </div>
            <div>
              <dt className="label mb-0.5">{TERMS.leaderboard}</dt>
              <dd>
                <StatusTag tone={profile.leaderboard_opt_in ? "success" : "neutral"}>
                  {profile.leaderboard_opt_in ? "On" : "Off"}
                </StatusTag>
              </dd>
            </div>
          </dl>
        )}
      </Section>

      <Section aria-label="Shortcuts" className="py-1">
        <ul className="divide-y divide-line">
          {LINKS.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="group flex min-h-14 items-center gap-3 no-underline">
                <Icon aria-hidden className="size-5" />
                <span className="flex-1 font-semibold group-hover:underline">{label}</span>
                <ChevronRight aria-hidden className="size-4 text-ink-3" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Button
        variant="destructive"
        size="lg"
        className="self-start"
        loading={signOut.isPending}
        onClick={() => signOut.mutate(undefined, { onSettled: () => router.replace("/sign-in") })}
      >
        <LogOut aria-hidden />
        {ACTIONS.signOut}
      </Button>
    </Content>
  );
}
