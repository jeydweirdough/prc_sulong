import type { Metadata } from "next";
import { XpConfigScreen } from "@/features/admin/components/motivation/xp-config-screen";

export const metadata: Metadata = { title: "XP Configuration" };

export default function Page() {
  return <XpConfigScreen />;
}
