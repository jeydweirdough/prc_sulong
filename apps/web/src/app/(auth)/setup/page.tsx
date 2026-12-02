import type { Metadata } from "next";
import { Suspense } from "react";
import { LearnerSetup } from "@/features/profile/components/learner-setup";
import { Guard } from "@/features/auth/components/guards";
import { Wordmark } from "@/shared/components/wordmark";

export const metadata: Metadata = { title: "Learner Setup" };

export default function LearnerSetupPage() {
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex min-h-14 items-center px-6 pt-2">
        <Wordmark className="[&>span:last-child]:text-base" />
      </div>
      <div className="flex flex-1 flex-col px-6 pt-4 pb-8">
        <Suspense>
          <Guard need="setup">
            <LearnerSetup />
          </Guard>
        </Suspense>
      </div>
    </div>
  );
}
