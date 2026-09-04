import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { startOfTodayKstIso } from "@/lib/kst";
import { sendCheckinAlimtalk } from "@/lib/solapi";

type Student = { id: string; name: string; phone_full: string | null };

export async function performCheckin(
  supabase: ReturnType<typeof supabaseAdmin>,
  academyId: string,
  student: Student,
  force: boolean,
  notificationsEnabled: boolean
) {
  const publicStudent = { id: student.id, name: student.name };

  if (!force) {
    const { count } = await supabase
      .from("checkins")
      .select("id", { count: "exact", head: true })
      .eq("student_id", student.id)
      .gte("checked_in_at", startOfTodayKstIso());

    if (count && count > 0) {
      return { status: "duplicate_confirm" as const, student: publicStudent, count };
    }
  }

  const { data: checkin } = await supabase
    .from("checkins")
    .insert({ student_id: student.id, academy_id: academyId })
    .select("checked_in_at")
    .single();

  if (notificationsEnabled && student.phone_full && checkin?.checked_in_at) {
    const to = student.phone_full;
    const name = student.name;
    const checkedInAt = checkin.checked_in_at;
    after(() =>
      sendCheckinAlimtalk({ to, studentName: name, checkedInAt }).catch(
        (err) => console.error("solapi send failed", err)
      )
    );
  }

  return {
    status: "single" as const,
    student: publicStudent,
    checkedInAt: checkin?.checked_in_at,
  };
}
