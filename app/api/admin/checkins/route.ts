import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";
import { kstDateRangeIso } from "@/lib/kst";

const KST_WEEKDAY_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  weekday: "short",
});
const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function kstWeekday(iso: string): number {
  return WEEKDAY_INDEX[KST_WEEKDAY_FORMATTER.format(new Date(iso))];
}

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date");
  const weekdayParam = req.nextUrl.searchParams.get("weekday");

  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ status: "invalid" }, { status: 400 });
    }
    const { startIso, endIso } = kstDateRangeIso(date);
    const { data: checkins, error } = await supabase
      .from("checkins")
      .select("id, student_id, checked_in_at, students(name, phone_last4)")
      .eq("academy_id", academy.id)
      .gte("checked_in_at", startIso)
      .lt("checked_in_at", endIso)
      .order("checked_in_at", { ascending: false });
    if (error) return NextResponse.json({ status: "error" }, { status: 500 });
    return NextResponse.json({ status: "ok", checkins: formatCheckins(checkins ?? []) });
  }

  if (weekdayParam !== null) {
    const weekday = Number(weekdayParam);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
      return NextResponse.json({ status: "invalid" }, { status: 400 });
    }
    const { data: checkins, error } = await supabase
      .from("checkins")
      .select("id, student_id, checked_in_at, students(name, phone_last4)")
      .eq("academy_id", academy.id)
      .order("checked_in_at", { ascending: false })
      .limit(3000);
    if (error) return NextResponse.json({ status: "error" }, { status: 500 });
    const matching = (checkins ?? []).filter((c) => kstWeekday(c.checked_in_at) === weekday);
    return NextResponse.json({ status: "ok", checkins: formatCheckins(matching) });
  }

  return NextResponse.json({ status: "invalid" }, { status: 400 });
}

function formatCheckins(
  rows: { id: string; student_id: string; checked_in_at: string; students: unknown }[]
) {
  return rows.map((c) => ({
    id: c.id,
    studentId: c.student_id,
    checkedInAt: c.checked_in_at,
    studentName: (c.students as { name: string } | null)?.name ?? "알 수 없음",
    phoneLast4: (c.students as { phone_last4: string } | null)?.phone_last4 ?? "",
  }));
}
