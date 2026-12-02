"use client";

import * as React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { AuditLogEntry } from "@sulong/contracts";
import { useCursorList } from "@/features/admin/api/admin";
import { AdminPage, FilterBar, LoadMore, PhoneMeta, StatList, TableFrame, errorText, thead, useDebounced, wideCell } from "@/features/admin/components/common";
import { Field, FormError, NativeSelect, TextInput } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS } from "@/shared/content";
import { longDate, PH_TZ } from "@/shared/lib/format";
import { qk } from "@/shared/lib/query";
import { JsonDiff } from "./json-diff";

/** Entity types the API writes (from `audit::record` call sites). */
const ENTITY_TYPES: [string, string][] = [
  ["achievement", "Achievement"],
  ["announcement", "Announcement"],
  ["competency", "Competency"],
  ["exam", "Exam"],
  ["goal", "Goal"],
  ["level_config", "Levels"],
  ["question", "Question"],
  ["question_import", "Question import"],
  ["ranks", "Ranks"],
  ["reward", "Reward"],
  ["system_settings", "System settings"],
  ["subject", "Subject"],
  ["topic", "Topic"],
  ["user", "User"],
  ["xp_config", "XP configuration"],
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function time(iso: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: PH_TZ, hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date(iso));
}

function EntryRows({ e }: { e: AuditLogEntry }) {
  const [open, setOpen] = React.useState(false);
  const panelId = `audit-${e.id}`;
  const area = ENTITY_TYPES.find(([k]) => k === e.entity_type)?.[1] ?? e.entity_type;
  return (
    <>
      <TableRow>
        <TableCell className="w-12">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
            className="grid size-11 place-items-center hover:bg-surface-2"
          >
            {open ? <ChevronDown aria-hidden className="size-5" /> : <ChevronRight aria-hidden className="size-5" />}
            <span className="sr-only">{open ? "Hide" : "Show"} changes for {e.action}</span>
          </button>
        </TableCell>
        <TableCell className="whitespace-nowrap">
          <span className="block">{longDate(e.created_at)}</span>
          <span className="block text-xs text-ink-3">{time(e.created_at)}</span>
        </TableCell>
        <TableHead scope="row" className="font-normal text-ink">
          <code className="text-sm font-semibold break-all md:break-normal">{e.action}</code>
          <PhoneMeta className="break-all">
            {area} · {e.actor_email ?? "System"}
          </PhoneMeta>
        </TableHead>
        <TableCell className={wideCell}>
          <span className="block">{area}</span>
          {e.entity_id ? <code className="block max-w-[22ch] truncate text-xs text-ink-3" title={e.entity_id}>{e.entity_id}</code> : null}
        </TableCell>
        <TableCell className={wideCell}>
          <span className="block break-all">{e.actor_email ?? "System"}</span>
          {e.ip ? <span className="block text-xs text-ink-3">{e.ip}</span> : null}
        </TableCell>
      </TableRow>
      {open ? (
        <TableRow className="border-t-0">
          <TableCell colSpan={5} id={panelId} className="bg-surface-2 pt-0">
            {/* Phones hide the Area and By columns; the expanded row carries them. */}
            <StatList
              className="mb-2 md:hidden"
              items={[
                { label: "Area", value: area },
                ...(e.entity_id ? [{ label: "Record", value: <code className="text-xs break-all">{e.entity_id}</code> }] : []),
                { label: "By", value: <span className="break-all">{e.actor_email ?? "System"}</span> },
                ...(e.ip ? [{ label: "IP", value: e.ip }] : []),
              ]}
            />
            <JsonDiff before={e.before} after={e.after} caption={`Before and after values for ${e.action}`} />
            {e.request_id ? <p className="mt-2 text-xs text-ink-3">Request {e.request_id}</p> : null}
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

/** C22 Audit Logs: every admin change with its before and after values. */
export function AuditLogsScreen() {
  const [entityType, setEntityType] = React.useState("");
  const [actor, setActor] = React.useState("");
  const [action, setAction] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const actorQ = useDebounced(actor.trim(), 400);
  const actionQ = useDebounced(action.trim(), 400);
  const actorValid = actorQ === "" || UUID_RE.test(actorQ);
  const rangeValid = !from || !to || from <= to;
  const filters = {
    entity_type: entityType,
    actor_id: actorValid ? actorQ : "",
    action: actionQ,
    from: rangeValid ? from : "",
    to: rangeValid ? to : "",
  };
  const list = useCursorList<AuditLogEntry>(qk.admin.auditLogs(filters), "/admin/audit-logs", filters, { limit: 30 });
  // Suggest actions already seen (the API filters on the exact action name).
  const seenActions = React.useMemo(() => [...new Set(list.items.map((e) => e.action))].sort(), [list.items]);
  const any = entityType || actor || action || from || to;

  return (
    <AdminPage title={ADMIN_TERMS.auditLogs} description="Every admin change is recorded with who made it, when, and the values before and after. Dates are Philippine time.">
      <FilterBar
        label="Filter audit logs"
        activeCount={[actor, action, from, to].filter(Boolean).length}
        primary={
          <Field id="audit-entity" label="Area">
            {(a) => (
              <NativeSelect {...a} value={entityType} onChange={(e) => setEntityType(e.target.value)}>
                <option value="">All areas</option>
                {ENTITY_TYPES.map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </NativeSelect>
            )}
          </Field>
        }
        onReset={any ? () => { setEntityType(""); setActor(""); setAction(""); setFrom(""); setTo(""); } : undefined}
      >
        <Field id="audit-action" label="Action" optional hint="Exact name, e.g. xp_config.update">
          {(a) => (
            <>
              <TextInput {...a} value={action} list="audit-action-options" spellCheck={false} autoCapitalize="none" onChange={(e) => setAction(e.target.value)} />
              <datalist id="audit-action-options">
                {seenActions.map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field id="audit-from" label="From" optional>
          {(a) => <TextInput {...a} type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />}
        </Field>
        <Field id="audit-to" label="To" optional error={rangeValid ? null : "The end date must be on or after the start date."}>
          {(a) => <TextInput {...a} type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />}
        </Field>
        <Field
          id="audit-actor"
          label="Changed by (user ID)"
          optional
          hint="Copy it from Learner Details."
          error={actorValid ? null : "Enter a full user ID."}
        >
          {(a) => <TextInput {...a} value={actor} spellCheck={false} autoCapitalize="none" onChange={(e) => setActor(e.target.value)} />}
        </Field>
      </FilterBar>

      <TableFrame>
        {list.isPending ? (
          <div className="p-4"><SkeletonRows rows={6} /></div>
        ) : list.isError && !list.items.length ? (
          <div className="p-4">
            <ErrorState message={ADMIN_FEEDBACK.loadFailed("the audit log")} error={list.error} onRetry={() => list.refetch()} retrying={list.isRefetching} />
          </div>
        ) : list.items.length === 0 ? (
          <div className="p-4"><EmptyState>No changes match these filters.</EmptyState></div>
        ) : (
          <Table>
            <TableCaption>Audit log entries, newest first. Expand a row to see the before and after values.</TableCaption>
            <TableHeader className={thead}>
              <TableRow>
                <TableHead scope="col"><span className="sr-only">Details</span></TableHead>
                <TableHead scope="col">When</TableHead>
                <TableHead scope="col">Action</TableHead>
                <TableHead scope="col" className={wideCell}>Area</TableHead>
                <TableHead scope="col" className={wideCell}>By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((e) => (
                <EntryRows key={e.id} e={e} />
              ))}
            </TableBody>
          </Table>
        )}
      </TableFrame>
      {list.isFetchNextPageError ? <FormError message={errorText(list.error)} /> : null}
      {!list.isPending && list.items.length ? (
        <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} onLoad={() => list.fetchNextPage()} shown={list.items.length} noun="entries" />
      ) : null}
    </AdminPage>
  );
}
