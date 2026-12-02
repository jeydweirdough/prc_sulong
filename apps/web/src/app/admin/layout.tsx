import type { Metadata } from "next";
import { AdminGuard, AdminShell } from "@/features/admin/components/shell/admin-shell";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Sulong Admin" } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminGuard>
      <AdminShell>{children}</AdminShell>
    </AdminGuard>
  );
}
