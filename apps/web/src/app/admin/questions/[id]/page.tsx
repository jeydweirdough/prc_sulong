import type { Metadata } from "next";
import { QuestionEditorScreen } from "@/features/admin/components/questions/question-editor-screen";

export const metadata: Metadata = { title: "Question Editor" };

export default async function QuestionEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuestionEditorScreen id={id} />;
}
