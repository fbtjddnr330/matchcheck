import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import AdminClient from "./admin-client";

export default async function AdminPage() {
  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const supabase = supabaseAdmin();
  const { data: academy } = await supabase
    .from("academies")
    .select("id, slug, name")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!academy) {
    redirect("/onboarding");
  }

  const [{ data: students }, { data: checkins }] = await Promise.all([
    supabase
      .from("students")
      .select("id, name, phone_last4")
      .eq("academy_id", academy.id)
      .order("name"),
    supabase
      .from("checkins")
      .select("checked_in_at, students(name)")
      .eq("academy_id", academy.id)
      .order("checked_in_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <AdminClient
      academy={academy}
      students={students ?? []}
      checkins={
        (checkins ?? []).map((c) => ({
          checkedInAt: c.checked_in_at,
          studentName: (c.students as unknown as { name: string } | null)?.name ?? "알 수 없음",
        }))
      }
    />
  );
}
