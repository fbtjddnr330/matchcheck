// 강사 카카오 로그인 시작. 단톡방에 공유하는 공통 링크: /api/teacher/kakao/start?a=<signed academyId>
// 로그인 스코프만(기본 프로필) — 메시지 전송(talk_message) 불필요.
import { NextResponse } from "next/server";
import { buildAuthUrl } from "@/lib/kakao";
import { signToken, verifyToken } from "@/lib/sign";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const a = url.searchParams.get("a");
  const payload = verifyToken<{ a: string }>(a);
  if (!payload?.a) {
    return NextResponse.json({ status: "invalid_link" }, { status: 400 });
  }

  const base = process.env.APP_BASE_URL || url.origin;
  const redirectUri = `${base}/api/teacher/kakao/callback`;
  const state = signToken({ a: payload.a }, 600);
  return NextResponse.redirect(buildAuthUrl(redirectUri, state));
}
