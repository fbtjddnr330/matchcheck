// 강사 피드백 입력 데이터 (서버 전용).
// 간편 모델(12/27): 원장 배정 없이 "오늘 출석한 학생"을 자동으로 띄움. 강사가 구두 지시받은 애만 입력.
import { supabaseAdmin } from "@/lib/supabase-admin";
import { parseLevel, parseTrack, isPassed, type GradeTrack } from "@/lib/grading";

export type TaskSkill = {
  id: string;
  slot: number;
  skill_name: string;
  pass_threshold: number;
  latestMiss: number | null;
  passed: boolean;
};

export type TaskStudent = {
  studentId: string;
  cycleId: string | null;
  name: string;
  track: GradeTrack | null;
  level: number | null;
  state: "none" | "pending" | "drafted" | "sent";
  checkedToday: boolean;
  childNote: string | null;
  lessonNote: string | null;
  connectionOk: boolean | null;
  reviewNote: string | null;
  skills: TaskSkill[];
};

function kstTodayStart(): string {
  const d = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return `${d}T00:00:00+09:00`;
}

// 전체 활성 학생 명단 + 오늘 출석 표시 + 각자의 이번 주기 상태 + 급수 기술.
// 강사는 이 명단에서 (원장이 구두로 말한) 애를 찾아 탭해서 입력. 출석자가 상단.
export async function loadRoster(
  academyId: string,
  cycle: string
): Promise<TaskStudent[]> {
  const db = supabaseAdmin();

  const { data: students } = await db
    .from("students")
    .select("id, name, custom_fields, grade_track, status")
    .eq("academy_id", academyId)
    .eq("status", "active");
  const activeStudents = students ?? [];
  if (activeStudents.length === 0) return [];
  const studentIds = activeStudents.map((s) => s.id);

  const { data: checkins } = await db
    .from("checkins")
    .select("student_id")
    .eq("academy_id", academyId)
    .gte("checked_in_at", kstTodayStart());
  const checkedSet = new Set((checkins ?? []).map((c) => c.student_id));

  const { data: allSkills } = await db
    .from("level_skills")
    .select("id, track, level, slot, skill_name, pass_threshold")
    .eq("academy_id", academyId);
  const skillsByKey = new Map<string, typeof allSkills>();
  for (const s of allSkills ?? []) {
    const key = `${s.track}|${s.level}`;
    const arr = skillsByKey.get(key) ?? [];
    arr.push(s);
    skillsByKey.set(key, arr);
  }

  const { data: assessments } = await db
    .from("skill_assessments")
    .select("student_id, level_skill_id, miss_count, created_at")
    .eq("academy_id", academyId)
    .in("student_id", studentIds)
    .order("created_at", { ascending: false });
  const latestMiss = new Map<string, number>();
  for (const a of assessments ?? []) {
    const key = `${a.student_id}|${a.level_skill_id}`;
    if (!latestMiss.has(key)) latestMiss.set(key, a.miss_count);
  }

  const { data: cycles } = await db
    .from("feedback_cycles")
    .select("id, student_id, state, child_note, lesson_note, connection_ok, review_note")
    .eq("academy_id", academyId)
    .eq("cycle", cycle)
    .in("student_id", studentIds);
  const cycleByStudent = new Map((cycles ?? []).map((c) => [c.student_id, c]));

  const tasks: TaskStudent[] = activeStudents.map((stu) => {
    const track = (stu.grade_track as GradeTrack | null) ?? parseTrack(stu.custom_fields);
    const level = parseLevel(stu.custom_fields);
    const skillRows = track && level ? (skillsByKey.get(`${track}|${level}`) ?? []) : [];
    const skills: TaskSkill[] = skillRows
      .slice()
      .sort((a, b) => a.slot - b.slot)
      .map((s) => {
        const miss = latestMiss.get(`${stu.id}|${s.id}`) ?? null;
        return {
          id: s.id,
          slot: s.slot,
          skill_name: s.skill_name,
          pass_threshold: s.pass_threshold,
          latestMiss: miss,
          passed: miss != null && isPassed(miss, s.pass_threshold),
        };
      });
    const c = cycleByStudent.get(stu.id);
    return {
      studentId: stu.id,
      cycleId: c?.id ?? null,
      name: stu.name,
      track,
      level,
      state: (c?.state as TaskStudent["state"]) ?? "none",
      checkedToday: checkedSet.has(stu.id),
      childNote: c?.child_note ?? null,
      lessonNote: c?.lesson_note ?? null,
      connectionOk: c?.connection_ok ?? null,
      reviewNote: c?.review_note ?? null,
      skills,
    };
  });

  // 오늘 출석자 먼저 → 그 안에서 미입력 먼저 → 이름순
  const unfilled = (s: TaskStudent) => s.state === "none" || s.state === "pending";
  tasks.sort((a, b) => {
    if (a.checkedToday !== b.checkedToday) return a.checkedToday ? -1 : 1;
    if (unfilled(a) !== unfilled(b)) return unfilled(a) ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return tasks;
}
