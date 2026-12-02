import type { Metadata } from "next";
import { SubjectsScreen } from "@/features/admin/components/catalog/subjects-screen";

export const metadata: Metadata = { title: "Subjects" };

export default function AdminSubjectsPage() {
  return <SubjectsScreen />;
}
