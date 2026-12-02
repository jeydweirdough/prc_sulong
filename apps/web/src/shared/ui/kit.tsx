import * as React from "react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/shared/lib/utils";
import { Skeleton } from "@/shared/ui/skeleton";

/**
 * The one soft-green kit every learner screen draws from, so screens stay consistent:
 * section heads with "See All", small green pill actions (36 px face, 44 px hit area),
 * thumbnail row cards, carousels, avatar initials, tiles, rounded bars, stat chips and pills.
 */

export function SectionHead({
  id,
  title,
  meta,
  href,
  linkLabel = "See All",
  linkAriaLabel,
  as: H = "h2",
  className,
}: {
  id?: string;
  title: React.ReactNode;
  meta?: React.ReactNode;
  href?: string;
  linkLabel?: string;
  linkAriaLabel?: string;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={cn("mb-2 flex min-h-11 items-center gap-2", className)}>
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
        <H id={id} className="text-lg leading-tight font-semibold">
          {title}
        </H>
        {meta ? <span className="tnum text-xs text-ink-3">{meta}</span> : null}
      </div>
      {href ? (
        <Link
          href={href}
          aria-label={linkAriaLabel}
          className="-mr-2 inline-flex min-h-11 shrink-0 items-center px-2 text-sm font-semibold text-primary no-underline hover:underline"
        >
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}

const pillFace =
  "motion-state inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap [&_svg]:size-4";
const pillHit = "group inline-flex min-h-11 shrink-0 items-center justify-center no-underline";

/** The pill face on its own, for a pill drawn inside a larger link (e.g. a whole-card link with a "Choose" pill). */
export function pillFaceClass(tone: "primary" | "soft" = "primary") {
  return cn(
    pillFace,
    tone === "primary"
      ? "bg-cta text-cta-ink group-hover:bg-cta-deep"
      : "bg-primary-soft text-primary group-hover:bg-primary group-hover:text-primary-ink",
  );
}

/** Small green action (the kit's "Book" button): 32 px pill inside a 44 px hit area. */
export function PillLink({
  href,
  children,
  className,
  tone = "primary",
  ...props
}: Omit<React.ComponentProps<typeof Link>, "href"> & { href: string; tone?: "primary" | "soft" }) {
  return (
    <Link href={href} className={cn(pillHit, className)} {...props}>
      <span
        className={cn(
          pillFace,
          tone === "primary"
            ? "bg-cta text-cta-ink group-hover:bg-cta-deep"
            : "bg-primary-soft text-primary group-hover:bg-primary group-hover:text-primary-ink",
        )}
      >
        {children}
      </span>
    </Link>
  );
}

/**
 * Pill-shaped button. With `disabledReasonId` it is aria-disabled and stays focusable,
 * so the reason is announced (same contract as shared/ui Button).
 */
export function PillButton({
  children,
  className,
  disabledReasonId,
  onClick,
  tone = "primary",
  "aria-describedby": describedBy,
  ...props
}: React.ComponentProps<"button"> & { disabledReasonId?: string; tone?: "primary" | "soft" }) {
  const off = Boolean(disabledReasonId);
  return (
    <button
      type="button"
      aria-disabled={off || undefined}
      aria-describedby={cn(describedBy, disabledReasonId) || undefined}
      onClick={(e) => {
        if (off) return e.preventDefault();
        onClick?.(e);
      }}
      className={cn(pillHit, className)}
      {...props}
    >
      <span
        className={cn(
          pillFace,
          off
            ? "bg-surface-2 text-ink-3"
            : tone === "primary"
              ? "bg-cta text-cta-ink group-hover:bg-cta-deep"
              : "bg-primary-soft text-primary group-hover:bg-primary group-hover:text-primary-ink",
        )}
      >
        {children}
      </span>
    </button>
  );
}

/** A row card: square thumbnail, title, meta lines and an action on the right. */
export function ThumbRow({
  thumb,
  title,
  children,
  aside,
  className,
  muted = false,
}: {
  thumb: React.ReactNode;
  title: React.ReactNode;
  /** Meta lines under the title. */
  children?: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
  muted?: boolean;
}) {
  return (
    <div className={cn("card flex min-h-[80px] items-center gap-3 p-3", className)}>
      {thumb}
      <div className={cn("min-w-0 flex-1", muted && "text-ink-3")}>
        <div className={cn("text-[0.9375rem] leading-snug font-semibold", muted && "text-ink-3")}>{title}</div>
        {children}
      </div>
      {aside ? <div className="flex shrink-0 flex-col items-end gap-0.5 self-center">{aside}</div> : null}
    </div>
  );
}

/** A meta line under a row title. */
export function MetaLine({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-2 [&_svg]:size-3.5 [&_svg]:shrink-0", className)}>{children}</p>;
}

/** Horizontal snap row on phones; a grid from md up. Children should be <li>. */
export function Carousel({
  className,
  cols = 3,
  ...props
}: React.ComponentProps<"ul"> & { cols?: 2 | 3 | 4 }) {
  return (
    <ul
      className={cn(
        "carousel md:mx-0 md:grid md:overflow-visible md:px-0 md:pb-0",
        cols === 2 ? "md:grid-cols-2" : cols === 3 ? "md:grid-cols-3" : "md:grid-cols-3 xl:grid-cols-4",
        className,
      )}
      {...props}
    />
  );
}

/** The green avatar circle with the learner's initial. */
export function AvatarInitial({ name, className }: { name: string; className?: string }) {
  const initial = (name.trim()[0] ?? "?").toUpperCase();
  return (
    <span
      aria-hidden
      className={cn("grid size-11 shrink-0 place-items-center bg-primary text-lg font-semibold text-primary-ink", className)}
    >
      {initial}
    </span>
  );
}

/** Skeletons matching ThumbRow geometry. */
export function RowSkeletons({ n = 3 }: { n?: number }) {
  return (
    <div aria-hidden className="flex flex-col gap-2.5">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="card flex min-h-[80px] items-center gap-3 p-3">
          <Skeleton className="size-14" />
          <span className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </span>
          <Skeleton className="h-9 w-16" />
        </div>
      ))}
    </div>
  );
}

/**
 * Small green pill button: 36 px visually, with an invisible hit area that reaches 44 px.
 * Use on links (`className={smallButton()}`) or on `<Button className={smallButton()}>`.
 */
export function smallButton(tone: "primary" | "soft" = "primary") {
  return cn(
    "relative inline-flex h-9 min-h-0 shrink-0 items-center justify-center gap-1.5 rounded-full border-0 px-4 text-xs font-semibold whitespace-nowrap no-underline",
    "after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] [&_svg]:size-4",
    tone === "primary"
      ? "bg-cta text-cta-ink hover:bg-cta-deep"
      : "bg-primary-soft text-primary hover:bg-primary-soft/70",
    "aria-disabled:bg-surface-2 aria-disabled:text-ink-3 disabled:bg-surface-2 disabled:text-ink-3",
  );
}

/** Rounded thumbnail tile: an icon or an initial on a soft ground, like the kit's list thumbnails. */
export function Tile({
  icon: Icon,
  children,
  tone = "primary",
  size = "md",
  round = false,
  className,
}: {
  icon?: LucideIcon;
  children?: React.ReactNode;
  tone?: "primary" | "warning" | "neutral" | "solid";
  size?: "sm" | "md" | "lg";
  round?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid shrink-0 place-items-center font-semibold",
        round ? "rounded-full" : "rounded-2xl",
        size === "sm" ? "size-9 text-sm [&_svg]:size-[18px]" : size === "lg" ? "size-14 text-lg [&_svg]:size-6" : "size-12 text-base [&_svg]:size-5",
        tone === "primary" && "bg-primary-soft text-primary",
        tone === "warning" && "bg-warning-soft text-warning",
        tone === "neutral" && "bg-surface-2 text-ink-3",
        tone === "solid" && "bg-primary text-primary-ink",
        className,
      )}
    >
      {Icon ? <Icon strokeWidth={2.2} /> : children}
    </span>
  );
}

const segTone = {
  success: "bg-success-fill",
  warning: "bg-warning-fill",
  primary: "bg-primary-fill",
} as const;

/**
 * Rounded bar, optionally in segments (correct / missed). Presentational: state the figures in text
 * nearby, or pass `label` for an accessible name. `marker` draws a rounded tick at 0–100.
 */
export function SoftBar({
  segments,
  max,
  marker,
  label,
  size = "md",
  className,
}: {
  segments: { value: number; tone: keyof typeof segTone }[];
  max: number;
  marker?: number;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": true as const };
  return (
    <div {...a11y} className={cn("relative w-full", className)}>
      <div className={cn("flex w-full gap-px overflow-hidden rounded-full bg-surface-2", size === "sm" ? "h-1.5" : "h-2.5")}>
        {segments.map((s, i) =>
          s.value > 0 && max > 0 ? (
            <span
              key={i}
              className={cn("h-full", segTone[s.tone])}
              style={{ width: `${Math.min(100, (s.value / max) * 100)}%` }}
            />
          ) : null,
        )}
      </div>
      {marker != null ? (
        <span
          aria-hidden
          className="absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 rounded-full bg-ink ring-2 ring-surface"
          style={{ left: `${marker}%` }}
        />
      ) : null}
    </div>
  );
}

/** A small stat card: icon circle, grey caption, bold figure. Laid out two-up on phones. */
export function StatChip({
  icon,
  label,
  value,
  note,
  className,
}: {
  icon: LucideIcon;
  label: React.ReactNode;
  value: React.ReactNode;
  note?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-2 rounded-2xl bg-surface-2 p-3", className)}>
      <Tile icon={icon} size="sm" round className="size-8 bg-surface [&_svg]:size-4" />
      <dl className="flex min-w-0 flex-col">
        <dt className="order-2 text-xs text-ink-3">{label}</dt>
        <dd className="tnum order-1 text-lg leading-tight font-semibold text-ink">{value}</dd>
        {note ? <dd className="order-3 text-xs text-ink-3">{note}</dd> : null}
      </dl>
    </div>
  );
}

/** Score or figure pill for list rows. */
export function Pill({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "primary" | "warning"; className?: string }) {
  return (
    <span
      className={cn(
        "tnum inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tone === "neutral" && "bg-surface-2 text-ink-2",
        tone === "primary" && "bg-primary-soft text-primary",
        tone === "warning" && "bg-warning-soft text-warning",
        className,
      )}
    >
      {children}
    </span>
  );
}
