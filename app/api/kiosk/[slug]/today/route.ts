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
    .select("student_id, checked_in_at, notification_status, notification_error, students(name)")
    .eq("academy_id", academy.id)
    .gte("checked_in_at", startOfTodayKstIso())
    .order("checked_in_at", { ascending: true });

  return NextResponse.json({
    status: "ok",
    checkins: (checkins ?? []).map((c) => ({
      studentId: c.student_id,
      checkedInAt: c.checked_in_at,
      name: (c.students as unknown as { name: string } | null)?.name ?? "알 수 없음",
      notificationStatus: c.notification_status,
      notificationError: c.notification_error,
    })),
  });
}
