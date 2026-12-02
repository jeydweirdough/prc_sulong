import Image from "next/image";
import { cn } from "@/shared/lib/utils";

/** The Sulong logo (torch over an open book). Decorative: the name always sits beside it or in a label. */
export function SulongLogo({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/sulong-logo.png"
      alt=""
      width={256}
      height={256}
      priority
      className={cn("shrink-0 object-contain", className)}
    />
  );
}

/**
 * The Sulong mark: the logo beside the name.
 * `onCover` renders the name in white for the teal header and rail.
 */
export function Wordmark({
  hideText = false,
  onCover = false,
  className,
}: {
  hideText?: boolean;
  onCover?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5",
        onCover ? "text-board-ink" : "text-ink",
        className,
      )}
    >
      <SulongLogo className="size-9" />
      <span
        className={cn(
          "font-label text-[0.9375rem] font-bold",
          !onCover && "brand-text",
          hideText && "sr-only",
        )}
      >
        Sulong
      </span>
    </span>
  );
}

/** Large brand lockup for hero areas: the logo with the bubbly blue name under it. */
export function BrandLockup({
  className,
  size = "lg",
}: {
  className?: string;
  size?: "md" | "lg";
}) {
  return (
    <span className={cn("inline-flex flex-col items-center gap-1", className)}>
      <SulongLogo className={size === "lg" ? "size-28" : "size-20"} />
      <span
        className={cn(
          "brand-text leading-tight",
          size === "lg" ? "text-[2.5rem]" : "text-3xl",
        )}
      >
        Sulong
      </span>
    </span>
  );
}

export function IndependenceFooter({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <p className={cn("text-xs text-balance text-ink-3", className)}>
      {children}
    </p>
  );
}
