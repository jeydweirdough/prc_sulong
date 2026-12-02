import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsScreen } from "@/features/profile/components/settings-screen";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return <Suspense><SettingsScreen /></Suspense>;
}
