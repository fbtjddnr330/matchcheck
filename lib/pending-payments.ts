// 미확인 입금 트래커(모듈3). 입금 연락 왔지만 아직 확인 전인 중간 상태.
// 확인되면 status=confirmed. 실제 결제관리 시트 기록은 별도('결제완료' 흐름).
import { supabaseAdmin } from "@/lib/supabase-admin";

type DB = ReturnType<typeof supabaseAdmin>;

function normName(s: string): string {
  return (s ?? "").normalize("NFC").trim().replace(/\s/g, "").replace(/(이|가|야|아)$/, "");
}

export async function addPending(
  db: DB,
  academyId: string,
  p: { student?: string; amount?: string; apply_month?: string; note?: string }
): Promise<{ ok: boolean; message: string }> {
  const name = (p.student ?? "").trim();
  if (!name) return { ok: false, message: "누구 입금인지 이름이 필요해요." };
  const { error } = await db.from("pending_payments").insert({
    academy_id: academyId,
    student_name: name,
    amount: p.amount ?? null,
    apply_month: p.apply_month ?? null,
    note: p.note ?? null,
    status: "pending",
  });
  if (error) return { ok: false, message: `올리기 실패: ${error.message}` };
  return { ok: true, message: `${name} 입금 연락을 '미확인'으로 올려놨어요${p.amount ? ` (${p.amount})` : ""}. TF 확인되면 '${name} 확인됐어'라고 해주세요.` };
}

export async function listPending(db: DB, academyId: string) {
  const { data } = await db
    .from("pending_payments")
    .select("student_name, amount, apply_month, note, reported_at")
    .eq("academy_id", academyId)
    .eq("status", "pending")
    .order("reported_at", { ascending: true });
  const rows = (data ?? []) as { student_name: string; amount: string | null; apply_month: string | null; note: string | null; reported_at: string }[];
  const 대기 = rows.map((r) => {
    const d = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }).format(new Date(r.reported_at));
    return { 이름: r.student_name, 금액: r.amount ?? "", 적용월: r.apply_month ?? "", 메모: r.note ?? "", 연락일: d };
  });
  return { 미확인_건수: 대기.length, 미확인_대기: 대기 };
}

export async function confirmPending(
  db: DB,
  academyId: string,
  student: string
): Promise<{ ok: boolean; message: string; amount?: string; apply_month?: string }> {
  const name = (student ?? "").trim();
  if (!name) return { ok: false, message: "누구 입금인지 이름이 필요해요." };
  // 미확인 중 이름 매칭
  const { data } = await db
    .from("pending_payments")
    .select("id, student_name, amount, apply_month")
    .eq("academy_id", academyId)
    .eq("status", "pending");
  const rows = (data ?? []) as { id: string; student_name: string; amount: string | null; apply_month: string | null }[];
  const target = normName(name);
  const hits = rows.filter((r) => normName(r.student_name).includes(target) || target.includes(normName(r.student_name)));
  if (hits.length === 0) return { ok: false, message: `'${name}' 미확인 입금이 없어요.` };
  if (hits.length > 1) return { ok: false, message: `'${name}'로 미확인이 여러 건이에요(${hits.map((h) => h.student_name).join(", ")}). 이름을 정확히 알려주세요.` };
  const hit = hits[0];
  const { error } = await db.from("pending_payments").update({ status: "confirmed", confirmed_at: new Date().toISOString() }).eq("id", hit.id);
  if (error) return { ok: false, message: `확인 처리 실패: ${error.message}` };
  return {
    ok: true,
    message: `${hit.student_name} 입금 확인 처리했어요. 결제관리에 기록하려면 "${hit.student_name} ${hit.amount ?? ""} 결제완료"라고 해주세요.`,
    amount: hit.amount ?? undefined,
    apply_month: hit.apply_month ?? undefined,
  };
}
