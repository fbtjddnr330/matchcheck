import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import OnboardingClient from "./onboarding-client";

export default async function OnboardingPage() {
  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const result = await getAcademyForUser(supabaseAdmin(), user.id, user.email ?? null);
  if (result) {
    redirect("/admin");
  }

  return <OnboardingClient />;
}
