import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export const metadata: Metadata = { title: "Sign In" };

export default function SignInPage() {
  return <Suspense><SignInForm /></Suspense>;
}
