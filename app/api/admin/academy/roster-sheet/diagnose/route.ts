import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { DEFAULT_TAB_PATTERN, extractSpreadsheetId, formatTabName } from "@/lib/google-sheet";
import { fetchSheetValues, SheetAccessError } from "@/lib/google-sheets-api";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) {
    return NextResponse.json({ status: "invalid", message: "?url=<구글시트 링크> 필요" }, { status: 400 });
  }
  const spreadsheetId = extractSpreadsheetId(url);
  if (!spreadsheetId) {
    return NextResponse.json({ status: "invalid_url" }, { status: 400 });
  }

  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const tabPattern = req.nextUrl.searchParams.get("tabPattern") || DEFAULT_TAB_PATTERN;
  const tabName = formatTabName(tabPattern, new Date());

  let headers: string[];
  let rows: string[][];
  try {
    ({ headers, rows } = await fetchSheetValues(spreadsheetId, tabName));
  } catch (err) {
    if (err instanceof SheetAccessError) {
      return NextResponse.json({ status: err.code, tabName }, { status: 400 });
    }
    return NextResponse.json({ status: "fetch_error" }, { status: 502 });
  }
  const nameCol = headers.findIndex((h) => h.includes("이름"));
  const phoneCol = headers.findIndex((h) => h.includes("전화"));
  if (nameCol === -1 || phoneCol === -1) {
    return NextResponse.json({ status: "columns_not_found", headers });
  }

  const sheetPhoneToNames = new Map<string, string[]>();
  for (const r of rows) {
    const name = r[nameCol]?.toString().trim();
    const phone = r[phoneCol]?.toString().replace(/\D/g, "");
    if (!name || phone.length < 4) continue;
    const list = sheetPhoneToNames.get(phone) ?? [];
    list.push(name);
    sheetPhoneToNames.set(phone, list);
  }

  const { data: students, error } = await supabase
    .from("students")
    .select("id,name,phone_full,status")
    .eq("academy_id", academy.id);
  if (error) return NextResponse.json({ status: "error" }, { status: 500 });

  const byPhone = new Map<string, { id: string; name: string; status: string }[]>();
  for (const s of students ?? []) {
    if (!s.phone_full) continue;
    const list = byPhone.get(s.phone_full) ?? [];
    list.push(s);
    byPhone.set(s.phone_full, list);
  }

  const dupGroups = [...byPhone.entries()].filter(
    ([, arr]) => arr.length > 1 && new Set(arr.map((s) => s.name)).size === 1
  );

  const report = dupGroups.map(([phone, dbRows]) => {
    const sheetNames = sheetPhoneToNames.get(phone) ?? [];
    const distinctSheetNames = [...new Set(sheetNames)];
    return {
      phone,
      dbName: dbRows[0].name,
      dbIds: dbRows.map((r) => r.id),
      sheetNames: distinctSheetNames,
      verdict:
        distinctSheetNames.length >= 2
          ? `시트엔 ${distinctSheetNames.join(", ")} — 두 번째 이름으로 바꿔야 함`
          : distinctSheetNames.length === 1
            ? "시트에도 한 이름뿐 — 진짜 중복, 합쳐도 됨"
            : "시트에서 이 번호를 못 찾음 (휴원했거나 번호 변경됨)",
    };
  });

  return NextResponse.json({ status: "ok", tabName, totalDupGroups: dupGroups.length, report });
}
