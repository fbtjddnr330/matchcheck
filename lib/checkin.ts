import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { startOfTodayKstIso } from "@/lib/kst";
import { sendCheckinAlimtalk, describeSolapiError } from "@/lib/solapi";

type Student = { id: string; name: string; phone_full: string | null };

export async function performCheckin(
  supabase: ReturnType<typeof supabaseAdmin>,
  academyId: string,
  student: Student,
  force: boolean,
  notificationsEnabled: boolean,
  checkedInAtOverride?: string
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

  const insertRow: { student_id: string; academy_id: string; checked_in_at?: string } = {
    student_id: student.id,
    academy_id: academyId,
  };
  if (checkedInAtOverride) insertRow.checked_in_at = checkedInAtOverride;

  const { data: checkin, error: insertError } = await supabase
    .from("checkins")
    .insert(insertRow)
    .select("id, checked_in_at")
    .single();

  if (insertError || !checkin) {
    return { status: "error" as const, student: publicStudent };
  }

  if (notificationsEnabled && student.phone_full && checkin?.id) {
    const to = student.phone_full;
    const name = student.name;
    const checkedInAt = checkin.checked_in_at;
    const checkinId = checkin.id;
    after(async () => {
      try {
        await sendCheckinAlimtalk({ to, studentName: name, checkedInAt });
        await supabase
          .from("checkins")
          .update({ notification_status: "sent" })
          .eq("id", checkinId);
      } catch (err) {
        console.error("solapi send failed", err);
        await supabase
          .from("checkins")
          .update({
            notification_status: "failed",
            notification_error: describeSolapiError(err),
          })
          .eq("id", checkinId);
      }
    });
  }

  return {
    status: "single" as const,
    student: publicStudent,
    checkinId: checkin?.id,
    checkedInAt: checkin?.checked_in_at,
  };
}
