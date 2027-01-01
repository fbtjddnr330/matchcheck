// 방학특강 스케줄표(요일×시간 그리드)에서 실제 배치 명단을 읽는다. 결제 적용월 추정보다 정확.
// dogfood: 반포 겨울방학 스케줄표. 멀티테넌트는 나중에 academy 컬럼으로.
import { fetchSheetRaw, SheetAccessError } from "@/lib/google-sheets-api";

const WINTER_SHEETS: Record<string, { id: string; tab: string }> = {
  // 점프파이어 반포원베일리점 → 점파 겨울방학 스케줄표
  "c348a2f4-5167-44c3-bfb6-8ccd6f2f8271": { id: "1ZFRdBjFk_hS5Os1CQ5e1QmBKdyGunXzwVtg51vZXsQ0", tab: "시트1" },
};
const TEACHERS = new Set(["지현우", "임예은"]);
const DAYS = new Set(["월요일", "화요일", "수요일", "목요일", "금요일", "토요일", "일요일"]);

export function hasWinterSheet(academyId: string): boolean {
  return !!WINTER_SHEETS[academyId];
}

export async function listWinterRoster(academyId: string) {
  const cfg = WINTER_SHEETS[academyId];
  if (!cfg) return { error: "이 학원은 방학특강 스케줄표가 연결 안 됐어요." };

  let raw: string[][];
  try {
    raw = await fetchSheetRaw(cfg.id, cfg.tab);
  } catch (e) {
    if (e instanceof SheetAccessError && e.code === "no_access") return { error: "방학특강 시트 접근 권한이 없어요(서비스계정 공유 필요)." };
    return { error: "방학특강 시트를 불러오지 못했어요." };
  }

  const nameRe = /^[가-힣]{2,5}(\(.*\))?$/;
  const placed = new Set<string>();
  let markerRow = -1;

  for (let i = 0; i < raw.length; i++) {
    const row = raw[i];
    if ((row[0] ?? "").trim().startsWith("■")) { markerRow = i; break; }
    // 학생 셀이 있는 줄 = 어느 칸이든 "10시"/"11시" 같은 시간 라벨이 있는 줄
    const isTimeRow = row.some((c) => /^\d+\s*시$/.test((c ?? "").trim()));
    if (!isTimeRow) continue;
    for (const cell of row) {
      const c = (cell ?? "").trim();
      if (!c || /^\d+\s*시$/.test(c)) continue;
      for (let tok of c.split(/\n/)) {
        tok = tok.replace(/✓/g, "").trim();
        if (!tok || TEACHERS.has(tok) || DAYS.has(tok)) continue;
        if (!nameRe.test(tok)) continue;
        placed.add(tok);
      }
    }
  }

  // "■ 결제완료 · 요일 미정" 아래 표 (학생 | 횟수권 | 결제 | 비고)
  const unassigned: { 이름: string; 횟수권: string; 비고: string }[] = [];
  if (markerRow >= 0) {
    for (let i = markerRow + 2; i < raw.length; i++) {
      const nm = (raw[i][0] ?? "").trim();
      if (!nm || nm === "학생") continue;
      if (!nameRe.test(nm)) break;
      unassigned.push({ 이름: nm, 횟수권: (raw[i][1] ?? "").trim(), 비고: (raw[i][3] ?? "").trim() });
    }
  }

  const all = new Set<string>([...placed, ...unassigned.map((u) => u.이름)]);
  return {
    방학특강_인원: all.size,
    배정된_명단: [...placed].sort(),
    요일미정_명단: unassigned,
    참고: "요일×시간 그리드에 배치된 학생 + 요일미정 대기. 배치표 기준이라 실제 신청자와 같음.",
  };
}
