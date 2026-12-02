import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileScreen } from "@/features/profile/components/profile-screen";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return <Suspense><ProfileScreen /></Suspense>;
}
