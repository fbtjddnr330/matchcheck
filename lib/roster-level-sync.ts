import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchSheetValues } from "./google-sheets-api";
import { extractSpreadsheetId, formatTabName, DEFAULT_TAB_PATTERN } from "./google-sheet";
import { parseTrack } from "./grading";

// 자동(크론) 전용 "급수만" 동기화. 수동 시트 동기화와 달리 신규 추가/휴원 처리는 하지 않고,
// 연결된 시트의 이번 달 탭에서 급수 값만 읽어 기존 학생의 custom_fields['급수']를 갱신한다.
// (매일 자동으로 돌려도 명단이 멋대로 바뀌지 않도록 안전하게 제한)

const NAME_KEYWORDS = ["이름", "성명", "학생명", "학생", "name"];

type AcademyRosterConfig = {
  id: string;
  roster_sheet_url: string | null;
  roster_sheet_tab_pattern: string | null;
  roster_sheet_name_col: number | null;
  roster_sheet_phone_col: number | null;
};

type ExistingStudent = {
  id: string;
  name: string;
  phone_full: string | null;
  custom_fields: Record<string, string | boolean> | null;
  grade_track: "junior" | "demo" | "athlete" | null;
};

function digits(s: string): string {
  return (s ?? "").replace(/\D/g, "");
}

export async function syncRosterLevelsForAcademy(
  supabase: SupabaseClient,
  academy: AcademyRosterConfig
): Promise<{ updated: number; skipped?: string }> {
  if (!academy.roster_sheet_url) return { updated: 0, skipped: "no_sheet_url" };
  const spreadsheetId = extractSpreadsheetId(academy.roster_sheet_url);
  if (!spreadsheetId) return { updated: 0, skipped: "bad_url" };

  const tabName = formatTabName(
    academy.roster_sheet_tab_pattern ?? DEFAULT_TAB_PATTERN,
    new Date()
  );
  const { headers, rows } = await fetchSheetValues(spreadsheetId, tabName);

  const nameCol =
    academy.roster_sheet_name_col ??
    headers.findIndex((h) => NAME_KEYWORDS.some((k) => h.toLowerCase() === k.toLowerCase()));
  const phoneCol =
    academy.roster_sheet_phone_col ??
    headers.findIndex((h) => h.includes("전화") || h.toLowerCase().includes("phone"));
  const levelCol = headers.findIndex((h) => h.includes("급수"));
  if (nameCol < 0 || phoneCol < 0 || levelCol < 0) return { updated: 0, skipped: "no_level_col" };

  const incoming = rows
    .map((r) => ({
      name: (r[nameCol] ?? "").trim(),
      phone_full: digits(r[phoneCol] ?? ""),
      level: (r[levelCol] ?? "").toString().trim(),
    }))
    .filter((s) => s.name && s.phone_full.slice(-4).length === 4 && s.level);

  if (incoming.length === 0) return { updated: 0, skipped: "no_rows" };

  const { data: existing, error } = await supabase
    .from("students")
    .select("id, name, phone_full, custom_fields, grade_track")
    .eq("academy_id", academy.id);
  if (error) return { updated: 0, skipped: "db_error" };

  const byKey = new Map<string, ExistingStudent>();
  for (const e of (existing ?? []) as ExistingStudent[]) {
    if (e.phone_full) byKey.set(`${e.phone_full}|${e.name}`, e);
  }

  let updated = 0;
  for (const s of incoming) {
    const match = byKey.get(`${s.phone_full}|${s.name}`);
    if (!match) continue;
    const current = (match.custom_fields ?? {})["급수"];
    // "주니어6" 텍스트에서 트랙(주니어/시범단)도 함께 뽑아 grade_track 채움(급수평가가 이 칸을 씀)
    const track = parseTrack({ 급수: s.level });
    const trackChanged = track != null && match.grade_track !== track;
    if (current === s.level && !trackChanged) continue;
    // 급수만 머지 — 픽업여부·반배정 등 다른 custom_fields는 보존
    const merged = { ...(match.custom_fields ?? {}), 급수: s.level };
    const patch: { custom_fields: typeof merged; grade_track?: "junior" | "demo" | "athlete" } = {
      custom_fields: merged,
    };
    if (track != null) patch.grade_track = track;
    const { error: upErr } = await supabase
      .from("students")
      .update(patch)
      .eq("id", match.id);
    if (!upErr) updated++;
  }
  return { updated };
}
