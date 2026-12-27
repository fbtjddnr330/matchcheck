// 이번 주기에 배정된(state=pending) 학생이 있는 강사들에게 카톡 '나에게 보내기'로
// "오늘 입력할 학생 N명 + 링크" 발송. 매치AI digest 패턴의 간단 버전(0명이면 안 보냄).
import { supabaseAdmin } from "@/lib/supabase-admin";
import { teacherAccessToken, sendMemo } from "@/lib/kakao";
import { signToken } from "@/lib/sign";

export async function sendFeedbackLinks(
  academyId: string,
  cycle: string,
  baseUrl: string
): Promise<{ sent: number; skipped: number; notConnected: string[] }> {
  const db = supabaseAdmin();

  const { data: rows } = await db
    .from("feedback_cycles")
    .select("assigned_teacher_id")
    .eq("academy_id", academyId)
    .eq("cycle", cycle)
    .eq("state", "pending")
    .not("assigned_teacher_id", "is", null);

  // 강사별 미입력 학생 수 집계
  const counts = new Map<string, number>();
  for (const r of rows ?? []) {
    const t = r.assigned_teacher_id as string;
    counts.set(t, (counts.get(t) ?? 0) + 1);
  }

  let sent = 0;
  let skipped = 0;
  const notConnected: string[] = [];

  for (const [teacherId, n] of counts) {
    if (n <= 0) continue;
    const at = await teacherAccessToken(teacherId);
    if (!at) {
      notConnected.push(teacherId);
      skipped += 1;
      continue;
    }
    const link = `${baseUrl}/t/feedback?s=${encodeURIComponent(
      signToken({ t: teacherId, a: academyId }, 60 * 60 * 48)
    )}`;
    try {
      await sendMemo(at, {
        text: `[매치케어] 오늘 입력할 학생 ${n}명이 있어요.\n잠깐 시간 날 때 아래 링크에서 입력해 주세요 🙌`,
        url: link,
        button: "입력하러 가기",
      });
      sent += 1;
    } catch {
      skipped += 1;
    }
  }

  return { sent, skipped, notConnected };
}
