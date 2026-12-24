import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { SignUpForm } from "@/components/sign-up-form";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Create account",
};

export default async function SignUpPage() {
  const user = await getCurrentUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <AuthShell
      eyebrow="Free account"
      title={
        <>
          Your editions,
          <span className="text-accent"> keyed and cached.</span>
        </>
      }
      description="Create an account to look up book editions by ASIN and generate API keys for your own services. No credit card, no sales call."
      cardTitle="Create your account"
      cardDescription="One account covers the web lookup tool and the server-to-server API."
    >
      <SignUpForm />
    </AuthShell>
  );
}
