import type { Metadata } from "next";
import { Onboarding } from "@/features/auth/components/onboarding";

export const metadata: Metadata = { title: "Introducing Sulong" };

export default function OnboardingPage() {
  return <Onboarding />;
}
