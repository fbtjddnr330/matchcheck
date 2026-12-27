// 원장: 피드백 초기화 — feedback_cycle 삭제(미입력으로, 강사가 다시 작성). 발송된 건 보호.
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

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
  if (!body.cycleId) return NextResponse.json({ status: "invalid" }, { status: 400 });

  const { data: cyc } = await supabase
    .from("feedback_cycles")
    .select("id, state")
    .eq("id", body.cycleId)
    .eq("academy_id", academy.id)
    .maybeSingle();
  if (!cyc) return NextResponse.json({ status: "ok" });
  if (cyc.state === "sent") return NextResponse.json({ status: "already_sent" }, { status: 409 });

  await supabase.from("feedback_cycles").delete().eq("id", cyc.id).eq("academy_id", academy.id);
  return NextResponse.json({ status: "ok" });
}
