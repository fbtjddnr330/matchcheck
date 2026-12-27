// 원장: 학생 트랙(주니어/시범단)·급수·나이 빠른 수정.
// ⚠️ 급수(custom_fields['급수'])는 매일 시트 동기화 크론이 덮어씀 → 여기 수정은 임시. 영구는 시트에서.
// 트랙(grade_track)·나이는 크론이 안 건드려서 여기 수정이 유지됨.
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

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
  if (body.gradeTrack != null && !["junior", "demo"].includes(body.gradeTrack)) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data: student } = await supabase
    .from("students")
    .select("id, custom_fields")
    .eq("id", id)
    .eq("academy_id", academy.id)
    .maybeSingle();
  if (!student) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  // custom_fields 머지 (다른 키 보존)
  const cf: Record<string, unknown> = { ...(student.custom_fields ?? {}) };
  if (body.level != null) {
    if (body.level >= 1 && body.level <= 10) cf["급수"] = `${body.level}급`;
  }
  if (body.age != null) {
    if (body.age >= 1 && body.age <= 99) cf["나이"] = String(body.age);
  }

  const patch: Record<string, unknown> = { custom_fields: cf };
  if (body.gradeTrack !== undefined) patch.grade_track = body.gradeTrack;

  const { error } = await supabase
    .from("students")
    .update(patch)
    .eq("id", id)
    .eq("academy_id", academy.id);
  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok" });
}
