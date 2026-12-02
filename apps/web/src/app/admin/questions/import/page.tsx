import type { Metadata } from "next";
import { QuestionImportScreen } from "@/features/admin/components/questions/question-import-screen";

export const metadata: Metadata = { title: "Question Import" };

export default function QuestionImportPage() {
  return <QuestionImportScreen />;
}
