// 원장: 확인/수정한 학부모 메시지를 솔라피로 발송 → feedback_cycles state=sent.
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { sendFeedbackMessage, describeSolapiError } from "@/lib/solapi";

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  let body: { cycleId?: string; message?: string };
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
    .select("id, student_id, parent_message, state")
    .eq("id", body.cycleId)
    .eq("academy_id", academy.id)
    .maybeSingle();
  if (!cycle) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const message = (body.message ?? cycle.parent_message ?? "").trim();
  if (!message) {
    return NextResponse.json({ status: "no_message" }, { status: 400 });
  }

  const { data: student } = await supabase
    .from("students")
    .select("name, phone_full")
    .eq("id", cycle.student_id)
    .eq("academy_id", academy.id)
    .maybeSingle();
  if (!student?.phone_full) {
    return NextResponse.json({ status: "no_phone" }, { status: 400 });
  }

  try {
    await sendFeedbackMessage({ to: student.phone_full, text: message });
  } catch (e) {
    return NextResponse.json(
      { status: "send_failed", reason: describeSolapiError(e) },
      { status: 502 }
    );
  }

  await supabase
    .from("feedback_cycles")
    .update({
      state: "sent",
      parent_message: message,
      sent_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", cycle.id)
    .eq("academy_id", academy.id);

  return NextResponse.json({ status: "ok" });
}
