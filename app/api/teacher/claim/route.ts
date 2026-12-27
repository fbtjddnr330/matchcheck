// 강사가 카카오 로그인 후 자기 이름을 선택 → teachers.kakao_id 연결 + 세션.
import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { verifyToken } from "@/lib/sign";
import { SESSION_COOKIE, sessionValue } from "@/lib/teacher-session";

export async function POST(req: NextRequest) {
  let body: { c?: string; teacherId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  const p = verifyToken<{ k: string; a: string }>(body.c);
  if (!p?.k || !p?.a || !body.teacherId) {
    return NextResponse.json({ status: "invalid_link" }, { status: 401 });
  }

  const db = supabaseAdmin();
  // 미연결 강사만 연결 (race-safe: kakao_id is null 조건)
  const { data, error } = await db
    .from("teachers")
    .update({ kakao_id: p.k })
    .eq("id", body.teacherId)
    .eq("academy_id", p.a)
    .is("kakao_id", null)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    return NextResponse.json({ status: "taken" }, { status: 409 });
  }

  const base = process.env.APP_BASE_URL || new URL(req.url).origin;
  const res = NextResponse.json({ status: "ok" });
  res.cookies.set(SESSION_COOKIE, sessionValue(data.id, p.a), {
    httpOnly: true,
    secure: base.startsWith("https"),
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
