"use client";

import * as React from "react";
import { Switch as SwitchPrimitive } from "radix-ui";
import { cn } from "@/shared/lib/utils";

/** Switch with a 44 px hit area. State is also stated in text by the caller ("On" / "Off"). */
export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "group relative inline-flex h-11 w-14 shrink-0 items-center justify-center disabled:cursor-not-allowed",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className="motion-state h-7 w-12 rounded-full border-[1.5px] border-ink-3 bg-surface-2 group-data-[state=checked]:border-cta group-data-[state=checked]:bg-cta/25"
      />
      <SwitchPrimitive.Thumb className="motion-state pointer-events-none absolute left-2.5 size-[18px] rounded-full bg-ink-3 group-data-[state=checked]:translate-x-[18px] group-data-[state=checked]:bg-cta-deep" />
    </SwitchPrimitive.Root>
  );
}
