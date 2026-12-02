"use client";

import * as React from "react";
import Link from "next/link";
import type { AdminUser, Role, UserStatus } from "@sulong/contracts";
import { useCursorList } from "@/features/admin/api/admin";
import { AdminPage, FilterBar, LoadMore, PhoneMeta, TableFrame, thead, useDebounced, wideCell } from "@/features/admin/components/common";
import { qk } from "@/shared/lib/query";
import { longDate } from "@/shared/lib/format";
import { Field, NativeSelect, TextInput } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { StatusTag } from "@/shared/ui/status-tag";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, ROLE_LABEL, USER_STATUS_LABEL } from "@/shared/content";

export function UserStatusTag({ status }: { status: string }) {
  return status === "suspended" ? (
    <StatusTag tone="danger">{USER_STATUS_LABEL.suspended}</StatusTag>
  ) : (
    <StatusTag tone="success">{USER_STATUS_LABEL.active}</StatusTag>
  );
}

/** C02 User Management: server-side search (name or email) and role filter, cursor Load More. */
export function UsersScreen() {
  const [q, setQ] = React.useState("");
  const [role, setRole] = React.useState<"" | Role>("");
  const [status, setStatus] = React.useState<"" | UserStatus>("");
  const debouncedQ = useDebounced(q.trim());
  const filters = { q: debouncedQ, role, status };
  const list = useCursorList<AdminUser>(qk.admin.users(filters), "/admin/users", filters);

  return (
    <AdminPage title={ADMIN_TERMS.users} description="Search learners and administrators. Open an account to see its progress or change its role or status.">
      <FilterBar
        label="Filter users"
        activeCount={[role, status].filter(Boolean).length}
        onReset={q || role || status ? () => (setQ(""), setRole(""), setStatus("")) : undefined}
        primary={
          <Field id="u-q" label="Search">
            {(p) => <TextInput {...p} type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder="Name or email" />}
          </Field>
        }
      >
        <Field id="u-role" label="Role">
          {(p) => (
            <NativeSelect {...p} value={role} onChange={(e) => setRole(e.target.value as Role | "")}>
              <option value="">All roles</option>
              <option value="learner">{ROLE_LABEL.learner}</option>
              <option value="admin">{ROLE_LABEL.admin}</option>
            </NativeSelect>
          )}
        </Field>
        <Field id="u-status" label="Status">
          {(p) => (
            <NativeSelect {...p} value={status} onChange={(e) => setStatus(e.target.value as UserStatus | "")}>
              <option value="">All statuses</option>
              <option value="active">{USER_STATUS_LABEL.active}</option>
              <option value="suspended">{USER_STATUS_LABEL.suspended}</option>
            </NativeSelect>
          )}
        </Field>
      </FilterBar>

      <TableFrame>
        {list.isPending ? (
          <div className="p-4">
            <SkeletonRows rows={6} />
          </div>
        ) : list.isError ? (
          <div className="p-4">
            <ErrorState message={ADMIN_FEEDBACK.loadFailed("users")} error={list.error} onRetry={() => list.refetch()} retrying={list.isRefetching} />
          </div>
        ) : list.items.length === 0 ? (
          <div className="p-4">
            <EmptyState>No accounts match these filters. Clear the search or choose another role or status.</EmptyState>
          </div>
        ) : (
          <Table>
            <TableCaption>Users{debouncedQ ? ` matching “${debouncedQ}”` : ""}{role ? `, role ${ROLE_LABEL[role]}` : ""}{status ? `, ${USER_STATUS_LABEL[status].toLowerCase()}` : ""}</TableCaption>
            <TableHeader className={thead}>
              <TableRow>
                <TableHead scope="col">Name</TableHead>
                <TableHead scope="col" className={wideCell}>Email</TableHead>
                <TableHead scope="col" className={wideCell}>Role</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">Setup</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((u) => (
                <TableRow key={u.id} className="hover:bg-surface-2">
                  <TableHead scope="row" className="font-semibold text-ink">
                    <Link href={`/admin/users/${u.id}`} className="link">
                      {u.display_name}
                    </Link>
                    <PhoneMeta className="max-w-[24ch] truncate">
                      {ROLE_LABEL[u.role as Role] ?? u.role} · {u.email}
                    </PhoneMeta>
                  </TableHead>
                  <TableCell className={`max-w-[28ch] truncate ${wideCell}`} title={u.email}>
                    {u.email}
                    {!u.email_verified ? <span className="ml-1.5 text-xs text-ink-3">(unverified)</span> : null}
                  </TableCell>
                  <TableCell className={wideCell}>{ROLE_LABEL[u.role as Role] ?? u.role}</TableCell>
                  <TableCell>
                    <UserStatusTag status={u.status} />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">{u.role === "admin" ? "–" : u.setup_completed ? "Done" : "Not finished"}</TableCell>
                  <TableCell className="hidden whitespace-nowrap lg:table-cell">{longDate(u.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TableFrame>
      {!list.isPending && !list.isError ? (
        <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} onLoad={() => list.fetchNextPage()} shown={list.items.length} noun="accounts" />
      ) : null}
    </AdminPage>
  );
}
