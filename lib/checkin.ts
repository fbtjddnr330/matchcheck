import { supabaseAdmin } from "@/lib/supabase-admin";
import { startOfTodayKstIso } from "@/lib/kst";

type Student = { id: string; name: string };

export async function performCheckin(
  supabase: ReturnType<typeof supabaseAdmin>,
  academyId: string,
  student: Student,
  force: boolean
) {
  if (!force) {
    const { count } = await supabase
      .from("checkins")
      .select("id", { count: "exact", head: true })
      .eq("student_id", student.id)
      .gte("checked_in_at", startOfTodayKstIso());

    if (count && count > 0) {
      return { status: "duplicate_confirm" as const, student, count };
    }
  }

  const { data: checkin } = await supabase
    .from("checkins")
    .insert({ student_id: student.id, academy_id: academyId })
    .select("checked_in_at")
    .single();

  return {
    status: "single" as const,
    student,
    checkedInAt: checkin?.checked_in_at,
  };
}
