import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { syncRosterLevelsForAcademy } from "@/lib/roster-level-sync";

// 매일 새벽 5시(KST) 자동 실행 — 연결된 시트가 있는 학원의 급수만 갱신한다.
// Vercel 크론은 CRON_SECRET이 있으면 Authorization: Bearer <CRON_SECRET> 를 자동으로 보낸다.
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  const supabase = supabaseAdmin();
  const { data: academies, error } = await supabase
    .from("academies")
    .select("id, roster_sheet_url, roster_sheet_tab_pattern, roster_sheet_name_col, roster_sheet_phone_col")
    .not("roster_sheet_url", "is", null);
  if (error) {
    return NextResponse.json({ status: "error", error: error.message }, { status: 500 });
  }

  const results: { academyId: string; updated?: number; skipped?: string; error?: string }[] = [];
  for (const a of academies ?? []) {
    try {
      const r = await syncRosterLevelsForAcademy(supabase, a);
      results.push({ academyId: a.id, ...r });
    } catch (e) {
      results.push({ academyId: a.id, error: e instanceof Error ? e.message : "error" });
    }
  }

  return NextResponse.json({ status: "ok", count: results.length, results });
}
