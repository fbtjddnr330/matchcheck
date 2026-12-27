// 강사 세션 — 카카오 로그인 후 서명 쿠키. 테스트/폴백용으로 서명 토큰(?s=)도 허용.
import { cookies } from "next/headers";
import { signToken, verifyToken } from "@/lib/sign";

export const SESSION_COOKIE = "mc_teacher";

export function sessionValue(teacherId: string, academyId: string): string {
  return signToken({ t: teacherId, a: academyId }, 60 * 60 * 24 * 30); // 30일
}

// 세션 쿠키 우선, 없으면 fallback 토큰(?s=). {teacherId, academyId} 또는 null.
export async function teacherAuth(
  fallbackToken?: string | null
): Promise<{ teacherId: string; academyId: string } | null> {
  try {
    const c = await cookies();
    const p = verifyToken<{ t: string; a: string }>(c.get(SESSION_COOKIE)?.value);
    if (p?.t && p?.a) return { teacherId: p.t, academyId: p.a };
  } catch {
    /* 쿠키 접근 불가 시 무시 */
  }
  const p = verifyToken<{ t: string; a: string }>(fallbackToken);
  if (p?.t && p?.a) return { teacherId: p.t, academyId: p.a };
  return null;
}
