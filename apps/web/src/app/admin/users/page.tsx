import type { Metadata } from "next";
import { UsersScreen } from "@/features/admin/components/users/users-screen";

export const metadata: Metadata = { title: "Users" };

export default function AdminUsersPage() {
  return <UsersScreen />;
}
