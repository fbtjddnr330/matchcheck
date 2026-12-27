// 급수(기술) 승급 판정 — 순수 로직. I/O 없음.
// 규칙(사용자 확정): 노래 맞춰 각 기술 32박자씩 연결 수행.
//   기술당 틀림 <= pass_threshold 면 통과 (주니어 10·9급=2, 그 외=1 → level_skills.pass_threshold 에 저장).
//   기술 4개 전부 통과 + 연결 OK → 승급.

export type GradeTrack = "junior" | "demo" | "athlete";

export type LevelSkill = {
  id: string;
  track: GradeTrack;
  level: number;
  slot: number;
  skill_name: string;
  pass_threshold: number;
};

// custom_fields['급수'] 값에서 급수 숫자 뽑기. "10급" / "10" / "10 급" → 10. 못 읽으면 null.
export function parseLevel(custom_fields: unknown): number | null {
  if (!custom_fields || typeof custom_fields !== "object") return null;
  const raw = (custom_fields as Record<string, unknown>)["급수"];
  if (raw == null) return null;
  const m = String(raw).match(/\d+/);
  if (!m) return null;
  const n = parseInt(m[0], 10);
  return n >= 1 && n <= 10 ? n : null;
}

// custom_fields['급수'] 텍스트에서 트랙 뽑기. "주니어6" → junior, "시범단6" → demo. 못 읽으면 null.
// grade_track 컬럼이 비어있을 때의 폴백으로 씀(시트엔 "주니어6" 한 칸에 트랙+급수가 같이 들어옴).
export function parseTrack(custom_fields: unknown): GradeTrack | null {
  if (!custom_fields || typeof custom_fields !== "object") return null;
  const raw = (custom_fields as Record<string, unknown>)["급수"];
  if (raw == null) return null;
  const s = String(raw);
  if (s.includes("선수단") || s.includes("선수")) return "athlete";
  if (s.includes("시범단") || s.includes("시범")) return "demo";
  if (s.includes("주니어")) return "junior";
  return null;
}

export function isPassed(missCount: number, passThreshold: number): boolean {
  return missCount <= passThreshold;
}

// 기술별 최신 틀린횟수 맵으로 승급 가능 여부 계산.
// skills = 해당 급수의 기술 4개(level_skills), latestMiss = {level_skill_id: miss_count}
export function evaluatePromotion(
  skills: LevelSkill[],
  latestMiss: Record<string, number | undefined>,
  connectionOk: boolean | null | undefined
): { passedCount: number; total: number; promotable: boolean } {
  const total = skills.length;
  let passedCount = 0;
  for (const s of skills) {
    const miss = latestMiss[s.id];
    if (miss != null && isPassed(miss, s.pass_threshold)) passedCount += 1;
  }
  const promotable = total > 0 && passedCount === total && connectionOk === true;
  return { passedCount, total, promotable };
}

// 현재 주기 'YYYY-MM' (KST 기준). UTC toISOString 쓰면 한국 새벽에 하루/한달 밀릴 수 있어 Asia/Seoul 로 계산.
export function currentCycle(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "0000";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${y}-${m}`;
}
