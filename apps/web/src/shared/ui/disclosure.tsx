"use client";

import * as React from "react";
import { Collapsible } from "radix-ui";
import { ChevronDown, MoreVertical } from "lucide-react";
import { cn } from "@/shared/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";

/**
 * Progressive disclosure, the shared way. Screens show the essentials and keep the rest one tap
 * away, using these pieces only (never a hand-rolled toggle):
 * - CollapsibleSection: a whole card that opens/closes (secondary sections, admin detail blocks).
 * - ShowMore: the first few items of a list, then "Show all (N)".
 * - Details: an inline "Show details" toggle for a small block (explanations, notes, legends).
 * - MoreActions: a ⋮ menu for secondary/destructive actions, keeping one primary action visible.
 */

function useRememberedOpen(key: string | undefined, fallback: boolean) {
  const [open, setOpen] = React.useState(fallback);
  React.useEffect(() => {
    if (!key) return;
    try {
      const v = localStorage.getItem(`sulong.open.${key}`);
      // Restoring a saved preference after mount (localStorage is client-only).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v === "1" || v === "0") setOpen(v === "1");
    } catch {
      /* storage blocked */
    }
  }, [key]);
  const set = React.useCallback(
    (next: boolean) => {
      setOpen(next);
      if (!key) return;
      try {
        localStorage.setItem(`sulong.open.${key}`, next ? "1" : "0");
      } catch {
        /* storage blocked */
      }
    },
    [key],
  );
  return [open, set] as const;
}

/**
 * A Section card whose header toggles its body. `summary` is shown under the title while closed
 * (e.g. "3 goals · 1 done"), so the closed card still says what's inside. `rememberKey` keeps the
 * learner's choice on this device.
 */
export function CollapsibleSection({
  title,
  summary,
  meta,
  defaultOpen = false,
  rememberKey,
  headingLevel = "h2",
  className,
  bodyClassName,
  children,
}: {
  title: React.ReactNode;
  summary?: React.ReactNode;
  meta?: React.ReactNode;
  defaultOpen?: boolean;
  rememberKey?: string;
  headingLevel?: "h2" | "h3";
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useRememberedOpen(rememberKey, defaultOpen);
  const H = headingLevel;
  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} asChild>
      <section
        className={cn("rounded-section bg-surface shadow-card", className)}
      >
        <H className="m-0">
          <Collapsible.Trigger className="motion-state flex min-h-14 w-full items-center gap-3 rounded-section px-4 py-3 text-left hover:bg-surface-2/60 md:px-5">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-lg leading-tight font-bold text-ink">
                  {title}
                </span>
                {meta ? (
                  <span className="tnum text-xs font-normal text-ink-3">
                    {meta}
                  </span>
                ) : null}
              </span>
              {summary && !open ? (
                <span className="mt-0.5 truncate text-sm font-normal text-ink-3">
                  {summary}
                </span>
              ) : null}
            </span>
            <ChevronDown
              aria-hidden
              className={cn(
                "size-5 shrink-0 text-ink-3 transition-transform motion-reduce:transition-none",
                open && "rotate-180",
              )}
            />
          </Collapsible.Trigger>
        </H>
        <Collapsible.Content
          className={cn("px-4 pb-4 md:px-5 md:pb-5", bodyClassName)}
        >
          {children}
        </Collapsible.Content>
      </section>
    </Collapsible.Root>
  );
}

/** Show the first `initial` items, then a "Show all (N)" / "Show less" button. */
export function ShowMore<T>({
  items,
  initial = 3,
  render,
  label = "Show all",
  className,
  as: Tag = "ul",
}: {
  items: T[];
  initial?: number;
  render: (item: T, index: number) => React.ReactNode;
  label?: string;
  className?: string;
  as?: "ul" | "div";
}) {
  const [all, setAll] = React.useState(false);
  const shown = all ? items : items.slice(0, initial);
  const hidden = items.length - initial;
  return (
    <>
      <Tag className={className}>{shown.map(render)}</Tag>
      {hidden > 0 ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="motion-state mt-1 inline-flex min-h-11 items-center gap-1 self-start rounded-control px-2 text-sm font-semibold text-primary hover:bg-surface-2"
        >
          {all ? "Show less" : `${label} (${items.length})`}
          <ChevronDown
            aria-hidden
            className={cn(
              "size-4 transition-transform motion-reduce:transition-none",
              all && "rotate-180",
            )}
          />
        </button>
      ) : null}
    </>
  );
}

/** Inline toggle for a small block: "Show details" ▸ content. */
export function Details({
  label = "Show details",
  openLabel = "Hide details",
  defaultOpen = false,
  className,
  children,
}: {
  label?: string;
  openLabel?: string;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <Collapsible.Root
      open={open}
      onOpenChange={setOpen}
      className={cn("flex flex-col", className)}
    >
      <Collapsible.Trigger className="motion-state inline-flex min-h-11 items-center gap-1 self-start rounded-control px-2 -ml-2 text-sm font-semibold text-primary hover:bg-surface-2">
        {open ? openLabel : label}
        <ChevronDown
          aria-hidden
          className={cn(
            "size-4 transition-transform motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </Collapsible.Trigger>
      <Collapsible.Content className="pt-1">{children}</Collapsible.Content>
    </Collapsible.Root>
  );
}

export interface MoreAction {
  label: string;
  onSelect: () => void;
  icon?: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  tone?: "default" | "danger";
  disabled?: boolean;
  /** Draw a separator above this item (e.g. before destructive actions). */
  separated?: boolean;
}

/** ⋮ button with secondary actions. Keep the one primary action as a visible button next to it. */
export function MoreActions({
  actions,
  label = "More actions",
  className,
}: {
  actions: MoreAction[];
  label?: string;
  className?: string;
}) {
  if (!actions.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label}
        className={cn(
          "motion-state grid size-11 shrink-0 place-items-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink",
          className,
        )}
      >
        <MoreVertical aria-hidden className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {actions.map((a) => (
          <React.Fragment key={a.label}>
            {a.separated ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem
              tone={a.tone}
              disabled={a.disabled}
              onSelect={a.onSelect}
            >
              {a.icon ? <a.icon aria-hidden /> : null}
              {a.label}
            </DropdownMenuItem>
          </React.Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
