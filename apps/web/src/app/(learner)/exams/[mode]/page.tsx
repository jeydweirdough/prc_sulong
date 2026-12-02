import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SubjectSelectionScreen } from "@/features/exams/components/subject-selection-screen";
import { MODE_LABEL, modeFromSlug } from "@/shared/content";

type Props = { params: Promise<{ mode: string }> };

function timedMode(slug: string) {
  const mode = modeFromSlug(slug);
  return mode === "challenge" || mode === "mock_board" ? mode : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const mode = timedMode((await params).mode);
  return { title: mode ? MODE_LABEL[mode] : "Exams" };
}

export default async function SubjectSelectionPage({ params }: Props) {
  const mode = timedMode((await params).mode);
  if (!mode) notFound();
  return <SubjectSelectionScreen mode={mode} />;
}
