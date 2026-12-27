// 원장: 배정된 강사들에게 카톡 '나에게 보내기'로 입력 링크 발송.
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { currentCycle } from "@/lib/grading";
import { sendFeedbackLinks } from "@/lib/feedback-notify";

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { academy } = auth;

  const base = process.env.APP_BASE_URL || new URL(req.url).origin;
  const result = await sendFeedbackLinks(academy.id, currentCycle(), base);

  return NextResponse.json({ status: "ok", ...result });
}
