"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { z } from "zod";
import { ADMIN_TERMS } from "@/shared/content";
import { cn } from "@/shared/lib/utils";

const REWARD_TABS = [
  { href: "/admin/rewards", label: ADMIN_TERMS.rewards },
  { href: "/admin/rewards/xp", label: "XP" },
  { href: "/admin/rewards/ranks", label: ADMIN_TERMS.ranks },
  { href: "/admin/rewards/levels", label: ADMIN_TERMS.levels },
  { href: "/admin/rewards/leaderboard", label: ADMIN_TERMS.leaderboard },
];

/** Route-based tabs for the Rewards area (C18 with C14, C15, Levels and C19). */
export function RewardsTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Rewards configuration">
      <ul className="flex max-w-full gap-1 overflow-x-auto border border-line bg-surface-2 p-1 md:inline-flex md:flex-wrap">
        {REWARD_TABS.map((t) => {
          const active = pathname === t.href;
          return (
            <li key={t.href} className="shrink-0">
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "motion-state inline-flex min-h-11 items-center border border-transparent px-4 text-sm whitespace-nowrap font-semibold text-ink-2 hover:text-ink",
                  active && "border-line bg-surface font-bold text-ink",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Zod issues as `{ field: message }` (first message per top-level path). */
export function zodFields(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Parses a whole-number input. Empty string → null. */
export function intOrNull(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : NaN;
}
