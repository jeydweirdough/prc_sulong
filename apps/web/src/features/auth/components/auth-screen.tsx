import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { SuccessIllustration } from "@/shared/illustrations";
import { BrandLockup, Wordmark } from "@/shared/components/wordmark";
import { INDEPENDENCE_STATEMENT } from "@/shared/content";
import { cn } from "@/shared/lib/utils";

/** The small PRC independence note at the foot of public screens. */
export function IndependenceNote({ className }: { className?: string }) {
  return (
    <p className={cn("text-center text-xs text-balance text-ink-3", className)}>
      {INDEPENDENCE_STATEMENT}
    </p>
  );
}

function TopBar({ back }: { back?: { href: string; label: string } }) {
  return (
    <div className="flex min-h-14 items-center px-3 pt-2">
      {back ? (
        <Link
          href={back.href}
          aria-label={back.label}
          className="motion-state grid size-11 place-items-center text-ink hover:bg-surface-2"
        >
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
      ) : (
        <Link
          href="/"
          aria-label="Sulong home"
          className="inline-flex min-h-11 items-center px-3"
        >
          <Wordmark className="[&>span:last-child]:text-base" />
        </Link>
      )}
    </div>
  );
}

/**
 * Simple screen (Forgot Password, Change New Password, Verify Email): a title, a grey subtitle,
 * then the fields and a full-width green button.
 */
export function SimpleScreen({
  title,
  subtitle,
  back,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  back?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <TopBar back={back} />
      <div className="flex flex-1 flex-col gap-7 px-6 pt-4 pb-8">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[1.625rem] leading-tight font-bold tracking-[-0.015em]">
            {title}
          </h1>
          {subtitle ? <p className="text-sm text-ink-3">{subtitle}</p> : null}
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Reusable success screen: green check-in-circle illustration, title, one line, a button,
 * and optional extra content (e.g. "Can't get email? Resubmit").
 */
export function SuccessScreen({
  title = "Success",
  body,
  action,
  children,
}: {
  title?: string;
  body: React.ReactNode;
  action: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col px-6 pt-12 pb-8">
      <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
        <SuccessIllustration className="mb-4 w-full max-w-[260px]" />
        <div role="status" className="flex flex-col gap-2">
          <h1 className="text-[1.625rem] leading-tight font-bold tracking-[-0.015em]">
            {title}
          </h1>
          <p className="mx-auto max-w-[30ch] text-sm text-ink-3">{body}</p>
        </div>
        {children}
      </div>
      <div className="mt-8 flex flex-col gap-2">{action}</div>
    </div>
  );
}

type AuthTab = "sign-up" | "sign-in";

const TABS: { key: AuthTab; href: string; label: string }[] = [
  { key: "sign-up", href: "/sign-up", label: "Create Account" },
  { key: "sign-in", href: "/sign-in", label: "Login" },
];

/**
 * Tabbed auth (Sign Up / Sign In share one look): the logo and bubbly name on a soft hero, then a white sheet
 * with a rounded top overlapping it. The tabs are links, so each form keeps its own URL.
 */
export function TabbedAuth({
  active,
  title,
  subtitle,
  children,
}: {
  active: AuthTab;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col bg-primary-soft">
      <div className="relative flex h-[232px] shrink-0 items-center justify-center pb-6">
        <Link href="/welcome" aria-label="Sulong home" className="no-underline">
          <BrandLockup />
        </Link>
      </div>
      <div className="relative z-10 -mt-7 flex flex-1 flex-col bg-surface px-6 pt-3 pb-8">
        <nav aria-label="Account" className="mb-6">
          <ul className="flex border-b border-line">
            {TABS.map((t) => {
              const current = t.key === active;
              return (
                <li key={t.key} className="flex-1">
                  <Link
                    href={t.href}
                    replace
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "motion-state -mb-px flex min-h-12 items-center justify-center border-b-[3px] px-2 text-[0.9375rem]",
                      current
                        ? "border-primary-fill font-bold text-ink"
                        : "border-transparent font-medium text-ink-3 hover:text-ink",
                    )}
                  >
                    {t.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mb-5 flex flex-col gap-1">
          <h1 className="text-[1.375rem] leading-tight font-bold tracking-[-0.012em]">
            {title}
          </h1>
          <p className="text-sm text-ink-3">{subtitle}</p>
        </div>
        {children}
        <IndependenceNote className="mt-auto pt-6" />
      </div>
    </div>
  );
}
