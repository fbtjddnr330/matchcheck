import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import AdminClient from "./admin-client";

function startOfTodayKstIso() {
  const now = new Date();
  const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const kstMidnightUtc = Date.UTC(
    kstNow.getUTCFullYear(),
    kstNow.getUTCMonth(),
    kstNow.getUTCDate()
  );
  return new Date(kstMidnightUtc - 9 * 60 * 60 * 1000).toISOString();
}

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

  const [{ data: students }, { data: checkins }, { data: todayCheckins }] =
    await Promise.all([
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
      supabase
        .from("checkins")
        .select("student_id")
        .eq("academy_id", academy.id)
        .gte("checked_in_at", startOfTodayKstIso()),
    ]);

  return (
    <AdminClient
      academy={academy}
      students={students ?? []}
      checkedInTodayIds={[...new Set((todayCheckins ?? []).map((c) => c.student_id))]}
      checkins={
        (checkins ?? []).map((c) => ({
          checkedInAt: c.checked_in_at,
          studentName: (c.students as unknown as { name: string } | null)?.name ?? "알 수 없음",
        }))
      }
    />
  );
}
