// 원장 검토: 컨펌(승인=발송대기) 또는 보류(강사에게 코멘트 달아 되돌림).
//   approve → approved_at=now, review_note 지움.
//   hold    → review_note=코멘트, approved_at 지움, parent_message 지움(= 미작성으로 되돌려 강사가 다시 쓰고 원장이 다시 AI생성).
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  let body: { cycleId?: string; action?: "approve" | "hold"; note?: string; message?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  if (!body.cycleId || (body.action !== "approve" && body.action !== "hold")) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data: cyc } = await supabase
    .from("feedback_cycles")
    .select("id, state")
    .eq("id", body.cycleId)
    .eq("academy_id", academy.id)
    .maybeSingle();
  if (!cyc) return NextResponse.json({ status: "invalid" }, { status: 404 });
  if (cyc.state === "sent") return NextResponse.json({ status: "already_sent" }, { status: 409 });

  const now = new Date().toISOString();
  const cleanMsg =
    typeof body.message === "string" ? body.message.trim().slice(0, 2000) : null;
  const patch =
    body.action === "approve"
      ? {
          approved_at: now,
          review_note: null,
          updated_at: now,
          ...(cleanMsg ? { parent_message: cleanMsg } : {}),
        }
      : {
          approved_at: null,
          parent_message: null,
          review_note: (body.note ?? "").trim().slice(0, 500) || "조금만 더 구체적으로 적어주세요",
          updated_at: now,
        };

  const { error } = await supabase
    .from("feedback_cycles")
    .update(patch)
    .eq("id", body.cycleId)
    .eq("academy_id", academy.id);
  if (error) return NextResponse.json({ status: "error" }, { status: 500 });

  return NextResponse.json({ status: "ok" });
}
