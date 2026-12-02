import * as React from "react";
import Link from "next/link";
import { cn } from "@/shared/lib/utils";

/** One surface level. Never nest a Section inside a Section. */
export function Section({
  className,
  emphasis = false,
  busy,
  children,
  ...props
}: React.ComponentProps<"section"> & { emphasis?: boolean; busy?: boolean }) {
  return (
    <section
      aria-busy={busy || undefined}
      className={cn(
        "rounded-section bg-surface p-4 shadow-card md:p-5",
        emphasis && "bg-peach",
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}

/** Heading (1–4 words), optional meta and an optional "View all" style link. No eyebrows. */
export function SectionHeader({
  id,
  title,
  meta,
  action,
  as: H = "h2",
  className,
}: {
  id?: string;
  title: React.ReactNode;
  meta?: React.ReactNode;
  action?: { href: string; label: string; ariaLabel?: string };
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <div className={cn("mb-3 flex min-h-11 flex-wrap items-center gap-x-2 gap-y-0", className)}>
      <H id={id} className="text-xl leading-tight font-bold">
        {title}
      </H>
      {meta ? <span className="tnum text-xs text-ink-3">{meta}</span> : null}
      {action ? (
        <Link href={action.href} aria-label={action.ariaLabel} className="-mr-2 ml-auto inline-flex min-h-11 items-center px-2 text-sm font-semibold text-primary no-underline hover:underline">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

/** Screen heading: the page's single h1 plus the screen's one motivational line. */
export function PageHeader({
  title,
  message,
  children,
  className,
}: {
  title: React.ReactNode;
  message?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <h1 className="text-3xl leading-tight font-bold tracking-[-0.018em]">{title}</h1>
      {message ? <p className="text-ink-2">{message}</p> : null}
      {children}
    </div>
  );
}

/** Divided list used inside sections. */
export function List({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("divide-y divide-line", className)} {...props} />;
}
