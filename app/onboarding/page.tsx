import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import OnboardingClient from "./onboarding-client";

export default async function OnboardingPage() {
  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();

  if (!user) {
    redirect("/");
  }

  return <OnboardingClient />;
}
