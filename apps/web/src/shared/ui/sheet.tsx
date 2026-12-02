"use client";

import * as React from "react";
import { X } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";
import { cn } from "@/shared/lib/utils";

/** Sheet: bottom sheet on mobile, right side panel from 1200 px (B06, mobile filters). */
export const Sheet = SheetPrimitive.Root;
export const SheetTrigger = SheetPrimitive.Trigger;
export const SheetClose = SheetPrimitive.Close;

export function SheetContent({
  className,
  children,
  closeLabel = "Close",
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & { closeLabel?: string }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="motion-fade fixed inset-0 z-50 bg-ink/40 backdrop-blur-sm" />
      <SheetPrimitive.Content
        className={cn(
          "motion-sheet fixed z-50 flex flex-col gap-3 rounded-t-sheet border-line bg-surface text-ink shadow-[var(--elevation)] outline-none",
          "inset-x-0 bottom-0 max-h-[85dvh] border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]",
          "xl:inset-x-auto xl:top-0 xl:right-0 xl:bottom-0 xl:max-h-none xl:w-[380px] xl:rounded-none xl:border-t-0 xl:border-l xl:p-5",
          className,
        )}
        {...props}
      >
        {children}
        <SheetPrimitive.Close
          className="absolute top-2 right-2 grid size-11 place-items-center rounded-full text-ink-2 hover:bg-surface-2"
          aria-label={closeLabel}
        >
          <X aria-hidden className="size-5" />
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

export function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return <SheetPrimitive.Title className={cn("pr-12 text-xl font-bold", className)} {...props} />;
}

export function SheetDescription({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return <SheetPrimitive.Description className={cn("text-sm text-ink-2", className)} {...props} />;
}
