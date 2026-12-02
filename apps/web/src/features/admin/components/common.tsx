"use client";

import * as React from "react";
import { CheckCircle2, Archive, CircleDashed, Check, SlidersHorizontal } from "lucide-react";
import type { ContentStatus } from "@sulong/contracts";
import { isApiError } from "@/shared/lib/api";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/shared/ui/dialog";
import { FormError } from "@/shared/ui/field";
import { MoreActions, type MoreAction } from "@/shared/ui/disclosure";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/shared/ui/sheet";
import { useIsWide } from "@/shared/lib/use-media-query";
import { StatusTag } from "@/shared/ui/status-tag";
import { ACTIONS, CONTENT_STATUS_LABEL, ERRORS } from "@/shared/content";

/** Admin content column: wide on desktop, comfortable on tablet. One h1 per page. */
export function AdminPage({
  title,
  description,
  actions,
  children,
  className,
  width = "wide",
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  width?: "wide" | "narrow";
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-5 px-4 pt-5 pb-10 md:px-6 md:pt-6 xl:px-8 xl:pt-8",
        width === "wide" ? "max-w-[1240px]" : "max-w-[880px]",
        className,
      )}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-xl leading-tight font-bold tracking-[-0.01em] text-balance xl:text-2xl">{title}</h1>
          {description ? <p className="max-w-[72ch] text-sm text-ink-2">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </div>
  );
}

/** Human message for an API error, including field errors when the server sent them. */
export function errorText(error: unknown): string {
  if (isApiError(error)) {
    if (error.isNetwork) return ERRORS.network;
    const fields = Object.values(error.fields);
    if (fields.length) return `${error.message.replace(/\.$/, "")}: ${fields.join(" ")}`;
    return error.message || ERRORS.generic;
  }
  return ERRORS.generic;
}

export function fieldErrors(error: unknown): Record<string, string> {
  return isApiError(error) ? error.fields : {};
}

/**
 * Inline mutation feedback: a polite status line on success, an alert on error.
 * Every admin mutation renders one next to its action.
 */
export function MutationFeedback({
  status,
  error,
  success,
  className,
}: {
  status: "idle" | "pending" | "success" | "error";
  error?: unknown;
  success?: string | null;
  className?: string;
}) {
  if (status === "error") return <FormError message={errorText(error)} />;
  return (
    <p role="status" className={cn("min-h-5 text-sm", status === "success" ? "font-semibold text-success" : "text-ink-3", className)}>
      {status === "success" && success ? (
        <span className="inline-flex items-center gap-1.5">
          <Check aria-hidden className="size-4" strokeWidth={2.5} />
          {success}
        </span>
      ) : null}
    </p>
  );
}

const STATUS_TONE = { draft: "neutral", published: "success", archived: "warning" } as const;
const STATUS_ICON = { draft: CircleDashed, published: CheckCircle2, archived: Archive } as const;

/** Draft / Published / Archived: text first, with tone and icon as reinforcement. */
export function ContentStatusTag({ status }: { status: ContentStatus | string }) {
  const s = (status in STATUS_TONE ? status : "draft") as ContentStatus;
  return (
    <StatusTag tone={STATUS_TONE[s]} icon={STATUS_ICON[s]}>
      {CONTENT_STATUS_LABEL[s] ?? status}
    </StatusTag>
  );
}

/** Confirmation step for sensitive or irreversible admin actions. Focus is trapped and returned by Radix. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  pending = false,
  error,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  pending?: boolean;
  error?: unknown;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription asChild>
          <div>{description}</div>
        </DialogDescription>
        {children}
        {error ? <FormError message={errorText(error)} /> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button variant={destructive ? "destructive" : "primary"} loading={pending} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Load More for cursor pagination, with a polite count. */
export function LoadMore({
  hasMore,
  loading,
  onLoad,
  shown,
  noun,
}: {
  hasMore: boolean;
  loading: boolean;
  onLoad: () => void;
  shown: number;
  noun: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-3">
      <p className="tnum text-sm text-ink-2" role="status">
        Showing {shown} {noun}
        {hasMore ? "" : shown ? " (all)" : ""}
      </p>
      {hasMore ? (
        <Button variant="secondary" loading={loading} onClick={onLoad}>
          {ACTIONS.loadMore}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Server-side filter bar: a labelled search region. From 768 px every field sits inline. On phones
 * only `primary` (usually the search box) stays visible; the other fields move into a "Filters"
 * sheet whose button shows how many are set (`activeCount`), so the list starts near the top.
 */
export function FilterBar({
  label,
  children,
  primary,
  activeCount = 0,
  onReset,
  className,
}: {
  label: string;
  children?: React.ReactNode;
  primary?: React.ReactNode;
  activeCount?: number;
  onReset?: () => void;
  className?: string;
}) {
  const wide = useIsWide();
  const [open, setOpen] = React.useState(false);
  const count = React.Children.toArray(children).length;
  const reset = onReset ? (
    <Button variant="ghost" type="button" onClick={onReset}>
      Clear filters
    </Button>
  ) : null;
  // Nothing worth hiding: a single field stays inline everywhere.
  const collapse = !wide && count > (primary ? 0 : 1);

  if (!collapse) {
    return (
      <form
        role="search"
        aria-label={label}
        onSubmit={(e) => e.preventDefault()}
        className={cn("grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]", className)}
      >
        {primary}
        {children}
        {reset ? <div>{reset}</div> : null}
      </form>
    );
  }

  return (
    <form role="search" aria-label={label} onSubmit={(e) => e.preventDefault()} className="flex items-end gap-2">
      {primary ? <div className="min-w-0 flex-1">{primary}</div> : null}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="secondary" type="button" className={primary ? "shrink-0" : "w-full"}>
            <SlidersHorizontal aria-hidden />
            Filters
            {activeCount ? <span className="tnum">({activeCount})</span> : null}
          </Button>
        </SheetTrigger>
        <SheetContent
          className="overflow-y-auto"
          // Focus the sheet, not its first input, so the phone keyboard doesn't cover the filters.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
        >
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription className="sr-only">{label}</SheetDescription>
          <div className="flex flex-col gap-3">{children}</div>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            {reset}
            <SheetClose asChild>
              <Button variant="primary" type="button">
                Show results
              </Button>
            </SheetClose>
          </div>
        </SheetContent>
      </Sheet>
    </form>
  );
}

/** Table cells that only earn their space from 768 px; phones get the essentials (and a `PhoneMeta` line). */
export const wideCell = "hidden md:table-cell";

/** Secondary values tucked under a row's main cell on phones, where their own columns are hidden. */
export function PhoneMeta({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("mt-0.5 block text-xs font-normal text-ink-3 md:hidden", className)}>{children}</span>;
}

/** Row actions: the ⋮ menu for one row (edit, toggle, delete), named after the row for screen readers. */
export function RowMenu({ name, actions }: { name: string; actions: (MoreAction | false | null | undefined)[] }) {
  const list = actions.filter(Boolean) as MoreAction[];
  return (
    <div className="-my-1.5 flex justify-end">
      <MoreActions label={`Actions for ${name}`} actions={list} />
    </div>
  );
}

/** A compact definition list of label/value pairs (stats without hero tiles). */
export function StatList({
  items,
  className,
}: {
  items: { label: string; value: React.ReactNode; hint?: React.ReactNode }[];
  className?: string;
}) {
  return (
    <dl className={cn("divide-y divide-line", className)}>
      {items.map((it) => (
        <div key={it.label} className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2">
          <dt className="text-sm text-ink-2">{it.label}</dt>
          <dd className="tnum text-right font-semibold">
            {it.value}
            {it.hint ? <span className="ml-2 text-xs font-normal text-ink-3">{it.hint}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Debounce a fast-changing value (server-side search inputs). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Scroll container for wide tables: the table keeps its width and scrolls horizontally. */
export function TableFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden border border-line bg-surface", className)}>
      {children}
    </div>
  );
}

export const thead = "border-b border-line bg-surface-2 text-xs";
