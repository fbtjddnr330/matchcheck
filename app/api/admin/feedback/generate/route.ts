// 원장: 강사가 입력한(drafted) 피드백 → AI 학부모 메시지 생성 후 feedback_cycles.parent_message 저장.
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { parseLevel, parseTrack, isPassed, type GradeTrack } from "@/lib/grading";
import { buildParentMessage, type SkillProgress } from "@/lib/parent-message";

const TRACK_LABEL: Record<string, string> = {
  junior: "주니어 클럽",
  demo: "시범단 클럽",
  athlete: "선수단 클럽",
};

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  let body: { cycleId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  if (!body.cycleId) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data: cycle } = await supabase
    .from("feedback_cycles")
    .select("id, student_id, cycle, child_note, lesson_note, promoted")
    .eq("id", body.cycleId)
    .eq("academy_id", academy.id)
    .maybeSingle();
  if (!cycle) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { data: student } = await supabase
    .from("students")
    .select("name, grade_track, custom_fields")
    .eq("id", cycle.student_id)
    .eq("academy_id", academy.id)
    .maybeSingle();
  if (!student) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const track = (student.grade_track as GradeTrack | null) ?? parseTrack(student.custom_fields);
  const level = parseLevel(student.custom_fields);

  let skills: SkillProgress[] = [];
  if (track && level) {
    const { data: skillRows } = await supabase
      .from("level_skills")
      .select("id, slot, skill_name, pass_threshold")
      .eq("academy_id", academy.id)
      .eq("track", track)
      .eq("level", level)
      .order("slot");

    const ids = (skillRows ?? []).map((s) => s.id);
    const { data: assessments } = await supabase
      .from("skill_assessments")
      .select("level_skill_id, miss_count, created_at")
      .eq("academy_id", academy.id)
      .eq("student_id", cycle.student_id)
      .in("level_skill_id", ids.length ? ids : ["none"])
      .order("created_at", { ascending: false });

    const latest = new Map<string, number>();
    for (const a of assessments ?? []) {
      if (!latest.has(a.level_skill_id)) latest.set(a.level_skill_id, a.miss_count);
    }

    skills = (skillRows ?? []).map((s) => {
      const miss = latest.get(s.id) ?? null;
      return {
        name: s.skill_name,
        missCount: miss,
        threshold: s.pass_threshold,
        passed: miss != null && isPassed(miss, s.pass_threshold),
      };
    });
  }

  let message: string;
  try {
    message = await buildParentMessage({
      studentName: student.name,
      academyName: academy.name,
      promptTemplate: academy.prompt_template,
      childNote: cycle.child_note,
      lessonNote: cycle.lesson_note,
      trackLabel: track ? TRACK_LABEL[track] : "",
      level,
      skills,
      promotable: cycle.promoted,
    });
  } catch (e) {
    console.error("generate parent message", e);
    return NextResponse.json({ status: "ai_error" }, { status: 502 });
  }

  await supabase
    .from("feedback_cycles")
    .update({ parent_message: message, updated_at: new Date().toISOString() })
    .eq("id", cycle.id)
    .eq("academy_id", academy.id);

  return NextResponse.json({ status: "ok", message });
}
