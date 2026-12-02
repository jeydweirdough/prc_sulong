"use client";

import * as React from "react";
import { Archive, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { z } from "zod";
import type { AdminAnnouncement, AnnouncementBody, AnnouncementStatus } from "@sulong/contracts";
import { useAdminMutation, useCursorList } from "@/features/admin/api/admin";
import {
  AdminPage,
  ConfirmDialog,
  ContentStatusTag,
  FilterBar,
  PhoneMeta,
  RowMenu,
  wideCell,
  LoadMore,
  MutationFeedback,
  TableFrame,
  errorText,
  fieldErrors,
  thead,
} from "@/features/admin/components/common";
import { confirmLeave, useUnsavedChanges } from "@/features/admin/hooks/use-unsaved-changes";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/shared/ui/dialog";
import { Field, FormError, NativeSelect, TextArea, TextInput } from "@/shared/ui/field";
import { SkeletonRows } from "@/shared/ui/skeleton";
import { EmptyState, ErrorState } from "@/shared/ui/states";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { ADMIN_FEEDBACK, ADMIN_TERMS, CONTENT_STATUS_LABEL } from "@/shared/content";
import { longDate, shortDate } from "@/shared/lib/format";
import { qk } from "@/shared/lib/query";

const schema = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(200, "Keep the title to 200 characters."),
  body: z.string().max(5000, "Keep the message to 5000 characters."),
});

function AnnouncementForm({ item, onDone }: { item: AdminAnnouncement | null; onDone: (a: AdminAnnouncement) => void }) {
  const [title, setTitle] = React.useState(item?.title ?? "");
  const [body, setBody] = React.useState(item?.body ?? "");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  useUnsavedChanges(title !== (item?.title ?? "") || body !== (item?.body ?? ""));
  const save = useAdminMutation<AnnouncementBody, AdminAnnouncement>(
    item ? "put" : "post",
    item ? `/admin/announcements/${item.id}` : "/admin/announcements",
    [["admin", "announcements"]],
    { onSuccess: (a) => onDone(a) },
  );
  const server = fieldErrors(save.error);
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = schema.safeParse({ title, body });
        if (!parsed.success) {
          const out: Record<string, string> = {};
          parsed.error.issues.forEach((i) => (out[String(i.path[0])] ??= i.message));
          return setErrors(out);
        }
        setErrors({});
        save.mutate({ title: parsed.data.title.trim(), body: parsed.data.body });
      }}
    >
      <Field id="ann-title" label="Title" error={errors.title ?? server.title}>
        {(a) => <TextInput {...a} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <Field id="ann-body" label="Message" hint="Plain text. Learners see it once it is published." error={errors.body ?? server.body}>
        {(a) => <TextArea {...a} rows={6} value={body} onChange={(e) => setBody(e.target.value)} />}
      </Field>
      <MutationFeedback status={save.status} error={save.error} />
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={save.isPending}>
          {item ? "Save changes" : "Save as draft"}
        </Button>
      </DialogFooter>
    </form>
  );
}

type Pending = { kind: "publish" | "archive" | "delete"; item: AdminAnnouncement } | null;

/** C21 Announcements: drafts, publishing and archiving. */
export function AnnouncementsScreen() {
  const [status, setStatus] = React.useState<AnnouncementStatus | "">("");
  const list = useCursorList<AdminAnnouncement>(qk.admin.announcements({ status }), "/admin/announcements", { status });
  const [editing, setEditing] = React.useState<AdminAnnouncement | null | "new">(null);
  const [pending, setPending] = React.useState<Pending>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const invalidate = [["admin", "announcements"]];
  const act = useAdminMutation<NonNullable<Pending>, AdminAnnouncement | void>(
    "post",
    (p) => `/admin/announcements/${p.item.id}/${p.kind}`,
    invalidate,
    {
      body: () => undefined,
      onSuccess: (_r, p) => {
        setPending(null);
        setNotice(`${p.kind === "publish" ? "Published" : "Archived"} "${p.item.title}".`);
      },
    },
  );
  const del = useAdminMutation<AdminAnnouncement, void>("del", (a) => `/admin/announcements/${a.id}`, invalidate, {
    onSuccess: (_r, a) => {
      setPending(null);
      setNotice(`Deleted "${a.title}".`);
    },
  });
  const busy = act.isPending || del.isPending;
  const confirmError = pending?.kind === "delete" ? del.error : act.error;

  return (
    <AdminPage
      title={ADMIN_TERMS.announcements}
      description="Short messages for all learners, such as schedule changes. Drafts stay private until published."
      actions={
        <Button variant="primary" onClick={() => { setNotice(null); setEditing("new"); }}>
          <Plus aria-hidden /> New announcement
        </Button>
      }
    >
      <FilterBar label="Filter announcements" className="lg:grid-cols-[220px]">
        <Field id="ann-status" label="Status">
          {(a) => (
            <NativeSelect {...a} value={status} onChange={(e) => setStatus(e.target.value as AnnouncementStatus | "")}>
              <option value="">All</option>
              {(["draft", "published", "archived"] as const).map((s) => (
                <option key={s} value={s}>{CONTENT_STATUS_LABEL[s]}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </FilterBar>
      <p role="status" className="min-h-5 text-sm font-semibold text-success">{notice}</p>
      <TableFrame>
        {list.isPending ? (
          <div className="p-4"><SkeletonRows rows={3} /></div>
        ) : list.isError ? (
          <div className="p-4">
            <ErrorState message={ADMIN_FEEDBACK.loadFailed("announcements")} error={list.error} onRetry={() => list.refetch()} retrying={list.isRefetching} />
          </div>
        ) : list.items.length === 0 ? (
          <div className="p-4"><EmptyState>No announcements{status ? ` with status ${CONTENT_STATUS_LABEL[status]}` : ""} yet.</EmptyState></div>
        ) : (
          <Table>
            <TableCaption>Announcements: title, status, dates and actions</TableCaption>
            <TableHeader className={thead}>
              <TableRow>
                <TableHead scope="col">Title</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col" className={wideCell}>Published</TableHead>
                <TableHead scope="col" className="hidden lg:table-cell">Updated</TableHead>
                <TableHead scope="col"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((a) => (
                <TableRow key={a.id}>
                  <TableHead scope="row" className="max-w-[40ch] font-normal text-ink">
                    <span className="block font-semibold">{a.title}</span>
                    <span className="hidden md:block"><span className="line-clamp-2 text-xs text-ink-2">{a.body}</span></span>
                    <PhoneMeta>{a.published_at ? `Published ${longDate(a.published_at)}` : `Updated ${shortDate(a.updated_at)}`}</PhoneMeta>
                  </TableHead>
                  <TableCell><ContentStatusTag status={a.status} /></TableCell>
                  <TableCell className={wideCell}>{a.published_at ? longDate(a.published_at) : "–"}</TableCell>
                  <TableCell className="hidden lg:table-cell">{shortDate(a.updated_at)}</TableCell>
                  <TableCell>
                    <div className="-my-1.5 flex justify-end">
                      <Button variant="ghost" size="icon" aria-label={`Edit ${a.title}`} onClick={() => { setNotice(null); setEditing(a); }}>
                        <Pencil aria-hidden />
                      </Button>
                      <RowMenu
                        name={a.title}
                        actions={[
                          a.status !== "published"
                            ? { label: "Publish", icon: Send, onSelect: () => { act.reset(); setPending({ kind: "publish", item: a }); } }
                            : { label: "Archive", icon: Archive, onSelect: () => { act.reset(); setPending({ kind: "archive", item: a }); } },
                          { label: "Delete announcement", icon: Trash2, tone: "danger", separated: true, onSelect: () => { del.reset(); setPending({ kind: "delete", item: a }); } },
                        ]}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TableFrame>
      {!list.isPending && !list.isError ? (
        <LoadMore hasMore={Boolean(list.hasNextPage)} loading={list.isFetchingNextPage} onLoad={() => list.fetchNextPage()} shown={list.items.length} noun="announcements" />
      ) : null}
      {list.isFetchNextPageError ? <FormError message={errorText(list.error)} /> : null}

      <Dialog open={editing !== null} onOpenChange={(o) => { if (!o && confirmLeave()) setEditing(null); }}>
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
          <DialogTitle>{editing === "new" ? "New announcement" : "Edit announcement"}</DialogTitle>
          <DialogDescription>
            {editing !== "new" && editing?.status === "published" ? "This announcement is live; edits are visible to learners right away." : "Saved as a draft. Publish it from the list when it is ready."}
          </DialogDescription>
          {editing !== null ? (
            <AnnouncementForm
              key={editing === "new" ? "new" : editing.id}
              item={editing === "new" ? null : editing}
              onDone={(a) => {
                setNotice(editing === "new" ? `Saved "${a.title}" as a draft.` : ADMIN_FEEDBACK.saved);
                setEditing(null);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(o) => !o && setPending(null)}
        title={pending?.kind === "publish" ? "Publish announcement?" : pending?.kind === "archive" ? "Archive announcement?" : "Delete announcement?"}
        description={
          <p>
            &ldquo;{pending?.item.title}&rdquo;{" "}
            {pending?.kind === "publish"
              ? "will be visible to every learner."
              : pending?.kind === "archive"
                ? "will be hidden from learners. You can publish it again later."
                : "will be removed permanently."}
          </p>
        }
        confirmLabel={pending?.kind === "publish" ? "Publish" : pending?.kind === "archive" ? "Archive" : "Delete"}
        destructive={pending?.kind === "delete"}
        pending={busy}
        error={confirmError}
        onConfirm={() => {
          if (!pending) return;
          if (pending.kind === "delete") del.mutate(pending.item);
          else act.mutate(pending);
        }}
      />
    </AdminPage>
  );
}
