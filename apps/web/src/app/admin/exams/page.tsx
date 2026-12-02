import type { Metadata } from "next";
import { ExamListScreen } from "@/features/admin/components/exams/exam-list-screen";

export const metadata: Metadata = { title: "Exams" };

export default function AdminExamsPage() {
  return <ExamListScreen />;
}
