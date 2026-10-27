import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { parseRosterBuffer } from "@/lib/parse-roster";

export async function POST(req: NextRequest) {
  const { url } = await req.json();

  if (typeof url !== "string" || !/^https?:\/\//.test(url)) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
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

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  } catch {
    return NextResponse.json({ status: "fetch_error" }, { status: 502 });
  }
  if (!res.ok) {
    return NextResponse.json({ status: "fetch_error" }, { status: 502 });
  }

  try {
    const buf = await res.arrayBuffer();
    const { headers, rows } = parseRosterBuffer(buf, true);
    return NextResponse.json({
      status: "ok",
      headers,
      rows: rows.slice(0, 2000),
      academyNameCol: result.academy.roster_sheet_name_col,
      academyPhoneCol: result.academy.roster_sheet_phone_col,
    });
  } catch {
    return NextResponse.json({ status: "parse_error" }, { status: 400 });
  }
}
