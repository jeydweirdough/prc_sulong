import type { Metadata } from "next";
import { QuestionEditorScreen } from "@/features/admin/components/questions/question-editor-screen";

export const metadata: Metadata = { title: "New Question" };

export default function NewQuestionPage() {
  return <QuestionEditorScreen />;
}
