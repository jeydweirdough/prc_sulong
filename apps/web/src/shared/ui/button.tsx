import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { Loader2 } from "lucide-react";
import { cn } from "@/shared/lib/utils";

/**
 * Button. Variants: primary (one per screen), secondary, ghost, destructive.
 * Sizes: md (44 px min) and lg (48 px). A disabled button with a reason uses
 * `aria-disabled` and stays focusable; pass `disabledReasonId` so the reason is announced.
 */
export const buttonVariants = cva(
  "motion-state inline-flex shrink-0 items-center justify-center gap-2 press rounded-control border font-semibold whitespace-nowrap select-none [&_svg]:size-5 [&_svg]:shrink-0 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed",
  {
    variants: {
      variant: {
        primary:
          "border-cta bg-cta text-cta-ink hover:border-cta-deep hover:bg-cta-deep aria-disabled:border-line aria-disabled:bg-surface-2 aria-disabled:text-ink-3 disabled:border-line disabled:bg-surface-2 disabled:text-ink-3",
        secondary:
          "border-line bg-surface text-ink shadow-card hover:border-line-strong hover:bg-surface-2 aria-disabled:bg-surface-2 aria-disabled:text-ink-3 aria-disabled:hover:border-line-strong disabled:bg-surface-2 disabled:text-ink-3",
        ghost: "border-transparent bg-transparent text-ink hover:bg-surface-2 aria-disabled:text-ink-3",
        destructive:
          "border-danger/40 bg-surface text-danger hover:border-danger hover:bg-danger hover:text-white aria-disabled:text-ink-3 aria-disabled:hover:bg-surface",
      },
      size: {
        md: "min-h-11 px-[18px] text-base",
        lg: "min-h-12 px-[26px] text-base",
        icon: "size-11 p-0",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export interface ButtonProps extends React.ComponentProps<"button">, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  /** Id of the element that explains why the control is disabled. Makes it aria-disabled, not disabled. */
  disabledReasonId?: string;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabledReasonId,
  children,
  onClick,
  "aria-describedby": describedBy,
  ...props
}: ButtonProps) {
  const softDisabled = Boolean(disabledReasonId);
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      aria-disabled={softDisabled || loading || undefined}
      aria-describedby={cn(describedBy, disabledReasonId) || undefined}
      aria-busy={loading || undefined}
      onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
        if (softDisabled || loading) {
          e.preventDefault();
          return;
        }
        onClick?.(e);
      }}
      {...(!asChild ? { type: props.type ?? "button" } : {})}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <Loader2 aria-hidden className="animate-spin motion-reduce:animate-none" /> : null}
          {children}
        </>
      )}
    </Comp>
  );
}

/** Underlined inline text link style for "View all" style links, padded to a 44 px hit area. */
export const textLinkClass =
  "inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary underline underline-offset-[4px] decoration-1 hover:decoration-2";
