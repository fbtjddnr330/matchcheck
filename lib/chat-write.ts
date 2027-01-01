// 채팅 두뇌(2단계)의 쓰기 실행. 원장이 [기록하기]를 한 번 눌렀을 때만 돈다(자동 실행 금지).
// LLM은 사람이 읽는 제안(action)만 만들고, 실제 기록은 여기서 academy 스코프로 다시 검증·실행한다.
// 돈(결제·방특)은 앱이 아니라 구글시트 영역이라 여기선 실행하지 않고 'payment'로 짚어만 준다.
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { Academy } from "@/lib/academy-auth";
import { appendPayment, editPayment } from "@/lib/payment-sheet";
import { addPending, confirmPending } from "@/lib/pending-payments";

type DB = ReturnType<typeof supabaseAdmin>;

export type WriteKind = "absence" | "note" | "status" | "class" | "payment" | "payment_edit" | "pending_add" | "pending_confirm";

export type WriteAction = {
  kind: WriteKind;
  student?: string;
  label?: string;
  date?: string; // YYYY-MM-DD
  reason?: string;
  makeup_date?: string; // YYYY-MM-DD
  status?: "active" | "paused" | "withdrawn";
  content?: string;
  add_classes?: string[];
  remove_classes?: string[];
  // payment(결제 새 줄 추가)
  pay_type?: string; // 카드/계좌이체
  pay_date?: string; // M/D (비우면 오늘)
  amount?: string | number;
  apply_month?: string; // 예: 26년12월, 2027겨울방학
  count?: string | number; // 등록횟수
  // payment_edit(기존 줄 정정)
  old_amount?: string | number; // 특정용(기존 금액)
  set_amount?: string | number;
  set_count?: string | number;
  set_pay_date?: string;
  set_pay_type?: string;
};

const EXECUTABLE: WriteKind[] = ["absence", "note", "status", "class", "payment", "payment_edit", "pending_add", "pending_confirm"];
export function isExecutable(kind: WriteKind): boolean {
  return EXECUTABLE.includes(kind);
}

function kstToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function safeDate(v: string | undefined, fallback: string): string {
  return v && ISO_DATE.test(v) ? v : fallback;
}
function mmdd(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}`;
}
const STATUS_KO: Record<string, string> = { active: "재원", paused: "휴원", withdrawn: "퇴원" };

type Student = { id: string; name: string };

// 이름으로 학생 1명 확정. 0명/여러 명이면 실행 막고 되묻게 한다.
async function resolveStudent(db: DB, academyId: string, name: string | undefined): Promise<{ student: Student } | { error: string }> {
  const n = (name ?? "").trim().replace(/(이|가|야|아)$/, ""); // '로운이'→'로운' 꼬리 제거 후 부분매칭
  if (!n) return { error: "어느 학생인지 이름이 필요해요." };
  const { data } = await db
    .from("students")
    .select("id, name, status")
    .eq("academy_id", academyId)
    .ilike("name", `%${n}%`);
  const rows = (data ?? []) as { id: string; name: string; status: string }[];
  if (rows.length === 0) return { error: `'${name}' 학생을 명단에서 못 찾았어요.` };
  if (rows.length > 1) {
    const active = rows.filter((r) => r.status === "active");
    if (active.length === 1) return { student: { id: active[0].id, name: active[0].name } };
    return { error: `'${name}'로 ${rows.length}명이 찾아져요(${rows.map((r) => r.name).join(", ")}). 한 명으로 특정해 주세요.` };
  }
  return { student: { id: rows[0].id, name: rows[0].name } };
}

export async function execWriteAction(
  action: WriteAction,
  db: DB,
  academyId: string,
  userEmail: string | null,
  academy: Academy
): Promise<{ ok: boolean; message: string }> {
  const kind = action.kind;

  if (kind === "pending_add") {
    return await addPending(db, academyId, { student: action.student, amount: action.amount == null ? undefined : String(action.amount), apply_month: action.apply_month, note: action.content ?? action.reason });
  }
  if (kind === "pending_confirm") {
    const r = await confirmPending(db, academyId, action.student ?? "");
    return { ok: r.ok, message: r.message };
  }
  if (kind === "payment_edit") {
    return await editPayment(academy, {
      student: action.student,
      apply_month: action.apply_month,
      old_amount: action.old_amount,
      set_amount: action.set_amount,
      set_count: action.set_count,
      set_pay_date: action.set_pay_date,
      set_pay_type: action.set_pay_type,
    });
  }
  if (kind === "payment") {
    // 결제관리 시트에 새 결제 한 줄 추가(append).
    return await appendPayment(academy, {
      student: action.student ?? "",
      pay_type: action.pay_type,
      pay_date: action.pay_date,
      amount: action.amount,
      apply_month: action.apply_month,
      count: action.count,
    });
  }
  if (!isExecutable(kind)) {
    return { ok: false, message: "아직 이 기록은 지원하지 않아요." };
  }

  const resolved = await resolveStudent(db, academyId, action.student);
  if ("error" in resolved) return { ok: false, message: resolved.error };
  const student = resolved.student;

  if (kind === "absence") {
    const date = safeDate(action.date, kstToday());
    const { error } = await db
      .from("absences")
      .upsert(
        {
          academy_id: academyId,
          student_id: student.id,
          date,
          reason: action.reason ?? null,
          makeup_date: safeDateOrNull(action.makeup_date),
        },
        { onConflict: "student_id,date" }
      );
    if (error) return { ok: false, message: `기록 실패: ${error.message}` };
    const mk = safeDateOrNull(action.makeup_date);
    return { ok: true, message: `${student.name} ${mmdd(date)} 결석으로 기록했어요${mk ? ` (보강 ${mmdd(mk)} 예정)` : ""}.` };
  }

  if (kind === "note") {
    const content = (action.content ?? action.reason ?? action.label ?? "").trim();
    if (!content) return { ok: false, message: "메모 내용이 비어 있어요." };
    const { error } = await db.from("student_notes").insert({
      academy_id: academyId,
      student_id: student.id,
      category: "internal",
      author_email: userEmail,
      content,
    });
    if (error) return { ok: false, message: `기록 실패: ${error.message}` };
    return { ok: true, message: `${student.name} 메모 남겼어요: "${content}"` };
  }

  if (kind === "status") {
    const status = action.status ?? "paused";
    const { error } = await db
      .from("students")
      .update({ status, status_changed_at: new Date().toISOString() })
      .eq("academy_id", academyId)
      .eq("id", student.id);
    if (error) return { ok: false, message: `기록 실패: ${error.message}` };
    return { ok: true, message: `${student.name} ${STATUS_KO[status] ?? status} 처리했어요.` };
  }

  // kind === "class": 반 추가/제거
  const { data: classes } = await db.from("classes").select("id, name").eq("academy_id", academyId);
  const all = (classes ?? []) as { id: string; name: string }[];
  const findClass = (q: string) => all.find((c) => c.name.replace(/\s/g, "").includes(q.replace(/\s/g, "")));
  const done: string[] = [];
  const missed: string[] = [];

  for (const name of action.add_classes ?? []) {
    const cls = findClass(name);
    if (!cls) { missed.push(name); continue; }
    const { error } = await db.from("student_classes").upsert({ student_id: student.id, class_id: cls.id }, { onConflict: "student_id,class_id" });
    if (!error) done.push(`${cls.name} 추가`);
  }
  for (const name of action.remove_classes ?? []) {
    const cls = findClass(name);
    if (!cls) { missed.push(name); continue; }
    const { error } = await db.from("student_classes").delete().eq("student_id", student.id).eq("class_id", cls.id);
    if (!error) done.push(`${cls.name} 제외`);
  }
  if (done.length === 0) return { ok: false, message: `반을 못 찾았어요${missed.length ? ` (${missed.join(", ")})` : ""}. 있는 반 이름으로 다시 알려주세요.` };
  return { ok: true, message: `${student.name} 반 변경: ${done.join(", ")}${missed.length ? ` (못 찾음: ${missed.join(", ")})` : ""}.` };
}

function safeDateOrNull(v: string | undefined): string | null {
  return v && ISO_DATE.test(v) ? v : null;
}
