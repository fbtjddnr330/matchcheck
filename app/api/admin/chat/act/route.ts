// [기록하기] 한 번 눌렀을 때만 호출되는 쓰기 실행 엔드포인트. 원장(requireAcademy)만.
// 학부모 문자에 든 요청을 자동 실행하지 않는다 — 반드시 원장이 버튼을 눌러야 여기로 온다.
import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { execWriteAction, type WriteAction } from "@/lib/chat-write";

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy, userEmail } = auth;

  let body: { action?: WriteAction };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "잘못된 요청이에요." }, { status: 400 });
  }
  const action = body.action;
  if (!action || !action.kind) {
    return NextResponse.json({ ok: false, message: "기록할 내용이 없어요." }, { status: 400 });
  }

  try {
    const result = await execWriteAction(action, supabase, academy.id, userEmail, academy);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ ok: false, message: "기록 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.", error: String(e) }, { status: 200 });
  }
}
