// 강사용 서명 링크 토큰 (로그인 세션 없이 링크 자체가 인증). HMAC-SHA256 + 만료.
// 용도: (1) 원장이 강사에게 주는 카카오 연결 초대링크, (2) 매일 보내는 피드백 입력 링크.
// env: TEACHER_LINK_SECRET (없으면 SUPABASE_SECRET_KEY 로 폴백).

import crypto from "node:crypto";

function secret(): string {
  const s = process.env.TEACHER_LINK_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!s) throw new Error("TEACHER_LINK_SECRET 가 설정되지 않았습니다");
  return s;
}

function hmac(data: string): string {
  return crypto.createHmac("sha256", secret()).update(data).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function signToken(payload: Record<string, unknown>, ttlSec: number): string {
  const body = { ...payload, exp: Date.now() + ttlSec * 1000 };
  const data = Buffer.from(JSON.stringify(body)).toString("base64url");
  return `${data}.${hmac(data)}`;
}

export function verifyToken<T = Record<string, unknown>>(
  token: string | null | undefined
): T | null {
  if (!token) return null;
  const [data, sig] = String(token).split(".");
  if (!data || !sig) return null;
  if (!safeEqual(sig, hmac(data))) return null;
  try {
    const body = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (typeof body.exp === "number" && Date.now() > body.exp) return null;
    return body as T;
  } catch {
    return null;
  }
}
