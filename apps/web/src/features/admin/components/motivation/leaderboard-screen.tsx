"use client";

import Link from "next/link";
import { AdminPage, StatList } from "@/features/admin/components/common";
import { Section, SectionHeader } from "@/shared/ui/section";
import { ADMIN_TERMS } from "@/shared/content";
import { RewardsTabs } from "./shared";

/**
 * C19 Leaderboard Management. The API has no leaderboard settings endpoint and no
 * leaderboard keys in system settings: the rules below are fixed in the server
 * (gamification/repo.rs). This screen states them so admins can answer learner questions.
 */
export function LeaderboardScreen() {
  return (
    <AdminPage
      title={ADMIN_TERMS.leaderboard}
      description="The leaderboard is opt-in and weekly, so learners compare effort, not ability."
    >
      <RewardsTabs />
      <Section aria-labelledby="lb-rules">
        <SectionHeader id="lb-rules" title="Current rules" meta="Set by the server, read-only" />
        <StatList
          items={[
            { label: "Who appears", value: "Learners who opted in, with active accounts" },
            { label: "Ranked by", value: "XP earned this week" },
            { label: "Week starts", value: "Monday, Philippine time" },
            { label: "Entries shown", value: "Top 50" },
            { label: "Ties", value: "Ordered by display name" },
            { label: "Who can see it", value: "Only learners who opted in" },
            { label: "Default for new learners", value: "Not shown (opt-in)" },
          ]}
        />
      </Section>
      <Section aria-labelledby="lb-change">
        <SectionHeader id="lb-change" title="What you can change" />
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-ink-2">
          <li>
            The XP that feeds the leaderboard, in{" "}
            <Link href="/admin/rewards/xp" className="link">
              {ADMIN_TERMS.xpConfig}
            </Link>
            .
          </li>
          <li>
            Whether a learner appears: suspending an account in{" "}
            <Link href="/admin/users" className="link">
              {ADMIN_TERMS.users}
            </Link>{" "}
            removes them. Opting in stays the learner&rsquo;s own choice in their Settings.
          </li>
          <li>Size, period and ranking basis are not configurable in this version of the API.</li>
        </ul>
      </Section>
    </AdminPage>
  );
}
