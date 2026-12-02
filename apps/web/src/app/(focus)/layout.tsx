import { Guard } from "@/features/auth/components/guards";

/** Focus shell: no app navigation. Used by B05 Examination and the offline practice runner. */
export default function FocusLayout({ children }: { children: React.ReactNode }) {
  return <Guard need="learner" allowOffline>{children}</Guard>;
}
