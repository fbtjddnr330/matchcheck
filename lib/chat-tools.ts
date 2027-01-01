// 채팅 두뇌(1단계)가 쓰는 읽기 전용 도구. 전부 academy 스코프. LLM은 DB를 직접 안 건드리고,
// 서버가 이 함수들로 데이터를 떠서 먹여줌. 쓰기(수정)는 아직 없음(조회+응대초안만).
import { supabaseAdmin } from "@/lib/supabase-admin";
import { parseLevel, parseTrack, currentCycle, type GradeTrack } from "@/lib/grading";
import type { Academy } from "@/lib/academy-auth";
import { findPayments, getPaymentSheet, getPaymentSummary, listWinterSpecial } from "@/lib/payment-sheet";
import { listPending } from "@/lib/pending-payments";
import { hasWinterSheet, listWinterRoster } from "@/lib/winter-sheet";

type DB = ReturnType<typeof supabaseAdmin>;

function kstTodayDateStr(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function trackKo(t: GradeTrack | null) {
  return t === "junior" ? "주니어 클럽" : t === "demo" ? "시범단 클럽" : t === "athlete" ? "선수단 클럽" : "클럽 미설정";
}

async function fetchCheckinsSince(db: DB, academyId: string, sinceIso: string) {
  const all: { student_id: string; checked_in_at: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("checkins")
      .select("student_id, checked_in_at")
      .eq("academy_id", academyId)
      .gte("checked_in_at", sinceIso)
      .order("checked_in_at", { ascending: false })
      .range(from, from + 999);
    if (!data || data.length === 0) break;
    all.push(...(data as { student_id: string; checked_in_at: string }[]));
    if (data.length < 1000) break;
  }
  return all;
}

// 전체 현황: 오늘 출석 / 재원 / 검토 대기 / 이탈 조짐(이름)
export async function getOverview(db: DB, academyId: string) {
  const cycle = currentCycle();
  const todayStr = kstTodayDateStr();
  const todayStartIso = `${todayStr}T00:00:00+09:00`;
  const base = new Date(`${todayStr}T00:00:00+09:00`);
  const recentCutoffIso = new Date(base.getTime() - 11 * 86400000).toISOString();
  const priorCutoffIso = new Date(base.getTime() - 45 * 86400000).toISOString();

  const [studentsRes, todayRes, reviewRes, sentRes, checkins] = await Promise.all([
    db.from("students").select("id, name").eq("academy_id", academyId).eq("status", "active"),
    db.from("checkins").select("student_id").eq("academy_id", academyId).gte("checked_in_at", todayStartIso),
    db.from("feedback_cycles").select("id", { count: "exact", head: true }).eq("academy_id", academyId).eq("cycle", cycle).eq("state", "drafted").is("approved_at", null),
    db.from("feedback_cycles").select("id", { count: "exact", head: true }).eq("academy_id", academyId).eq("cycle", cycle).eq("state", "sent"),
    fetchCheckinsSince(db, academyId, priorCutoffIso),
  ]);

  const students = (studentsRes.data ?? []) as { id: string; name: string }[];
  const nameById = new Map(students.map((s) => [s.id, s.name]));
  const activeIds = new Set(students.map((s) => s.id));
  const todayAttend = new Set((todayRes.data ?? []).map((c) => c.student_id)).size;

  const recentSet = new Set<string>();
  const priorSet = new Set<string>();
  for (const c of checkins) {
    if (c.checked_in_at >= recentCutoffIso) recentSet.add(c.student_id);
    else priorSet.add(c.student_id);
  }
  const churnNames: string[] = [];
  for (const id of priorSet) if (activeIds.has(id) && !recentSet.has(id)) churnNames.push(nameById.get(id) ?? id);

  return {
    오늘_출석: todayAttend,
    전체_재원: students.length,
    검토_대기: reviewRes.count ?? 0,
    이번달_발송완료: sentRes.count ?? 0,
    이탈_조짐_명단: churnNames,
    주의: "이탈 조짐은 '최근 11일 안 왔지만 그 전엔 다닌' 재원. 방학·휴원 기간이면 정상 결석도 섞일 수 있음.",
  };
}

// 학생 찾기: 이름으로 급수·반·최근 출결(응대초안의 근거)
export async function findStudent(db: DB, academyId: string, name: string) {
  const { data: students } = await db
    .from("students")
    .select("id, name, custom_fields, grade_track, status")
    .eq("academy_id", academyId)
    .ilike("name", `%${name.trim()}%`);
  if (!students || students.length === 0) return { 결과: "해당 이름의 학생을 못 찾음", 후보: [] };

  // 반 이름 맵
  const { data: classes } = await db.from("classes").select("id, name").eq("academy_id", academyId);
  const classNameById = new Map((classes ?? []).map((c) => [c.id, c.name]));

  const out = [];
  for (const s of students.slice(0, 5)) {
    const track = (s.grade_track as GradeTrack | null) ?? parseTrack(s.custom_fields);
    const level = parseLevel(s.custom_fields);
    const { data: sc } = await db.from("student_classes").select("class_id").eq("student_id", s.id);
    const clsNames = (sc ?? []).map((r) => classNameById.get(r.class_id)).filter(Boolean);
    const { data: ck } = await db
      .from("checkins")
      .select("checked_in_at")
      .eq("academy_id", academyId)
      .eq("student_id", s.id)
      .order("checked_in_at", { ascending: false })
      .limit(8);
    const recent = (ck ?? []).map((c) => c.checked_in_at.slice(0, 10));
    const lastDate = recent[0] ?? null;
    const daysSince = lastDate ? Math.floor((Date.now() - new Date(lastDate + "T00:00:00+09:00").getTime()) / 86400000) : null;
    out.push({
      이름: s.name,
      상태: s.status === "active" ? "재원" : "휴원",
      클럽: trackKo(track),
      급수: level ? `${level}급` : "미설정",
      반: clsNames.length ? clsNames.join(", ") : "반 미배정",
      최근_출석일: lastDate ?? "기록 없음",
      마지막_출석_경과일: daysSince,
      최근_출석_날짜들: recent,
    });
  }
  return { 결과: `${out.length}명 찾음`, 학생: out };
}

const DAY_CHARS = ["월", "화", "수", "목", "금", "토", "일"];

// 반/요일 명단: "목5반 명단", "목요일 반 누구", "수5 수6" 등
export async function listClassRoster(db: DB, academyId: string, query: string) {
  const q = (query ?? "").trim();
  const day = DAY_CHARS.find((d) => q.includes(d));
  const nums = q.match(/\d+/g) ?? [];

  const { data: classes } = await db.from("classes").select("id, name").eq("academy_id", academyId);
  const all = (classes ?? []) as { id: string; name: string }[];
  const matched = all.filter((c) => {
    if (day && !c.name.includes(day)) return false;
    if (nums.length && !nums.some((n) => c.name.includes(n))) return false;
    if (!day && !nums.length) return c.name.includes(q); // 자유 검색
    return true;
  });
  if (matched.length === 0) return { 결과: `'${q}'에 맞는 반을 못 찾음`, 있는_반들: all.map((c) => c.name) };

  const classIds = matched.map((c) => c.id);
  const { data: sc } = await db.from("student_classes").select("student_id, class_id").in("class_id", classIds);
  const { data: stu } = await db.from("students").select("id, name, custom_fields, grade_track, status").eq("academy_id", academyId);
  const sMap = new Map((stu ?? []).map((s) => [s.id, s]));

  const 반_명단 = matched.map((c) => {
    const ids = (sc ?? []).filter((r) => r.class_id === c.id).map((r) => r.student_id);
    const students = ids
      .map((id) => sMap.get(id))
      .filter((s): s is NonNullable<typeof s> => !!s && s.status === "active")
      .map((s) => {
        const track = (s.grade_track as GradeTrack | null) ?? parseTrack(s.custom_fields);
        const level = parseLevel(s.custom_fields);
        return `${s.name}(${trackKo(track)} ${level ? level + "급" : "급수?"})`;
      });
    return { 반: c.name, 인원: students.length, 학생: students };
  });
  return { 반_명단 };
}

// 오늘 수업 예정 반 + 학생(오늘 올 예정 명단)
export async function getTodaySchedule(db: DB, academyId: string) {
  const day = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", weekday: "short" }).format(new Date());
  const roster = await listClassRoster(db, academyId, day);
  const 반들 = (roster as { 반_명단?: { 반: string; 인원: number; 학생: string[] }[] }).반_명단 ?? [];
  const 총_예정 = 반들.reduce((a, b) => a + b.인원, 0);
  return { 오늘_요일: `${day}요일`, 총_예정_인원: 총_예정, 반별: 반들, 주의: "반 배정 기준 '예정' 명단이라 실제 출석(키오스크 체크인)과는 다를 수 있음." };
}

// Anthropic tool 정의
export const CHAT_TOOLS = [
  {
    name: "get_overview",
    description: "학원 전체 현황을 가져온다. 오늘 출석 인원, 전체 재원, 검토 대기 피드백 수, 이번 달 발송 수, 이탈 조짐 학생 명단. '오늘 몇 명', '이탈 조짐 누구', '현황' 같은 질문에 사용.",
    input_schema: { type: "object" as const, properties: {}, required: [] as string[] },
  },
  {
    name: "find_student",
    description: "학생 이름으로 급수·반·최근 출결을 조회한다. 특정 학생 질문('가은이 급수', '현준이 언제 왔어', '○○ 보강 언제')이나 학부모 응대 초안을 쓰기 위한 근거가 필요할 때 사용.",
    input_schema: {
      type: "object" as const,
      properties: { name: { type: "string", description: "학생 이름(일부만 입력해도 됨)" } },
      required: ["name"],
    },
  },
  {
    name: "list_class_roster",
    description: "특정 반/요일의 학생 명단을 가져온다. '목5반 명단', '목요일 반 누구누구', '수5 수6 애들', '월2반 몇 명' 같은 질문에 사용. 되묻지 말고 바로 이 도구로 조회할 것. query에는 요일·반 표기를 그대로 넣는다(예: '목5', '목요일', '수5 수6').",
    input_schema: {
      type: "object" as const,
      properties: { query: { type: "string", description: "요일/반 표기 (예: '목5', '목요일', '수5 수6')" } },
      required: ["query"],
    },
  },
  {
    name: "get_today_schedule",
    description: "오늘 수업 예정인 반과 그 학생들(= 오늘 올 예정 명단)을 가져온다. '오늘 몇 명 올 예정이야', '오늘 누구 와', '오늘 수업 뭐 있어' 같은 질문에 사용. (오늘 '실제 출석'은 get_overview)",
    input_schema: { type: "object" as const, properties: {}, required: [] as string[] },
  },
  {
    name: "get_payments",
    description: "학생의 결제 내역을 결제관리 시트에서 조회한다(최근순: 결제일·금액·수납형태·적용월·등록횟수). '○○ 결제했어?', '○○ 얼마 냈어', '○○ 이번 달 결제', '○○ 방특 결제' 같은 질문에 사용.",
    input_schema: {
      type: "object" as const,
      properties: { name: { type: "string", description: "학생 이름(일부만 입력해도 됨)" } },
      required: ["name"],
    },
  },
  {
    name: "list_winter_special",
    description: "방학특강(방특) 신청·결제 인원과 명단을 결제 시트에서 가져온다(적용월에 '방학' 포함). '방특 몇 명', '방학특강 명단', '겨울방특 누구' 같은 질문에 사용.",
    input_schema: {
      type: "object" as const,
      properties: { season: { type: "string", description: "특정 시즌(예: 2027겨울방학). 없으면 '방학' 전체" } },
      required: [] as string[],
    },
  },
  {
    name: "list_pending_payments",
    description: "아직 확인 전인 '미확인 입금' 대기 목록을 가져온다. '미확인 입금 뭐 있어', '입금 대기 누구', '확인할 거 뭐 있어' 같은 질문에 사용.",
    input_schema: { type: "object" as const, properties: {}, required: [] as string[] },
  },
  {
    name: "get_payment_summary",
    description: "특정 적용월의 전체 결제 현황을 집계한다(결제율, 결제 건수·금액합계, 기록 없는 명단). '27년1월 결제율', '12월 결제 현황', '이번 달 몇 명 냈어', '미납 누구' 같은 전체/비율 질문에 사용. (한 명 조회는 get_payments)",
    input_schema: {
      type: "object" as const,
      properties: { apply_month: { type: "string", description: "적용월 (예: 27년1월, 26년12월, 겨울방학)" } },
      required: ["apply_month"],
    },
  },
];

export async function execChatTool(name: string, input: Record<string, unknown>, db: DB, academyId: string, academy: Academy) {
  if (name === "get_overview") return await getOverview(db, academyId);
  if (name === "find_student") return await findStudent(db, academyId, String(input.name ?? ""));
  if (name === "list_class_roster") return await listClassRoster(db, academyId, String(input.query ?? ""));
  if (name === "get_today_schedule") return await getTodaySchedule(db, academyId);
  if (name === "get_payments") {
    if (!getPaymentSheet(academy)) return { 결과: "이 학원은 결제 시트가 아직 연결 안 됐어요(결제관리 시트 URL 설정 필요)." };
    return await findPayments(academy, String(input.name ?? ""));
  }
  if (name === "list_winter_special") {
    if (hasWinterSheet(academyId)) return await listWinterRoster(academyId); // 스케줄표(정확) 우선
    if (!getPaymentSheet(academy)) return { error: "이 학원은 결제 시트가 아직 연결 안 됐어요." };
    return await listWinterSpecial(academy, input.season ? String(input.season) : undefined);
  }
  if (name === "list_pending_payments") return await listPending(db, academyId);
  if (name === "get_payment_summary") {
    if (!getPaymentSheet(academy)) return { error: "이 학원은 결제 시트가 아직 연결 안 됐어요." };
    const { data } = await db.from("students").select("name").eq("academy_id", academyId).eq("status", "active");
    const activeNames = (data ?? []).map((s) => s.name as string).filter(Boolean);
    return await getPaymentSummary(academy, String(input.apply_month ?? ""), activeNames);
  }
  return { error: `알 수 없는 도구: ${name}` };
}
