// 결제완료 알림톡 발송. 원장이 [알림톡 보내기]를 눌렀을 때만 호출(자동 발송 금지).
// 번호는 앱 명단(students.phone_full)에서 이름으로 찾는다. 다음결제일은 기본 "매달 25~말일".
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { sendPaymentAlimtalk, describeSolapiError } from "@/lib/solapi";
import { markPaymentAlimtalkSent } from "@/lib/payment-sheet";

function normName(name: string): string {
  return name.trim().replace(/\s/g, "").replace(/(이|가|야|아)$/, "");
}
function normAmount(v: string | number | undefined): string {
  if (v == null) return "";
  const digits = String(v).replace(/[^0-9]/g, "");
  return digits ? Number(digits).toLocaleString("en-US") : "";
}
function kstMonthDay(): string {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }).formatToParts(new Date());
  return `${p.find((x) => x.type === "month")!.value}/${p.find((x) => x.type === "day")!.value}`;
}

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  let body: { student?: string; pay_date?: string; amount?: string | number; next_date?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "잘못된 요청이에요." }, { status: 400 });
  }

  const name = (body.student ?? "").trim();
  const amount = normAmount(body.amount);
  const payDate = (body.pay_date ?? "").trim() || kstMonthDay();
  const nextDate = (body.next_date ?? "").trim() || "매달 25~말일";
  if (!name) return NextResponse.json({ ok: false, message: "학생 이름이 없어요." });
  if (!amount) return NextResponse.json({ ok: false, message: "결제금액이 없어 알림톡을 못 보내요." });

  // 번호 찾기: 재원 우선, 이름 부분매칭
  const { data } = await supabase
    .from("students")
    .select("name, phone_full, status")
    .eq("academy_id", academy.id)
    .ilike("name", `%${normName(name)}%`);
  const rows = (data ?? []) as { name: string; phone_full: string | null; status: string }[];
  const withPhone = rows.filter((r) => r.phone_full && String(r.phone_full).trim());
  if (withPhone.length === 0) return NextResponse.json({ ok: false, message: `'${name}' 번호를 명단에서 못 찾았어요(알림톡 발송 불가).` });
  const active = withPhone.filter((r) => r.status === "active");
  const pick = active.length === 1 ? active[0] : withPhone.length === 1 ? withPhone[0] : null;
  if (!pick) return NextResponse.json({ ok: false, message: `'${name}'로 여러 명이 찾아져요(${withPhone.map((r) => r.name).join(", ")}). 한 명으로 특정해 주세요.` });

  try {
    await sendPaymentAlimtalk({ to: String(pick.phone_full), studentName: pick.name, payDate, amount, nextDate });
    // 발송 성공 → 시트 F칸에 '알림톡 발송 ✓' 표시(중복발송 방지). best-effort.
    const marked = await markPaymentAlimtalkSent(academy, pick.name, amount);
    return NextResponse.json({
      ok: true,
      message: `${pick.name} 학부모님께 결제완료 알림톡 보냈어요 (결제일 ${payDate}, ${amount}원).${marked ? " 시트에도 발송 표시했어요." : " (시트 발송표시는 못 남겼어요 — 해당 줄 확인 필요)"}`,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, message: `알림톡 발송 실패: ${describeSolapiError(e)}` });
  }
}
