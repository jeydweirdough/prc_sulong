import { AppShell } from "@/shared/components/app-shell";
import { Guard } from "@/features/auth/components/guards";

export default function LearnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell>
      <Guard need="learner" allowOffline>{children}</Guard>
    </AppShell>
  );
}
