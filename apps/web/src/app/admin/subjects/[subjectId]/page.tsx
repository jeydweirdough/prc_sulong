import type { Metadata } from "next";
import { TopicsScreen } from "@/features/admin/components/catalog/topics-screen";

export const metadata: Metadata = { title: "Topics" };

export default async function AdminTopicsPage({ params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = await params;
  return <TopicsScreen subjectId={subjectId} />;
}
