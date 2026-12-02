"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, Upload } from "lucide-react";
import type { AdminQuestion } from "@sulong/contracts";
import { useCursorList, useSubjects, useTopics } from "@/features/admin/api/admin";
import { AdminPage, ContentStatusTag, FilterBar, LoadMore, PhoneMeta, TableFrame, thead, useDebounced, wideCell } from "@/features/admin/components/common";
import { qk } from "@/shared/lib/query";
import { shortDate } from "@/shared/lib/format";
import { Button } from "@/shared/ui/button";
import { Field, NativeSelect, TextInput } from "@/shared/ui/field";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { ADMIN_FEEDBACK, ADMIN_TERMS, CONTENT_STATUS_LABEL, DIFFICULTY_LABEL } from "@/shared/content";

type Filters = { q: string; tag: string; subject_id: string; topic_id: string; difficulty: string; status: string };
const KEYS: (keyof Filters)[] = ["q", "tag", "subject_id", "topic_id", "difficulty", "status"];

function readFilters(sp: URLSearchParams): Filters {
  return {
    q: sp.get("q") ?? "",
    tag: sp.get("tag") ?? "",
    subject_id: sp.get("subject_id") ?? "",
    topic_id: sp.get("topic_id") ?? "",
    difficulty: sp.get("difficulty") ?? "",
    status: sp.get("status") ?? "",
  };
}

/**
 * C06 Question Bank. Filters are applied server-side and mirrored in the URL so a
 * filtered view can be shared or reloaded. Rows load 25 at a time with Load More,
 * so the table never grows large enough to need virtualization
 * (@tanstack/react-virtual is intentionally not used).
 */
export function QuestionBankScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [filters, setFilters] = React.useState<Filters>(() => readFilters(new URLSearchParams(sp.toString())));
  const q = useDebounced(filters.q, 300);
  const tag = useDebounced(filters.tag, 300);
  // Tags are stored lower-case with collapsed spaces; match that so ?tag= is exact.
  const applied = React.useMemo(() => ({ ...filters, q: q.trim(), tag: tag.trim().split(/\s+/).join(" ").toLowerCase() }), [filters, q, tag]);

  // Mirror applied filters into the URL (replace, so Back leaves the screen).
  React.useEffect(() => {
    const next = new URLSearchParams();
    for (const k of KEYS) if (applied[k]) next.set(k, applied[k]);
    const s = next.toString();
    if (s !== sp.toString()) router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [applied, pathname, router, sp]);

  const subjects = useSubjects();
  const topics = useTopics(filters.subject_id || null);
  const list = useCursorList<AdminQuestion>(qk.admin.questions(applied), "/admin/questions", applied);

  const set = (k: keyof Filters, v: string) =>
    setFilters((f) => ({ ...f, [k]: v, ...(k === "subject_id" ? { topic_id: "" } : {}) }));
  const anyFilter = KEYS.some((k) => filters[k]);

  return (
    <AdminPage
      title={ADMIN_TERMS.questionBank}
      description="Search and filter every question. Editing a published question creates a new version; past attempts keep theirs."
      actions={
        <>
          <Button asChild variant="secondary">
            <Link href="/admin/questions/import">
              <Upload aria-hidden /> Import CSV
            </Link>
          </Button>
          <Button asChild variant="primary">
            <Link href="/admin/questions/new">
              <Plus aria-hidden /> {ADMIN_TERMS.newQuestion}
            </Link>
          </Button>
        </>
      }
    >
      <FilterBar
        label="Filter questions"
        activeCount={KEYS.filter((k) => k !== "q" && filters[k]).length}
        onReset={anyFilter ? () => setFilters(readFilters(new URLSearchParams())) : undefined}
        primary={
          <Field id="qb-q" label="Search stem" className="sm:col-span-2 lg:col-span-1">
            {(p) => <TextInput {...p} type="search" value={filters.q} onChange={(e) => set("q", e.target.value)} placeholder="Words in the question" />}
          </Field>
        }
      >
        <Field id="qb-tag" label="Tag" hint="Exact tag">
          {(p) => <TextInput {...p} type="search" value={filters.tag} onChange={(e) => set("tag", e.target.value)} placeholder="e.g. assessment" autoComplete="off" />}
        </Field>
        <Field id="qb-subject" label="Subject">
          {(p) => (
            <NativeSelect {...p} value={filters.subject_id} onChange={(e) => set("subject_id", e.target.value)}>
              <option value="">All subjects</option>
              {subjects.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="qb-topic" label="Topic" hint={!filters.subject_id ? "Choose a subject first" : undefined}>
          {(p) => (
            <NativeSelect {...p} value={filters.topic_id} disabled={!filters.subject_id} onChange={(e) => set("topic_id", e.target.value)}>
              <option value="">All topics</option>
              {topics.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="qb-difficulty" label="Difficulty">
          {(p) => (
            <NativeSelect {...p} value={filters.difficulty} onChange={(e) => set("difficulty", e.target.value)}>
              <option value="">Any difficulty</option>
              {Object.entries(DIFFICULTY_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="qb-status" label="Status">
          {(p) => (
            <NativeSelect {...p} value={filters.status} onChange={(e) => set("status", e.target.value)}>
              <option value="">Any status</option>
              {Object.entries(CONTENT_STATUS_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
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
            <ErrorState message={ADMIN_FEEDBACK.loadFailed("questions")} error={list.error} onRetry={() => list.refetch()} retrying={list.isRefetching} />
          </div>
        ) : list.items.length === 0 ? (
          <div className="p-4">
            <EmptyState>
              {anyFilter ? "No questions match these filters. Clear a filter to see more." : "No questions yet. Write one or import a CSV."}
            </EmptyState>
          </div>
        ) : (
          <Table aria-busy={list.isFetching || undefined}>
            <TableCaption>Questions, filtered on the server. Newest first.</TableCaption>
            <TableHeader className={thead}>
              <tr>
                <TableHead scope="col" className="md:w-[42%]">Question</TableHead>
                <TableHead scope="col" className={`min-w-44 ${wideCell}`}>Subject and topic</TableHead>
                <TableHead scope="col" className={wideCell}>Difficulty</TableHead>
                <TableHead scope="col" className="w-28 md:w-auto">Status</TableHead>
                <TableHead scope="col" className="hidden text-right lg:table-cell">Version</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">Updated</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {list.items.map((item) => (
                <TableRow key={item.id} className="hover:bg-surface-2">
                  <TableHead scope="row" className="font-normal text-ink">
                    <Link href={`/admin/questions/${item.id}`} className="line-clamp-2 font-semibold text-ink underline-offset-[3px] hover:underline">
                      {item.stem}
                    </Link>
                    <PhoneMeta>
                      {item.subject_name} · {item.topic_name} · {DIFFICULTY_LABEL[item.difficulty] ?? item.difficulty}
                    </PhoneMeta>
                    {item.tags?.length ? (
                      <ul className="mt-1.5 hidden flex-wrap gap-1 md:flex" aria-label="Tags">
                        {item.tags.map((t) => (
                          <li key={t}>
                            <button
                              type="button"
                              onClick={() => set("tag", t)}
                              aria-label={`Filter by tag ${t}`}
                              aria-pressed={applied.tag === t}
                              className="inline-flex min-h-6 items-center border border-line bg-surface-2 px-2 text-xs text-ink-2 hover:border-ink-3 hover:text-ink aria-pressed:border-primary aria-pressed:text-primary"
                            >
                              {t}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </TableHead>
                  <TableCell className={wideCell}>
                    <span className="block">{item.subject_name}</span>
                    <span className="block text-xs text-ink-3">{item.topic_name}</span>
                  </TableCell>
                  <TableCell className={wideCell}>{DIFFICULTY_LABEL[item.difficulty] ?? item.difficulty}</TableCell>
                  <TableCell>
                    <ContentStatusTag status={item.status} />
                    <span className="mt-1 block text-xs text-ink-3 lg:hidden">v{item.version} · {shortDate(item.updated_at)}</span>
                  </TableCell>
                  <TableCell className="hidden text-right lg:table-cell">v{item.version}</TableCell>
                  <TableCell className="hidden whitespace-nowrap text-ink-2 lg:table-cell">{shortDate(item.updated_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TableFrame>
      {!list.isPending && !list.isError ? (
        <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} onLoad={() => list.fetchNextPage()} shown={list.items.length} noun="questions" />
      ) : null}
    </AdminPage>
  );
}
