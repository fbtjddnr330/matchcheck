// 원장: 학생 클럽(주니어/시범단)·급수·나이 수정 → DB + 관리자 시트 되돌려쓰기.
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { editStudentGrade } from "@/lib/grade-edit";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  let body: { gradeTrack?: string | null; level?: number | null; age?: number | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const r = await editStudentGrade({
    supabase,
    academyId: academy.id,
    studentId: id,
    gradeTrack: body.gradeTrack,
    level: body.level,
    age: body.age,
    allowAge: true,
  });
  if (r.status !== "ok") {
    return NextResponse.json({ status: r.status }, { status: r.status === "invalid" ? 400 : 500 });
  }
  return NextResponse.json({ status: "ok", sheet: r.sheet });
}
