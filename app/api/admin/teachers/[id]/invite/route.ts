// 원장: 강사 카카오 연결 초대링크 생성. 강사에게 이 링크를 보내면 됨(카톡 로그인 1회).
import { NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { signToken } from "@/lib/sign";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { data: teacher } = await supabase
    .from("teachers")
    .select("id, name")
    .eq("id", id)
    .eq("academy_id", academy.id)
    .maybeSingle();
  if (!teacher) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const base = process.env.APP_BASE_URL || new URL(req.url).origin;
  const k = signToken({ t: teacher.id, a: academy.id }, 60 * 60 * 24 * 7); // 7일
  const url = `${base}/api/teacher/kakao/start?k=${encodeURIComponent(k)}`;

  return NextResponse.json({ status: "ok", teacher: teacher.name, url });
}
