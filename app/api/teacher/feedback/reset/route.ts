// 강사: 이번 달 피드백 초기화 — feedback_cycle 삭제(미입력으로). 이미 발송된 건 보호(삭제 불가).
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { teacherAuth } from "@/lib/teacher-session";
import { currentCycle } from "@/lib/grading";

export async function POST(req: NextRequest) {
  let body: { token?: string; studentId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  const auth = await teacherAuth(body.token);
  if (!auth) return NextResponse.json({ status: "invalid_link" }, { status: 401 });
  if (!body.studentId) return NextResponse.json({ status: "invalid" }, { status: 400 });

  const db = supabaseAdmin();
  const cycle = currentCycle();

  // 발송된 건 보호
  const { data: cyc } = await db
    .from("feedback_cycles")
    .select("id, state")
    .eq("academy_id", auth.academyId)
    .eq("student_id", body.studentId)
    .eq("cycle", cycle)
    .maybeSingle();
  if (!cyc) return NextResponse.json({ status: "ok" }); // 이미 없음
  if (cyc.state === "sent") return NextResponse.json({ status: "already_sent" }, { status: 409 });

  await db.from("feedback_cycles").delete().eq("id", cyc.id).eq("academy_id", auth.academyId);
  return NextResponse.json({ status: "ok" });
}
