import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { startOfTodayKstIso } from "@/lib/kst";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const supabase = supabaseAdmin();

  const { data: academy } = await supabase
    .from("academies")
    .select("id")
    .eq("slug", slug)
    .single();

  if (!academy) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { data: checkins } = await supabase
    .from("checkins")
    .select(
      "student_id, checked_in_at, notification_status, notification_error, students(name, custom_fields)"
    )
    .eq("academy_id", academy.id)
    .gte("checked_in_at", startOfTodayKstIso())
    .order("checked_in_at", { ascending: true });

  return NextResponse.json({
    status: "ok",
    checkins: (checkins ?? []).map((c) => {
      const student = c.students as unknown as
        | { name: string; custom_fields: Record<string, unknown> | null }
        | null;
      const level = student?.custom_fields?.["급수"];
      return {
        studentId: c.student_id,
        checkedInAt: c.checked_in_at,
        name: student?.name ?? "알 수 없음",
        // 외부(매치랩 급수 현황)에서 이름 대조 없이 바로 쓸 수 있게 급수도 함께 내려준다.
        level: typeof level === "string" && level.trim() ? level.trim() : null,
        notificationStatus: c.notification_status,
        notificationError: c.notification_error,
      };
    }),
  });
}
