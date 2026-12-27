// 앱에서 고친 급수를 관리자 시트의 '급수' 열에 되돌려쓴다(best-effort).
// 이름+전화로 이번 달 탭에서 행을 찾아 해당 셀만 업데이트. 실패해도 호출측 DB 수정은 유지.
import { fetchSheetRaw, updateSheetCell } from "./google-sheets-api";
import { extractSpreadsheetId, formatTabName, DEFAULT_TAB_PATTERN } from "./google-sheet";

const NAME_KEYWORDS = ["이름", "성명", "학생명", "학생", "name"];

export type SheetWriteAcademy = {
  roster_sheet_url: string | null;
  roster_sheet_tab_pattern: string | null;
  roster_sheet_name_col: number | null;
  roster_sheet_phone_col: number | null;
};

function digits(s: string): string {
  return (s ?? "").replace(/\D/g, "");
}

// 0-based 열 인덱스 → A1 열문자 (A, B, …, Z, AA …)
function colLetter(i: number): string {
  let n = i, s = "";
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

export type WriteResult =
  | { ok: true; cell: string }
  | { ok: false; reason: string };

export async function writeStudentLevelToSheet(
  academy: SheetWriteAcademy,
  name: string,
  phoneFull: string | null,
  levelText: string
): Promise<WriteResult> {
  if (!academy.roster_sheet_url) return { ok: false, reason: "no_sheet" };
  const spreadsheetId = extractSpreadsheetId(academy.roster_sheet_url);
  if (!spreadsheetId) return { ok: false, reason: "bad_url" };
  if (!levelText.trim()) return { ok: false, reason: "no_value" };

  const tabName = formatTabName(academy.roster_sheet_tab_pattern ?? DEFAULT_TAB_PATTERN, new Date());

  let raw: string[][];
  try {
    raw = await fetchSheetRaw(spreadsheetId, tabName);
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "fetch_failed" };
  }
  if (raw.length < 2) return { ok: false, reason: "empty" };

  const headers = raw[0].map((h) => (h ?? "").toString().trim());
  const nameCol =
    academy.roster_sheet_name_col ??
    headers.findIndex((h) => NAME_KEYWORDS.some((k) => h.toLowerCase() === k.toLowerCase()));
  const phoneCol =
    academy.roster_sheet_phone_col ??
    headers.findIndex((h) => h.includes("전화") || h.toLowerCase().includes("phone"));
  const levelCol = headers.findIndex((h) => h.includes("급수"));
  if (nameCol < 0 || levelCol < 0) return { ok: false, reason: "no_col" };

  const phoneDigits = digits(phoneFull ?? "");
  // raw[0]=1행(헤더). i는 raw 인덱스 → 시트행 = i+1.
  let found = -1;
  for (let i = 1; i < raw.length; i++) {
    const r = raw[i];
    const rn = (r[nameCol] ?? "").toString().trim();
    const rp = phoneCol >= 0 ? digits((r[phoneCol] ?? "").toString()) : "";
    const nameMatch = rn === name;
    const phoneMatch = !phoneDigits || !rp ? false : rp === phoneDigits || rp.slice(-8) === phoneDigits.slice(-8);
    // 전화 있으면 전화+이름, 없으면 이름만
    if ((phoneDigits && rp && phoneMatch && nameMatch) || (!phoneDigits && nameMatch)) {
      found = i;
      break;
    }
  }
  // 전화 매칭 실패 시 이름만으로 한 번 더(동명이인 없을 때 안전망)
  if (found < 0) {
    const nameOnly = [];
    for (let i = 1; i < raw.length; i++) {
      if ((raw[i][nameCol] ?? "").toString().trim() === name) nameOnly.push(i);
    }
    if (nameOnly.length === 1) found = nameOnly[0];
  }
  if (found < 0) return { ok: false, reason: "row_not_found" };

  const cell = `'${tabName}'!${colLetter(levelCol)}${found + 1}`;
  try {
    await updateSheetCell(spreadsheetId, cell, levelText);
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "write_failed" };
  }
  return { ok: true, cell };
}
