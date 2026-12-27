// 강사 피드백 저장 (간편 모델: studentId 기준, cycle 없으면 생성).
//  - monthly: 아이 이야기(child_note) + 수업(lesson_note)
//  - grading: 급수 기술 틀린횟수 → skill_assessments + 승급 판정 (테스트 주차)
// 인증: 강사 세션 쿠키 또는 서명 토큰(둘 다 {t,a} 제공).
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { teacherAuth } from "@/lib/teacher-session";
import {
  parseLevel,
  parseTrack,
  isPassed,
  evaluatePromotion,
  currentCycle,
  type GradeTrack,
  type LevelSkill,
} from "@/lib/grading";

export async function POST(req: NextRequest) {
  let body: {
    token?: string;
    studentId?: string;
    mode?: "monthly" | "grading";
    childNote?: string | null;
    lessonNote?: string | null;
    miss?: Record<string, number>;
    connectionOk?: boolean | null;
  };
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

  // 학생이 이 학원 소속인지 확인
  const { data: student } = await db
    .from("students")
    .select("id, grade_track, custom_fields")
    .eq("id", body.studentId)
    .eq("academy_id", auth.academyId)
    .maybeSingle();
  if (!student) return NextResponse.json({ status: "invalid" }, { status: 404 });

  // 이번 주기 cycle 확보 (없으면 생성)
  const { data: cyc } = await db
    .from("feedback_cycles")
    .upsert(
      { academy_id: auth.academyId, student_id: body.studentId, cycle, assigned_teacher_id: auth.teacherId },
      { onConflict: "academy_id,student_id,cycle" }
    )
    .select("id")
    .single();
  const cycleId = cyc?.id;
  const now = new Date().toISOString();

  // ── 월별 ──
  if (body.mode !== "grading") {
    const clean = (v: unknown) =>
      typeof v === "string" ? v.trim().slice(0, 1000) || null : null;
    const { error } = await db
      .from("feedback_cycles")
      .update({ child_note: clean(body.childNote), lesson_note: clean(body.lessonNote), state: "drafted", review_note: null, approved_at: null, updated_at: now })
      .eq("academy_id", auth.academyId)
      .eq("student_id", body.studentId)
      .eq("cycle", cycle);
    if (error) return NextResponse.json({ status: "error" }, { status: 500 });
    return NextResponse.json({ status: "ok" });
  }

  // ── 급수 평가 ──
  const track = (student.grade_track as GradeTrack | null) ?? parseTrack(student.custom_fields);
  const level = parseLevel(student.custom_fields);
  const { data: skillRows } = await db
    .from("level_skills")
    .select("id, track, level, slot, skill_name, pass_threshold")
    .eq("academy_id", auth.academyId)
    .eq("track", track ?? "")
    .eq("level", level ?? -1);
  const skills = (skillRows ?? []) as LevelSkill[];
  const skillIds = new Set(skills.map((s) => s.id));

  const submitted: Record<string, number> = {};
  for (const [sid, raw] of Object.entries(body.miss ?? {})) {
    if (!skillIds.has(sid)) continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 99) continue;
    submitted[sid] = n;
  }
  if (Object.keys(submitted).length > 0) {
    const rows = Object.entries(submitted).map(([sid, miss]) => {
      const sk = skills.find((s) => s.id === sid)!;
      return {
        academy_id: auth.academyId,
        student_id: body.studentId,
        level_skill_id: sid,
        miss_count: miss,
        passed: isPassed(miss, sk.pass_threshold),
        assessed_by: auth.teacherId,
        cycle,
      };
    });
    const { error } = await db.from("skill_assessments").insert(rows);
    if (error) return NextResponse.json({ status: "error" }, { status: 500 });
  }

  const { data: prior } = await db
    .from("skill_assessments")
    .select("level_skill_id, miss_count, created_at")
    .eq("academy_id", auth.academyId)
    .eq("student_id", body.studentId)
    .order("created_at", { ascending: false });
  const mergedMiss: Record<string, number | undefined> = {};
  for (const a of prior ?? []) {
    if (mergedMiss[a.level_skill_id] === undefined) mergedMiss[a.level_skill_id] = a.miss_count;
  }
  Object.assign(mergedMiss, submitted);
  const { promotable } = evaluatePromotion(skills, mergedMiss, body.connectionOk ?? null);

  const { error: upErr } = await db
    .from("feedback_cycles")
    .update({ connection_ok: body.connectionOk ?? null, promoted: promotable, state: "drafted", review_note: null, approved_at: null, updated_at: now })
    .eq("id", cycleId!)
    .eq("academy_id", auth.academyId);
  if (upErr) return NextResponse.json({ status: "error" }, { status: 500 });

  return NextResponse.json({ status: "ok", promotable });
}
