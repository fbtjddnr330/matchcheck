import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { kstDateRangeIso } from "@/lib/kst";

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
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

  const { startIso, endIso } = kstDateRangeIso(date);

  const { data: checkins, error } = await supabase
    .from("checkins")
    .select("id, student_id, checked_in_at, students(name, phone_last4)")
    .eq("academy_id", result.academy.id)
    .gte("checked_in_at", startIso)
    .lt("checked_in_at", endIso)
    .order("checked_in_at", { ascending: false });

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({
    status: "ok",
    checkins: (checkins ?? []).map((c) => ({
      id: c.id,
      studentId: c.student_id,
      checkedInAt: c.checked_in_at,
      studentName: (c.students as unknown as { name: string } | null)?.name ?? "알 수 없음",
      phoneLast4: (c.students as unknown as { phone_last4: string } | null)?.phone_last4 ?? "",
    })),
  });
}
