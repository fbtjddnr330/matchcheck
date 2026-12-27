// 원장: 강사 단톡방에 공유할 공통 로그인 링크. 강사가 이 링크로 카카오 로그인 → 자기 이름 선택 → 연결.
import { NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { signToken } from "@/lib/sign";

export async function GET(req: Request) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { academy } = auth;

  const base = process.env.APP_BASE_URL || new URL(req.url).origin;
  const a = signToken({ a: academy.id }, 60 * 60 * 24 * 365); // 1년
  const url = `${base}/api/teacher/kakao/start?a=${encodeURIComponent(a)}`;

  return NextResponse.json({ status: "ok", url });
}
