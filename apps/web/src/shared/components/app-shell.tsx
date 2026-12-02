"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bell, ChevronLeft, ChevronRight, LogOut, Menu } from "lucide-react";
import type { NotificationItem, Page } from "@sulong/contracts";
import { api } from "@/shared/lib/api";
import { qk } from "@/shared/lib/query";
import { cn } from "@/shared/lib/utils";
import { ACTIONS, TERMS } from "@/shared/content";
import { useSignOut } from "@/features/auth/api/session";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/shared/ui/sheet";
import {
  activeNav,
  LEARNER_NAV,
  MORE_NAV,
  routeMeta,
  type NavItem,
} from "./nav-config";
import { Wordmark } from "./wordmark";
import { ConnectivityStrip } from "./connectivity-strip";
import { ExamInProgressStrip } from "./exam-strip";

export function useUnreadCount() {
  const { data } = useQuery({
    queryKey: qk.notifications,
    queryFn: ({ signal }) =>
      api.get<Page<NotificationItem>>("/me/notifications", {
        signal,
        query: { limit: 25 },
      }),
    staleTime: 60_000,
  });
  return data?.items.filter((n) => !n.read).length ?? 0;
}

/** Tablet rail and desktop sidebar links on the teal cover: rounded items, the active one in sun orange. */
function NavLinks({ items, current }: { items: NavItem[]; current?: NavItem }) {
  return (
    <>
      {items.map((item) => {
        const active = current?.href === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className="motion-state relative mx-2 flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-2xs font-semibold text-board-ink/75 hover:bg-white/10 hover:text-board-ink aria-[current=page]:bg-cta aria-[current=page]:text-cta-ink xl:mx-3 xl:min-h-11 xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-sm"
          >
            <Icon
              aria-hidden
              className="size-5"
              strokeWidth={active ? 2.25 : 1.75}
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </>
  );
}

/** Phone "More" sheet: grouped links for everything the bottom bar can't hold, plus Sign Out. */
function MoreSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const unread = useUnreadCount();
  const signOut = useSignOut();
  const close = () => onOpenChange(false);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel="Close menu" className="overflow-y-auto">
        <SheetTitle>More</SheetTitle>
        <SheetDescription className="sr-only">
          Everything else you can do in Sulong.
        </SheetDescription>
        {MORE_NAV.map((group) => (
          <section
            key={group.title}
            aria-label={group.title}
            className="flex flex-col gap-1"
          >
            <h3 className="px-1 text-xs font-semibold text-ink-3">
              {group.title}
            </h3>
            <ul className="overflow-hidden rounded-section bg-surface-2">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                const badge =
                  item.href === "/home/notifications" && unread ? unread : null;
                return (
                  <li
                    key={item.href}
                    className="border-b border-line last:border-b-0"
                  >
                    <Link
                      href={item.href}
                      onClick={close}
                      aria-current={active ? "page" : undefined}
                      className="motion-state flex min-h-12 items-center gap-3 px-3 text-[0.9375rem] font-medium text-ink no-underline hover:bg-surface aria-[current=page]:font-bold"
                    >
                      <Icon
                        aria-hidden
                        className="size-5 text-ink-3"
                        strokeWidth={1.75}
                      />
                      <span className="flex-1">{item.label}</span>
                      {badge ? (
                        <span className="grid min-w-6 place-items-center rounded-full bg-danger px-1.5 text-xs font-bold text-white">
                          {badge}
                          <span className="sr-only"> unread</span>
                        </span>
                      ) : null}
                      <ChevronRight aria-hidden className="size-4 text-ink-3" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <button
          type="button"
          disabled={signOut.isPending}
          onClick={() =>
            signOut.mutate(undefined, {
              onSettled: () => router.replace("/sign-in"),
            })
          }
          className="motion-state flex min-h-12 items-center gap-3 rounded-section bg-surface-2 px-3 text-[0.9375rem] font-semibold text-danger hover:bg-danger-soft disabled:opacity-60"
        >
          <LogOut aria-hidden className="size-5" />
          {ACTIONS.signOut}
        </button>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Mobile bottom bar: icon-only tabs on white, a small dot under the active tab,
 * a raised orange Exams button (clipboard icon) in the centre (/exams), and a More (menu) button
 * last that opens the More sheet.
 */
function BottomNav({ current }: { current?: NavItem }) {
  const center = LEARNER_NAV.find((i) => i.href === "/exams");
  const side = LEARNER_NAV.filter((i) => i !== center && i.bottom !== false);
  const left = side.slice(0, 2);
  const right = side.slice(2, 3);
  const [moreOpen, setMoreOpen] = React.useState(false);
  // Anything not on the bar itself (Profile, Rewards, ...) lights up More.
  const moreActive = !current || current.bottom === false;

  const tab = (item: NavItem) => {
    const active = current?.href === item.href;
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        aria-label={item.label}
        className={cn(
          "motion-state relative flex min-h-11 flex-col items-center justify-center gap-1 text-ink-3/60 hover:text-ink-3",
          active && "text-ink-3",
        )}
      >
        <Icon
          aria-hidden
          className="size-6"
          strokeWidth={active ? 2.25 : 1.75}
        />
        <span
          aria-hidden
          className={cn(
            "size-1 rounded-full bg-ink-3",
            active ? "opacity-100" : "opacity-0",
          )}
        />
      </Link>
    );
  };

  const centerActive = center && current?.href === center.href;

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 grid h-[calc(64px+env(safe-area-inset-bottom))] grid-cols-5 items-center bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_12px_rgba(0,0,0,0.06)] md:hidden"
    >
      {left.map(tab)}
      {center ? (
        <div className="flex justify-center">
          <Link
            href={center.href}
            aria-current={centerActive ? "page" : undefined}
            aria-label={center.label}
            className="motion-state grid size-14 -translate-y-1 place-items-center rounded-full bg-sun text-white shadow-[0_4px_12px_rgba(249,181,107,0.55)] hover:bg-sun-deep active:scale-95"
          >
            <center.icon aria-hidden className="size-7" strokeWidth={2.25} />
          </Link>
        </div>
      ) : null}
      {right.map(tab)}
      <button
        type="button"
        onClick={() => setMoreOpen(true)}
        aria-label="More"
        aria-haspopup="dialog"
        aria-expanded={moreOpen}
        className={cn(
          "motion-state relative flex min-h-11 flex-col items-center justify-center gap-1 text-ink-3/60 hover:text-ink-3",
          moreActive && "text-ink-3",
        )}
      >
        <Menu
          aria-hidden
          className="size-6"
          strokeWidth={moreActive ? 2.25 : 1.75}
        />
        <span
          aria-hidden
          className={cn(
            "size-1 rounded-full bg-ink-3",
            moreActive ? "opacity-100" : "opacity-0",
          )}
        />
      </button>
      <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} />
    </nav>
  );
}

function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const meta = routeMeta(pathname);
  const unread = useUnreadCount();
  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1)
      router.back();
    else if (meta.parent) router.push(meta.parent);
  };
  return (
    <header
      className={cn(
        "stitched sticky top-0 z-30 flex h-14 items-center gap-1 bg-board pr-1 pl-1 text-board-ink md:h-auto md:min-h-14 md:border-b md:border-line md:bg-surface md:bg-none md:pr-2 md:pl-4 md:text-ink xl:min-h-16 xl:pr-6 xl:pl-8",
        // Home and Calendar draw their own header on phones.
        (pathname === "/home" || pathname === "/calendar") && "hidden md:flex",
      )}
    >
      {meta.parent ? (
        <button
          type="button"
          onClick={goBack}
          className="grid size-11 place-items-center hover:bg-white/11 md:hover:bg-surface-2"
          aria-label="Back"
        >
          <ChevronLeft aria-hidden className="size-5" />
        </button>
      ) : (
        <Link
          href="/home"
          className="flex min-h-11 items-center px-3 md:hidden"
          aria-label="Sulong, Overview"
        >
          <Wordmark onCover />
        </Link>
      )}
      <span
        className={cn(
          "min-w-0 truncate font-label text-[0.9375rem] font-bold md:font-sans md:text-base",
          meta.parent ? "inline" : "hidden md:inline",
        )}
      >
        {meta.title}
      </span>
      <span className="flex-1" />
      <Link
        href="/home/notifications"
        className="relative grid size-11 place-items-center hover:bg-white/11 md:hover:bg-surface-2"
        aria-label={
          unread
            ? `${TERMS.notifications}, ${unread} unread`
            : TERMS.notifications
        }
        aria-current={pathname === "/home/notifications" ? "page" : undefined}
      >
        <Bell aria-hidden className="size-5" strokeWidth={1.75} />
        {unread ? (
          <span
            aria-hidden
            className="absolute top-2.5 right-2.5 size-2.5 border-2 border-board bg-danger md:border-surface"
          />
        ) : null}
      </Link>
    </header>
  );
}

/**
 * Learner AppShell. Below 768 px: bottom navigation. 768–1199 px: 80 px icon rail.
 * From 1200 px: 240 px sidebar. All three render from LEARNER_NAV.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const current = activeNav(pathname);
  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only z-50 bg-primary px-4 py-2 text-primary-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col bg-board py-3 md:flex xl:w-60 xl:py-4">
        <Link
          href="/home"
          className="mb-4 flex min-h-11 items-center justify-center xl:justify-start xl:px-5"
        >
          <Wordmark onCover hideText className="xl:hidden" />
          <Wordmark onCover className="hidden xl:inline-flex" />
        </Link>
        <nav aria-label="Primary" className="flex flex-col gap-1">
          <NavLinks items={LEARNER_NAV} current={current} />
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0">
        <TopBar />
        <ConnectivityStrip />
        <ExamInProgressStrip />
        <main id="main" tabIndex={-1} className="w-full flex-1 outline-none">
          {children}
        </main>
      </div>
      <BottomNav current={current} />
    </div>
  );
}

/** Standard content column: 640 px mobile, 720 px tablet, 1160 px desktop. */
export function Content({
  className,
  children,
  wide = true,
}: {
  className?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className={cn(
        "leaf-in mx-auto flex w-full max-w-[640px] flex-col gap-4 px-4 pt-5 pb-6 md:max-w-[720px] md:px-6 md:pt-7 md:pb-8",
        wide
          ? "xl:max-w-[1160px] xl:gap-5 xl:px-8 xl:pt-8 xl:pb-10"
          : "xl:max-w-[760px]",
        className,
      )}
    >
      {children}
    </div>
  );
}
