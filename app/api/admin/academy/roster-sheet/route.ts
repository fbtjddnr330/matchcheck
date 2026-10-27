import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { DEFAULT_TAB_PATTERN, extractSpreadsheetId, formatTabName } from "@/lib/google-sheet";
import { fetchSheetValues, SheetAccessError } from "@/lib/google-sheets-api";

export async function POST(req: NextRequest) {
  const { url, tabPattern } = await req.json();

  if (typeof url !== "string") {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  const spreadsheetId = extractSpreadsheetId(url);
  if (!spreadsheetId) {
    return NextResponse.json({ status: "invalid_url" }, { status: 400 });
  }

  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) {
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  const supabase = supabaseAdmin();
  const result = await getAcademyForUser(supabase, user.id, user.email ?? null);
  if (!result) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const pattern = typeof tabPattern === "string" && tabPattern.trim() ? tabPattern : DEFAULT_TAB_PATTERN;
  const tabName = formatTabName(pattern, new Date());

  try {
    const { headers, rows } = await fetchSheetValues(spreadsheetId, tabName);
    return NextResponse.json({
      status: "ok",
      headers,
      rows: rows.slice(0, 2000),
      tabName,
      academyNameCol: result.academy.roster_sheet_name_col,
      academyPhoneCol: result.academy.roster_sheet_phone_col,
    });
  } catch (err) {
    if (err instanceof SheetAccessError) {
      if (err.code === "no_access") {
        return NextResponse.json({ status: "no_access" }, { status: 403 });
      }
      return NextResponse.json({ status: "tab_not_found", tabName }, { status: 404 });
    }
    return NextResponse.json({ status: "fetch_error" }, { status: 502 });
  }
}
