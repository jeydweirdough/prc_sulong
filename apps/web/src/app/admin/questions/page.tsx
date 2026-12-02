import type { Metadata } from "next";
import { Suspense } from "react";
import { QuestionBankScreen } from "@/features/admin/components/questions/question-bank-screen";

export const metadata: Metadata = { title: "Question Bank" };

export default function QuestionBankPage() {
  return (
    <Suspense>
      <QuestionBankScreen />
    </Suspense>
  );
}
