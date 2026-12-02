"use client";

import * as React from "react";
import Link from "next/link";
import { Activity, Plus } from "lucide-react";
import type { AdminExam, ContentStatus, ExamMode } from "@sulong/contracts";
import { useCursorList } from "@/features/admin/api/admin";
import { AdminPage, ContentStatusTag, FilterBar, LoadMore, PhoneMeta, TableFrame, thead, wideCell } from "@/features/admin/components/common";
import { qk } from "@/shared/lib/query";
import { durationLong, longDate, num } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Field, NativeSelect } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, CONTENT_STATUS_LABEL, MODE_LABEL } from "@/shared/content";
import { MODES } from "./exam-model";

/** C09 Exam Management. */
export function ExamListScreen() {
  const [mode, setMode] = React.useState<"" | ExamMode>("");
  const [status, setStatus] = React.useState<"" | ContentStatus>("");
  const filters = { mode, status };
  const list = useCursorList<AdminExam>(qk.admin.exams(filters), "/admin/exams", filters);

  return (
    <AdminPage
      title={ADMIN_TERMS.exams}
      description="Exams learners can take, their current configuration and attempt counts."
      actions={
        <>
          <Button asChild variant="secondary">
            <Link href="/admin/exams/monitoring">
              <Activity aria-hidden /> {ADMIN_TERMS.examMonitoring}
            </Link>
          </Button>
          <Button asChild variant="primary">
            <Link href="/admin/exams/new">
              <Plus aria-hidden /> {ADMIN_TERMS.newExam}
            </Link>
          </Button>
        </>
      }
    >
      <FilterBar
        label="Filter exams"
        activeCount={[mode, status].filter(Boolean).length}
        onReset={mode || status ? () => (setMode(""), setStatus("")) : undefined}
      >
        <Field id="ex-mode" label="Mode">
          {(p) => (
            <NativeSelect {...p} value={mode} onChange={(e) => setMode(e.target.value as ExamMode | "")}>
              <option value="">All modes</option>
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {MODE_LABEL[m]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="ex-status" label="Status">
          {(p) => (
            <NativeSelect {...p} value={status} onChange={(e) => setStatus(e.target.value as ContentStatus | "")}>
              <option value="">All statuses</option>
              {(Object.keys(CONTENT_STATUS_LABEL) as ContentStatus[]).map((s) => (
                <option key={s} value={s}>
                  {CONTENT_STATUS_LABEL[s]}
                </option>
              ))}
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
            <ErrorState message={ADMIN_FEEDBACK.loadFailed("exams")} error={list.error} onRetry={() => list.refetch()} retrying={list.isRefetching} />
          </div>
        ) : list.items.length === 0 ? (
          <div className="p-4">
            <EmptyState action={<Button asChild variant="secondary"><Link href="/admin/exams/new">{ADMIN_TERMS.newExam}</Link></Button>}>
              No exams match these filters.
            </EmptyState>
          </div>
        ) : (
          <Table>
            <TableCaption>Exams{mode ? `, ${MODE_LABEL[mode]}` : ""}{status ? `, ${CONTENT_STATUS_LABEL[status]}` : ""}</TableCaption>
            <TableHeader className={thead}>
              <TableRow>
                <TableHead scope="col">Title</TableHead>
                <TableHead scope="col" className={wideCell}>Mode</TableHead>
                <TableHead scope="col" className={wideCell}>Subject</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col" className="hidden text-right xl:table-cell">Version</TableHead>
                <TableHead scope="col" className="hidden text-right lg:table-cell">Items</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">Duration</TableHead>
                <TableHead scope="col" className={`text-right ${wideCell}`}>Attempts</TableHead>
                <TableHead scope="col" className="hidden xl:table-cell">Updated</TableHead>
                <TableHead scope="col" className={wideCell}><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((e) => (
                <TableRow key={e.id}>
                  <TableHead scope="row" className="font-semibold text-ink md:min-w-56">
                    <Link href={`/admin/exams/${e.id}`} className="link">
                      {e.title}
                    </Link>
                    <PhoneMeta>
                      {MODE_LABEL[e.mode] ?? e.mode} · {num(e.attempt_count)} attempts
                    </PhoneMeta>
                  </TableHead>
                  <TableCell className={`whitespace-nowrap ${wideCell}`}>{MODE_LABEL[e.mode] ?? e.mode}</TableCell>
                  <TableCell className={wideCell}>{e.subject_name ?? <span className="text-ink-3">Any</span>}</TableCell>
                  <TableCell><ContentStatusTag status={e.status} /></TableCell>
                  <TableCell className="hidden text-right xl:table-cell">{e.config_version ?? "–"}</TableCell>
                  <TableCell className="hidden text-right lg:table-cell">{e.item_count ?? "–"}</TableCell>
                  <TableCell className="hidden whitespace-nowrap lg:table-cell">{e.current_config_id ? durationLong(e.duration_seconds) : "–"}</TableCell>
                  <TableCell className={`text-right ${wideCell}`}>{num(e.attempt_count)}</TableCell>
                  <TableCell className="hidden whitespace-nowrap xl:table-cell">{longDate(e.updated_at)}</TableCell>
                  <TableCell className={`whitespace-nowrap ${wideCell}`}>
                    <Link href={`/admin/exams/${e.id}/results`} className="link text-sm" aria-label={`Results for ${e.title}`}>
                      Results
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TableFrame>
      {list.items.length ? (
        <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} onLoad={() => list.fetchNextPage()} shown={list.items.length} noun="exams" />
      ) : null}
    </AdminPage>
  );
}
