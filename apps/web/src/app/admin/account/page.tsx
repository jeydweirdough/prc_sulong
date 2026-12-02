import type { Metadata } from "next";
import { AccountScreen } from "@/features/admin/components/system/account-screen";

export const metadata: Metadata = { title: "My Account" };

export default function Page() {
  return <AccountScreen />;
}
