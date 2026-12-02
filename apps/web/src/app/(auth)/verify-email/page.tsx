import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyEmail } from "@/features/auth/components/verify-email";

export const metadata: Metadata = { title: "Verify Email" };

export default function VerifyEmailPage() {
  return <Suspense><VerifyEmail /></Suspense>;
}
