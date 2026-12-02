import type { Metadata } from "next";
import { SettingsScreen } from "@/features/admin/components/system/settings-screen";

export const metadata: Metadata = { title: "System Settings" };

export default function Page() {
  return <SettingsScreen />;
}
