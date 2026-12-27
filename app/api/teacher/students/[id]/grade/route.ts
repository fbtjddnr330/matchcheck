// 강사: 학생 급수·클럽(트랙) 수정 → DB + 관리자 시트 되돌려쓰기. (나이는 강사 권한 아님)
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { teacherAuth } from "@/lib/teacher-session";
import { editStudentGrade } from "@/lib/grade-edit";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: { token?: string; gradeTrack?: string | null; level?: number | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const auth = await teacherAuth(body.token);
  if (!auth) return NextResponse.json({ status: "invalid_link" }, { status: 401 });

  const r = await editStudentGrade({
    supabase: supabaseAdmin(),
    academyId: auth.academyId,
    studentId: id,
    gradeTrack: body.gradeTrack,
    level: body.level,
    allowAge: false,
  });
  if (r.status !== "ok") {
    return NextResponse.json({ status: r.status }, { status: r.status === "invalid" ? 400 : 500 });
  }
  return NextResponse.json({ status: "ok", sheet: r.sheet });
}
