// 급수/클럽(트랙)/나이 수정 공용 로직: DB 업데이트 + 관리자 시트 되돌려쓰기(best-effort).
// 원장(admin)·강사(teacher) 라우트가 공유. 강사는 allowAge=false(급수·클럽만).
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseLevel } from "./grading";
import { writeStudentLevelToSheet } from "./roster-sheet-write";

const TRACK_KO: Record<string, string> = { junior: "주니어", demo: "시범단", athlete: "선수단" };

export async function editStudentGrade(opts: {
  supabase: SupabaseClient;
  academyId: string;
  studentId: string;
  gradeTrack?: string | null; // undefined = 변경 안 함
  level?: number | null;
  age?: number | null;
  allowAge?: boolean;
}): Promise<{ status: "ok" | "invalid" | "error"; sheet?: string }> {
  const { supabase, academyId, studentId } = opts;
  if (opts.gradeTrack != null && !["junior", "demo", "athlete"].includes(opts.gradeTrack)) {
    return { status: "invalid" };
  }

  const { data: student } = await supabase
    .from("students")
    .select("id, name, phone_full, custom_fields, grade_track")
    .eq("id", studentId)
    .eq("academy_id", academyId)
    .maybeSingle();
  if (!student) return { status: "invalid" };

  const cf: Record<string, unknown> = { ...(student.custom_fields ?? {}) };
  const effTrack =
    opts.gradeTrack !== undefined ? opts.gradeTrack : (student.grade_track as string | null) ?? null;
  const effLevel = opts.level != null ? opts.level : parseLevel(student.custom_fields);

  // 시트와 같은 형식으로: 트랙 있으면 "주니어10", 없으면 "10급"
  let levelText = "";
  if (effLevel != null && effLevel >= 1 && effLevel <= 10) {
    levelText = effTrack && TRACK_KO[effTrack] ? `${TRACK_KO[effTrack]}${effLevel}` : `${effLevel}급`;
    cf["급수"] = levelText;
  }
  if (opts.allowAge && opts.age != null && opts.age >= 1 && opts.age <= 99) {
    cf["나이"] = String(opts.age);
  }

  const patch: Record<string, unknown> = { custom_fields: cf };
  if (opts.gradeTrack !== undefined) patch.grade_track = opts.gradeTrack;

  const { error } = await supabase
    .from("students")
    .update(patch)
    .eq("id", studentId)
    .eq("academy_id", academyId);
  if (error) return { status: "error" };

  // 관리자 시트 되돌려쓰기 — 트랙+급수가 다 있을 때만(시트 '급수' 열이 "주니어10" 형식)
  let sheet: string | undefined;
  if (levelText && effTrack && TRACK_KO[effTrack]) {
    const { data: ac } = await supabase
      .from("academies")
      .select("roster_sheet_url, roster_sheet_tab_pattern, roster_sheet_name_col, roster_sheet_phone_col")
      .eq("id", academyId)
      .maybeSingle();
    if (ac) {
      const r = await writeStudentLevelToSheet(ac, student.name, student.phone_full, levelText);
      sheet = r.ok ? "written" : r.reason;
    }
  }
  return { status: "ok", sheet };
}
