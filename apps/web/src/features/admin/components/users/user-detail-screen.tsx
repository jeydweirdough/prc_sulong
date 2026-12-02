"use client";

import * as React from "react";
import Link from "next/link";
import type { AdminAttempt, AdminUser, AdminUserDetail, PatchUserBody, Role, UserStatus } from "@sulong/contracts";
import { useAdminMutation, useAdminQuery, useCursorList } from "@/features/admin/api/admin";
import { AdminPage, ConfirmDialog, LoadMore, MutationFeedback, PhoneMeta, StatList, TableFrame, thead, wideCell } from "@/features/admin/components/common";
import { useSession } from "@/features/auth/api/session";
import { qk } from "@/shared/lib/query";
import { calendarDate, longDate, num, pct, xp } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Field, NativeSelect } from "@/shared/ui/field";
import { CollapsibleSection } from "@/shared/ui/disclosure";
import { Section, SectionHeader } from "@/shared/ui/section";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState, DisabledReason } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import {
  ADMIN_FEEDBACK,
  ATTEMPT_STATUS_LABEL,
  GOAL_SIZE_LABEL,
  LEVEL_LABEL,
  MODE_LABEL,
  ROLE_LABEL,
  STATUS,
  USER_STATUS_LABEL,
} from "@/shared/content";
import { AccountControlsSection } from "./account-controls";
import { UserStatusTag } from "./users-screen";

/** C03 Learner Details: profile, stats, recent attempts, a confirmed role or status change, and account controls. */
export function UserDetailScreen({ userId }: { userId: string }) {
  const q = useAdminQuery<AdminUserDetail>(qk.admin.user(userId), `/admin/users/${userId}`);
  const d = q.data;

  if (q.isPending) {
    return (
      <AdminPage title="Learner Details">
        <SkeletonRows rows={6} />
      </AdminPage>
    );
  }
  if (q.isError || !d) {
    return (
      <AdminPage title="Learner Details">
        <ErrorState message={ADMIN_FEEDBACK.loadFailed("this account")} error={q.error} onRetry={() => q.refetch()} retrying={q.isRefetching} />
      </AdminPage>
    );
  }

  const { user, profile, attempt_stats: stats } = d;
  return (
    <AdminPage
      title={user.display_name}
      description={
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>{user.email}</span>
          <StatusTag tone="neutral" icon={null}>
            {ROLE_LABEL[user.role as Role] ?? user.role}
          </StatusTag>
          <UserStatusTag status={user.status} />
        </span>
      }
    >
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <AccessSection user={user} />
          <AccountControlsSection user={user} />
        </div>
        <div className="flex flex-col gap-5">
          <CollapsibleSection
            title="Stats"
            rememberKey="admin.user.stats"
            summary={`${num(stats.total)} attempts · ${stats.avg_score == null ? "no average yet" : `${pct(stats.avg_score)} average`} · ${xp(d.xp.total)}`}
          >
            <StatList
              items={[
                { label: "Attempts", value: num(stats.total) },
                { label: "Finished", value: num(stats.finished) },
                { label: "Average score", value: stats.avg_score == null ? "–" : pct(stats.avg_score) },
                { label: "Total XP", value: xp(d.xp.total) },
              ]}
            />
          </CollapsibleSection>
          <CollapsibleSection
            title="Profile"
            rememberKey="admin.user.profile"
            summary={[
              profile?.level ? (LEVEL_LABEL[profile.level as keyof typeof LEVEL_LABEL] ?? profile.level) : null,
              profile?.specialization_name,
              `Joined ${longDate(user.created_at)}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            <StatList
              items={[
                { label: "Joined", value: longDate(user.created_at) },
                { label: "Email", value: user.email_verified ? "Verified" : "Not verified" },
                { label: "Setup", value: user.setup_completed ? "Done" : "Not finished" },
                { label: "Level", value: profile?.level ? (LEVEL_LABEL[profile.level as keyof typeof LEVEL_LABEL] ?? profile.level) : "–" },
                { label: "Specialization", value: profile?.specialization_name ?? "–" },
                { label: "Target exam date", value: profile?.target_exam_date ? calendarDate(profile.target_exam_date) : "Not set" },
                {
                  label: "Daily goal size",
                  value: profile ? (GOAL_SIZE_LABEL[profile.daily_goal_size as keyof typeof GOAL_SIZE_LABEL] ?? profile.daily_goal_size) : "–",
                },
                { label: "Leaderboard", value: profile?.leaderboard_opt_in ? "Opted in" : "Not shown" },
              ]}
            />
          </CollapsibleSection>
        </div>
      </div>
      <RecentAttempts userId={userId} />
    </AdminPage>
  );
}

function AccessSection({ user }: { user: AdminUser }) {
  const { data: me } = useSession();
  const self = me?.id === user.id;
  // null = unchanged (follows the server value after a save or refetch).
  const [roleSel, setRole] = React.useState<Role | null>(null);
  const [statusSel, setStatus] = React.useState<UserStatus | null>(null);
  const role = roleSel ?? (user.role as Role);
  const status = statusSel ?? user.status;
  const [confirming, setConfirming] = React.useState(false);

  const patch = useAdminMutation<PatchUserBody, AdminUser>("patch", `/admin/users/${user.id}`, [qk.admin.user(user.id), ["admin", "users", "list"], ["admin", "audit-logs"]], {
    onSuccess: () => {
      setConfirming(false);
      setRole(null);
      setStatus(null);
    },
  });

  const body: PatchUserBody = {};
  if (role !== user.role) body.role = role;
  if (status !== user.status) body.status = status;
  const changes = Object.keys(body).length > 0;

  const summary: string[] = [];
  if (body.role) summary.push(`Change role from ${ROLE_LABEL[user.role as Role]} to ${ROLE_LABEL[body.role]}.`);
  if (body.status === "suspended") summary.push("Suspend the account. The person is signed out and cannot sign in until reactivated.");
  if (body.status === "active") summary.push("Reactivate the account so the person can sign in again.");
  if (body.role === "admin") summary.push("Admins can edit content, exams, settings and other accounts.");

  return (
    <Section aria-labelledby="ud-access">
      <SectionHeader id="ud-access" title="Role and status" />
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (changes && !self) {
            patch.reset();
            setConfirming(true);
          }
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="ud-role" label="Role">
            {(p) => (
              <NativeSelect {...p} value={role} disabled={self} onChange={(e) => setRole(e.target.value as Role)}>
                <option value="learner">{ROLE_LABEL.learner}</option>
                <option value="admin">{ROLE_LABEL.admin}</option>
              </NativeSelect>
            )}
          </Field>
          <Field id="ud-status" label="Status">
            {(p) => (
              <NativeSelect {...p} value={status} disabled={self} onChange={(e) => setStatus(e.target.value as UserStatus)}>
                <option value="active">{USER_STATUS_LABEL.active}</option>
                <option value="suspended">{USER_STATUS_LABEL.suspended}</option>
              </NativeSelect>
            )}
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant={status === "suspended" && user.status !== "suspended" ? "destructive" : "primary"} disabledReasonId={self ? "ud-self" : !changes ? "ud-nochange" : undefined}>
            Review change
          </Button>
          {self ? <DisabledReason id="ud-self">You cannot change your own role or status.</DisabledReason> : null}
          {!self && !changes ? <DisabledReason id="ud-nochange">Choose a different role or status first.</DisabledReason> : null}
        </div>
        <MutationFeedback status={confirming ? "idle" : patch.status} error={patch.error} success="Account updated. The change is in the audit log." />
      </form>
      <ConfirmDialog
        open={confirming}
        onOpenChange={(o) => {
          setConfirming(o);
          if (!o) patch.reset();
        }}
        title={`Update ${user.display_name}?`}
        description={
          <ul className="list-disc space-y-1 pl-5">
            {summary.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        }
        confirmLabel={body.status === "suspended" ? "Suspend account" : "Confirm change"}
        destructive={body.status === "suspended"}
        pending={patch.isPending}
        error={patch.isError ? patch.error : undefined}
        onConfirm={() => patch.mutate(body)}
      />
    </Section>
  );
}

function RecentAttempts({ userId }: { userId: string }) {
  const filters = { user_id: userId };
  const list = useCursorList<AdminAttempt>(qk.admin.attempts(filters), "/admin/attempts", filters, { limit: 10 });
  return (
    <Section aria-labelledby="ud-attempts" className="p-0 md:p-0">
      <div className="p-4 pb-0 md:p-5 md:pb-0">
        <SectionHeader id="ud-attempts" title="Attempts" />
      </div>
      {list.isPending ? (
        <div className="p-4">
          <SkeletonRows rows={3} />
        </div>
      ) : list.isError ? (
        <div className="p-4">
          <ErrorState message={ADMIN_FEEDBACK.loadFailed("attempts")} error={list.error} onRetry={() => list.refetch()} />
        </div>
      ) : list.items.length === 0 ? (
        <div className="px-4 pb-4 md:px-5">
          <EmptyState>No attempts yet. Attempts appear here once this account starts an exam.</EmptyState>
        </div>
      ) : (
        <>
          <TableFrame className="border-x-0 border-b-0">
            <Table>
              <TableCaption>Attempts by this account, newest first</TableCaption>
              <TableHeader className={thead}>
                <TableRow>
                  <TableHead scope="col">Exam</TableHead>
                  <TableHead scope="col" className={wideCell}>Mode</TableHead>
                  <TableHead scope="col" className={wideCell}>Status</TableHead>
                  <TableHead scope="col">Score</TableHead>
                  <TableHead scope="col" className={wideCell}>Started</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((a) => (
                  <TableRow key={a.id}>
                    <TableHead scope="row" className="font-normal text-ink">
                      <Link href={`/admin/attempts/${a.id}`} className="link">
                        {a.exam_title}
                      </Link>
                      <PhoneMeta>
                        {ATTEMPT_STATUS_LABEL[a.status] ?? a.status} · {longDate(a.started_at)}
                      </PhoneMeta>
                    </TableHead>
                    <TableCell className={wideCell}>{MODE_LABEL[a.mode] ?? a.mode}</TableCell>
                    <TableCell className={wideCell}>{ATTEMPT_STATUS_LABEL[a.status] ?? a.status}</TableCell>
                    <TableCell>
                      {a.score_pct == null ? "–" : pct(a.score_pct)}
                      {a.passed === true ? <span className="ml-1.5 text-xs text-success">{STATUS.passed}</span> : null}
                      {a.passed === false ? <span className="ml-1.5 text-xs text-warning">{STATUS.needsImprovement}</span> : null}
                    </TableCell>
                    <TableCell className={`whitespace-nowrap ${wideCell}`}>{longDate(a.started_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableFrame>
          <div className="px-4 pb-4 md:px-5">
            <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} onLoad={() => list.fetchNextPage()} shown={list.items.length} noun="attempts" />
          </div>
        </>
      )}
    </Section>
  );
}
