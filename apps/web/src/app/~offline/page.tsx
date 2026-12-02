import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";
import { INDEPENDENCE_STATEMENT, TERMS } from "@/shared/content";
import { Wordmark } from "@/shared/components/wordmark";

export const metadata: Metadata = { title: "Offline" };

/** Offline fallback for pages that were never cached. */
export default function OfflinePage() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-5 py-10">
      <Wordmark />
      <div className="flex flex-col gap-3 border border-line bg-surface p-5">
        <WifiOff aria-hidden className="size-6" />
        <h1 className="text-xl font-bold">You&apos;re offline</h1>
        <p className="text-ink-2">This page needs a connection. Downloaded practice sets still work.</p>
        <Link
          href="/exams/offline"
          className="inline-flex min-h-12 items-center justify-center bg-primary px-5 font-semibold text-primary-ink"
        >
          Open {TERMS.offlineLibrary}
        </Link>
      </div>
      <p className="text-xs text-ink-3">{INDEPENDENCE_STATEMENT}</p>
    </main>
  );
}
