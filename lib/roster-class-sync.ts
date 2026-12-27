import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchSheetValues } from "./google-sheets-api";
import { extractSpreadsheetId, formatTabName, DEFAULT_TAB_PATTERN } from "./google-sheet";

// 자동(크론) 전용 "수강 반" 동기화. 연결된 시트의 이번 달 탭 "수강 반" 열을 읽어
// 기존 학생의 반 배정(student_classes)을 시트에 맞춘다. 시트가 유일한 정답, 매치케어가 추종.
//
// ⚠️ 손상 방지(절대 원칙):
//  1) 반 셀이 비었거나 "임시" 류면 그 학생은 건드리지 않는다(삭제 금지).
//  2) 토큰 하나라도 반(class)으로 매핑 실패하면 그 학생은 '추가만' 하고 '삭제는 하지 않는다'
//     (불완전 파싱으로 멀쩡한 반이 지워지는 사고 방지).
//  3) 존재하지 않는 반은 자동 생성하지 않고 건너뛴다(로그만).
//  4) 학원 전체 삭제 예정 건수가 상한(MAX_REMOVALS)을 넘으면 통째로 중단한다
//     (파싱 버그가 명단을 쓸어버리는 것을 차단 — 큰 변경은 수동 reconcile로).

const NAME_KEYWORDS = ["이름", "성명", "학생명", "학생", "name"];
const MAX_REMOVALS = 40;
const DAY: Record<string, string> = { 월: "월요일", 화: "화요일", 수: "수요일", 목: "목요일", 금: "금요일", 토: "토요일", 일: "일요일" };

type AcademyRosterConfig = {
  id: string;
  roster_sheet_url: string | null;
  roster_sheet_tab_pattern: string | null;
  roster_sheet_name_col: number | null;
  roster_sheet_phone_col: number | null;
};

function digits(s: string): string {
  return (s ?? "").replace(/\D/g, "");
}

// "수7" -> "수요일 7시". 매핑 불가면 null.
function tokenToClassName(token: string): string | null {
  const t = token.trim();
  if (!t) return null;
  const day = DAY[t[0]];
  const hour = t.slice(1).replace(/[^0-9]/g, "");
  if (!day || !hour) return null;
  return `${day} ${hour}시`;
}

export async function syncRosterClassesForAcademy(
  supabase: SupabaseClient,
  academy: AcademyRosterConfig
): Promise<{ added: number; removed: number; studentsChanged: number; unmapped?: string[]; skipped?: string }> {
  if (!academy.roster_sheet_url) return { added: 0, removed: 0, studentsChanged: 0, skipped: "no_sheet_url" };
  const spreadsheetId = extractSpreadsheetId(academy.roster_sheet_url);
  if (!spreadsheetId) return { added: 0, removed: 0, studentsChanged: 0, skipped: "bad_url" };

  const tabName = formatTabName(academy.roster_sheet_tab_pattern ?? DEFAULT_TAB_PATTERN, new Date());
  const { headers, rows } = await fetchSheetValues(spreadsheetId, tabName);

  const nameCol =
    academy.roster_sheet_name_col ??
    headers.findIndex((h) => NAME_KEYWORDS.some((k) => h.toLowerCase() === k.toLowerCase()));
  const phoneCol =
    academy.roster_sheet_phone_col ??
    headers.findIndex((h) => h.includes("전화") || h.toLowerCase().includes("phone"));
  const classCol = headers.findIndex((h) => h.replace(/\s/g, "").includes("수강반"));
  const classColFinal = classCol >= 0 ? classCol : headers.findIndex((h) => h.includes("반"));
  if (nameCol < 0 || phoneCol < 0 || classColFinal < 0)
    return { added: 0, removed: 0, studentsChanged: 0, skipped: "no_class_col" };

  // 학원 반 목록 (이름->id). 없는 반은 생성하지 않는다.
  const { data: classes, error: clsErr } = await supabase
    .from("classes")
    .select("id, name")
    .eq("academy_id", academy.id);
  if (clsErr) return { added: 0, removed: 0, studentsChanged: 0, skipped: "db_error_classes" };
  const classIdByName = new Map<string, string>();
  for (const c of classes ?? []) classIdByName.set(c.name, c.id);

  // 학생 목록 + 현재 반 배정
  const { data: students, error: stuErr } = await supabase
    .from("students")
    .select("id, name, phone_full")
    .eq("academy_id", academy.id);
  if (stuErr) return { added: 0, removed: 0, studentsChanged: 0, skipped: "db_error_students" };
  const studentByKey = new Map<string, { id: string }>();
  for (const s of students ?? []) if (s.phone_full) studentByKey.set(`${s.phone_full}|${s.name}`, s);
  const studentIds = (students ?? []).map((s) => s.id);

  const { data: links, error: linkErr } = await supabase
    .from("student_classes")
    .select("student_id, class_id")
    .in("student_id", studentIds.length ? studentIds : ["00000000-0000-0000-0000-000000000000"]);
  if (linkErr) return { added: 0, removed: 0, studentsChanged: 0, skipped: "db_error_links" };
  const currentByStudent = new Map<string, Set<string>>();
  for (const l of links ?? []) {
    if (!currentByStudent.has(l.student_id)) currentByStudent.set(l.student_id, new Set());
    currentByStudent.get(l.student_id)!.add(l.class_id);
  }

  const planAdd: { student_id: string; class_id: string }[] = [];
  const planRemove: { student_id: string; class_id: string }[] = [];
  const changedStudents = new Set<string>();
  const unmapped = new Set<string>();

  for (const r of rows) {
    const name = (r[nameCol] ?? "").trim();
    const phone = digits(r[phoneCol] ?? "");
    if (!name || phone.slice(-4).length !== 4) continue;
    const raw = (r[classColFinal] ?? "").toString().trim();

    // 안전장치 1: 빈칸·"임시"·"유동" 류는 건드리지 않음(유동형 학생 = 시트 고정반값 부정확, 매치케어 출석이 진실)
    if (!raw || raw.includes("임시") || raw.includes("유동")) continue;

    const student = studentByKey.get(`${phone}|${name}`);
    if (!student) continue;

    const tokens = raw.split(",").map((t) => t.trim()).filter(Boolean);
    const desired = new Set<string>();
    let hadUnmappable = false;
    for (const tok of tokens) {
      const cname = tokenToClassName(tok);
      const cid = cname ? classIdByName.get(cname) : undefined;
      if (!cid) {
        hadUnmappable = true;
        unmapped.add(`${name}:${tok}`);
        continue;
      }
      desired.add(cid);
    }

    // 안전장치 2: 매핑된 반이 하나도 없으면 건드리지 않음(전체 삭제 방지)
    if (desired.size === 0) continue;

    const current = currentByStudent.get(student.id) ?? new Set<string>();
    for (const cid of desired) if (!current.has(cid)) { planAdd.push({ student_id: student.id, class_id: cid }); changedStudents.add(student.id); }

    // 안전장치 3: 토큰 일부가 매핑 실패했으면 '삭제'는 생략(불완전 파싱 오삭제 방지)
    if (!hadUnmappable) {
      for (const cid of current) if (!desired.has(cid)) { planRemove.push({ student_id: student.id, class_id: cid }); changedStudents.add(student.id); }
    }
  }

  // 안전장치 4: 삭제 폭주 차단
  if (planRemove.length > MAX_REMOVALS) {
    return { added: 0, removed: 0, studentsChanged: 0, unmapped: [...unmapped], skipped: `too_many_removals(${planRemove.length})` };
  }

  let added = 0;
  if (planAdd.length > 0) {
    const { error } = await supabase.from("student_classes").insert(planAdd);
    if (!error) added = planAdd.length;
  }
  let removed = 0;
  for (const rm of planRemove) {
    const { error } = await supabase
      .from("student_classes")
      .delete()
      .eq("student_id", rm.student_id)
      .eq("class_id", rm.class_id);
    if (!error) removed++;
  }

  return { added, removed, studentsChanged: changedStudents.size, unmapped: unmapped.size ? [...unmapped] : undefined };
}
