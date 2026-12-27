// 강사 입력(아이 이야기 + 수업, 그리고 테스트 주차면 급수 진도)을 학부모용 따뜻한 메시지로.
// 기존 lib/gemini.ts generateFeedbackMessage 재활용(학습된 말투 프롬프트 지원).
import { generateFeedbackMessage } from "@/lib/gemini";

export type SkillProgress = {
  name: string;
  missCount: number | null;
  threshold: number;
  passed: boolean;
};

function buildSummary(input: {
  childNote: string | null;
  lessonNote: string | null;
  trackLabel: string;
  level: number | null;
  skills: SkillProgress[];
  promotable: boolean;
}): string {
  const lines: string[] = [];
  if (input.childNote?.trim()) lines.push(`[아이 모습] ${input.childNote.trim()}`);
  if (input.lessonNote?.trim()) lines.push(`[수업] ${input.lessonNote.trim()}`);

  // 테스트 주차: 급수 진도 데이터가 있으면 추가
  if (input.skills.some((s) => s.missCount != null)) {
    const sub: string[] = [];
    if (input.level) sub.push(`${input.trackLabel} ${input.level}급 점검:`);
    for (const s of input.skills) {
      if (s.missCount == null) continue;
      sub.push(`- ${s.name}: ${s.passed ? "통과" : "연습 필요"} (틀림 ${s.missCount})`);
    }
    if (input.promotable) sub.push("→ 승급 가능 단계!");
    if (sub.length) lines.push("[급수]\n" + sub.join("\n"));
  }
  return lines.join("\n");
}

export async function buildParentMessage(input: {
  studentName: string;
  academyName: string;
  promptTemplate?: string | null;
  childNote: string | null;
  lessonNote: string | null;
  trackLabel: string;
  level: number | null;
  skills: SkillProgress[];
  promotable: boolean;
}): Promise<string> {
  const keyword = buildSummary(input);
  return generateFeedbackMessage({
    studentName: input.studentName,
    academyName: input.academyName,
    templateType: "regular_feedback",
    keyword,
    promptTemplate: input.promptTemplate ?? null,
  });
}
