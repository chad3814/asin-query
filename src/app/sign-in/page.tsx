import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { SignInForm } from "@/components/sign-in-form";
import { getCurrentUser } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/navigation";

export const metadata: Metadata = {
  title: "Sign in",
};

interface SignInPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const query = await searchParams;
  const rawNext = Array.isArray(query.next) ? query.next[0] : query.next;
  const nextPath = safeNextPath(rawNext);
  const user = await getCurrentUser();

  if (user) {
    redirect(nextPath);
  }

  return (
    <AuthShell
      eyebrow="Welcome back"
      title={
        <>
          Pick up where you
          <span className="text-accent"> left the shelf.</span>
        </>
      }
      description="Sign in to look up editions, manage API keys, and check how much of this month’s quota your keys have used."
      cardTitle="Sign in"
      cardDescription="Enter the email and password for your ASIN Query account."
    >
      <SignInForm nextPath={nextPath} />
    </AuthShell>
  );
}
