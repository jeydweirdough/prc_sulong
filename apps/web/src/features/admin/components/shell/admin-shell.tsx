"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronRight, LogOut, Menu, ShieldAlert } from "lucide-react";
import { useSession, useSignOut } from "@/features/auth/api/session";
import { useLinkGuard, confirmLeave } from "@/features/admin/hooks/use-unsaved-changes";
import { Wordmark } from "@/shared/components/wordmark";
import { ConnectivityStrip } from "@/shared/components/connectivity-strip";
import { Button } from "@/shared/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger, SheetDescription } from "@/shared/ui/sheet";
import { Skeleton } from "@/shared/ui/skeleton";
import { ErrorState } from "@/shared/ui/states";
import { ACTIONS, ADMIN_FEEDBACK, ADMIN_TERMS, ERRORS, INDEPENDENCE_STATEMENT } from "@/shared/content";
import { cn } from "@/shared/lib/utils";
import { ADMIN_NAV, activeAdminHref, adminCrumbs } from "./admin-nav";

function NavGroups({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = activeAdminHref(pathname);
  return (
    <div className="flex flex-col gap-4">
      {ADMIN_NAV.map((group, gi) => {
        const headingId = group.label ? `admin-nav-${gi}` : undefined;
        return (
          <div key={group.label ?? "top"} role={group.label ? "group" : undefined} aria-labelledby={headingId}>
            {group.label ? (
              <p id={headingId} className="mb-1 px-3 text-xs font-semibold text-ink-3">
                {group.label}
              </p>
            ) : null}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const isActive = item.href === active;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "motion-state flex min-h-11 items-center gap-3 px-3 text-[0.9375rem] text-ink-2 hover:bg-surface-2 hover:text-ink",
                        isActive && "bg-primary-soft font-bold text-primary hover:bg-primary-soft hover:text-primary",
                      )}
                    >
                      <Icon aria-hidden className="size-5" strokeWidth={isActive ? 2.5 : 2} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function Breadcrumbs() {
  const pathname = usePathname();
  const crumbs = adminCrumbs(pathname);
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1">
              {i > 0 ? <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-3" /> : null}
              {c.href && !last ? (
                <Link href={c.href} className="inline-flex min-h-11 items-center truncate text-ink-2 underline-offset-[3px] hover:text-ink hover:underline">
                  {c.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className="truncate font-semibold text-ink">
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function AccountMenu() {
  const { data: user } = useSession();
  const signOut = useSignOut();
  const router = useRouter();
  return (
    <div className="flex items-center gap-2">
      <Link
        href="/admin/account"
        title={user?.email}
        className="hidden min-h-11 items-center px-2 text-sm text-ink-2 underline-offset-[3px] hover:text-ink hover:underline md:inline-flex"
      >
        <span className="sr-only">{ADMIN_TERMS.account}: </span>
        {user?.display_name}
      </Link>
      <Button
        variant="ghost"
        size="md"
        loading={signOut.isPending}
        onClick={() => {
          if (!confirmLeave()) return;
          signOut.mutate(undefined, { onSettled: () => router.replace("/sign-in") });
        }}
      >
        {!signOut.isPending ? <LogOut aria-hidden /> : null}
        <span className="hidden sm:inline">{ACTIONS.signOut}</span>
        <span className="sr-only sm:hidden">{ACTIONS.signOut}</span>
      </Button>
    </div>
  );
}

/**
 * Admin shell. From 1024 px: a 248 px sidebar with the four IA groups. Below: a top
 * bar with a menu button that opens the same navigation in a sheet.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  useLinkGuard();
  return (
    <div className="flex min-h-dvh bg-bg">
      <a
        href="#main"
        className="sr-only z-50 bg-primary px-4 py-2 text-primary-ink focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <div className="hidden w-62 shrink-0 border-r border-line bg-surface lg:block">
      <aside className="sticky top-0 flex h-dvh flex-col overflow-y-auto px-3 py-4">
        <Link href="/admin" className="mb-4 flex min-h-11 items-center gap-2 px-3">
          <Wordmark />
          <span className="text-xs font-semibold text-ink-3">Admin</span>
        </Link>
        <nav aria-label="Admin">
          <NavGroups />
        </nav>
        <p className="mt-auto px-3 pt-6 text-xs text-ink-3">{INDEPENDENCE_STATEMENT}</p>
      </aside>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-2 md:px-4 xl:h-16 xl:px-6">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent
              closeLabel="Close menu"
              className="motion-fade inset-x-auto top-0 bottom-0 left-0 max-h-none w-[min(300px,85vw)] overflow-y-auto border-t-0 border-r p-4 xl:right-auto xl:left-0 xl:border-l-0"
            >
              <SheetTitle>{ADMIN_TERMS.portal}</SheetTitle>
              <SheetDescription className="sr-only">Admin navigation</SheetDescription>
              <nav aria-label="Admin">
                <NavGroups onNavigate={() => setMenuOpen(false)} />
              </nav>
            </SheetContent>
          </Sheet>
          <Breadcrumbs />
          <span className="flex-1" />
          <AccountMenu />
        </header>
        <ConnectivityStrip />
        <main id="main" tabIndex={-1} className="w-full flex-1 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}

/** Guards /admin to role admin. Signed-out users go to sign-in; learners see a 403 page. */
export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { data: user, isPending, isError, error, refetch, isRefetching } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const signedOut = !isPending && !isError && !user;

  React.useEffect(() => {
    if (signedOut) router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, router, pathname]);

  if (isError && !user) {
    return (
      <div className="mx-auto max-w-md p-6">
        <ErrorState message={ERRORS.network} error={error} onRetry={() => refetch()} retrying={isRefetching} />
      </div>
    );
  }
  if (isPending || signedOut) {
    return (
      <div className="mx-auto flex max-w-[960px] flex-col gap-4 p-6" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-7 w-1/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (user && user.role !== "admin") return <Forbidden />;
  return <>{children}</>;
}

export function Forbidden() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-5">
      <Wordmark />
      <p className="flex items-center gap-2 text-sm font-semibold text-danger">
        <ShieldAlert aria-hidden className="size-5" /> 403 · No access
      </p>
      <h1 className="text-2xl font-bold text-balance">{ADMIN_TERMS.portal}</h1>
      <p className="text-ink-2">{ADMIN_FEEDBACK.forbidden}</p>
      <div>
        <Button asChild variant="primary">
          <Link href="/home">{ACTIONS.backToHome}</Link>
        </Button>
      </div>
    </main>
  );
}
