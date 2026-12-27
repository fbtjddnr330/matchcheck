// 강사 카카오 로그인 콜백: 토큰교환 → kakao_id 로 강사 찾기.
//   연결된 강사면 → 세션 쿠키 + 피드백 화면. 아니면 → 이름 선택(claim) 화면.
import { NextResponse } from "next/server";
import { exchangeCode, kakaoMe } from "@/lib/kakao";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { signToken, verifyToken } from "@/lib/sign";
import { SESSION_COOKIE, sessionValue } from "@/lib/teacher-session";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const base = process.env.APP_BASE_URL || url.origin;

  if (url.searchParams.get("error")) {
    return NextResponse.redirect(`${base}/t/feedback?e=cancel`);
  }
  const state = verifyToken<{ a: string }>(url.searchParams.get("state"));
  const code = url.searchParams.get("code");
  if (!state?.a || !code) {
    return NextResponse.redirect(`${base}/t/feedback?e=state`);
  }

  try {
    const tokens = await exchangeCode(code, `${base}/api/teacher/kakao/callback`);
    const me = await kakaoMe(tokens.access_token);
    const kakaoId = String(me.id);

    const db = supabaseAdmin();
    const { data: teacher } = await db
      .from("teachers")
      .select("id")
      .eq("academy_id", state.a)
      .eq("kakao_id", kakaoId)
      .maybeSingle();

    if (teacher) {
      const res = NextResponse.redirect(`${base}/t/feedback`);
      res.cookies.set(SESSION_COOKIE, sessionValue(teacher.id, state.a), {
        httpOnly: true,
        secure: base.startsWith("https"),
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return res;
    }

    // 미연결 → 이름 선택 화면 (kakaoId·academy 담은 단기 토큰)
    const claim = signToken({ k: kakaoId, a: state.a }, 600);
    return NextResponse.redirect(`${base}/t/claim?c=${encodeURIComponent(claim)}`);
  } catch (e) {
    console.error("teacher kakao callback", e);
    const reason = e instanceof Error ? e.message : String(e);
    return NextResponse.redirect(
      `${base}/t/feedback?e=login&r=${encodeURIComponent(reason.slice(0, 300))}`
    );
  }
}
