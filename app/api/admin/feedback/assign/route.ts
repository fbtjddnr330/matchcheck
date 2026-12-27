// 원장: 출석한(또는 아무) 학생들을 특정 강사에게 이번 주기 피드백 대상으로 지정.
// feedback_cycles upsert — state 는 건드리지 않음(기존 drafted/sent 보존), 담당 강사만 설정.
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { currentCycle } from "@/lib/grading";

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  let body: { studentIds?: string[]; teacherId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  const studentIds = Array.isArray(body.studentIds)
    ? body.studentIds.filter((x) => typeof x === "string")
    : [];
  if (studentIds.length === 0 || !body.teacherId) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  // 강사가 이 학원 소속인지 확인
  const { data: teacher } = await supabase
    .from("teachers")
    .select("id")
    .eq("id", body.teacherId)
    .eq("academy_id", academy.id)
    .maybeSingle();
  if (!teacher) {
    return NextResponse.json({ status: "invalid_teacher" }, { status: 400 });
  }

  // 학생들이 이 학원 소속인지 확인
  const { data: students } = await supabase
    .from("students")
    .select("id")
    .eq("academy_id", academy.id)
    .in("id", studentIds);
  const validIds = new Set((students ?? []).map((s) => s.id));

  const cycle = currentCycle();
  const now = new Date().toISOString();
  const rows = studentIds
    .filter((id) => validIds.has(id))
    .map((id) => ({
      academy_id: academy.id,
      student_id: id,
      cycle,
      assigned_teacher_id: body.teacherId,
      updated_at: now,
    }));

  if (rows.length === 0) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { error } = await supabase
    .from("feedback_cycles")
    .upsert(rows, { onConflict: "academy_id,student_id,cycle" });
  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok", assigned: rows.length, cycle });
}
