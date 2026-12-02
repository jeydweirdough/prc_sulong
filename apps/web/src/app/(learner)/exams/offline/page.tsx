import type { Metadata } from "next";
import { Suspense } from "react";
import { OfflineLibraryScreen } from "@/features/offline/components/offline-library-screen";

export const metadata: Metadata = { title: "Offline Library" };

export default function OfflineLibraryPage() {
  return <Suspense><OfflineLibraryScreen /></Suspense>;
}
