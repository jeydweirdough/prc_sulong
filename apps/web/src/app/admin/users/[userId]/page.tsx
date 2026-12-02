import type { Metadata } from "next";
import { UserDetailScreen } from "@/features/admin/components/users/user-detail-screen";

export const metadata: Metadata = { title: "Learner Details" };

export default async function AdminUserPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return <UserDetailScreen userId={userId} />;
}
