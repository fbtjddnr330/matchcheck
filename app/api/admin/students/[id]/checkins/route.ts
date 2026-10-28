import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { performCheckin } from "@/lib/checkin";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const checkedInAt = typeof body.checkedInAt === "string" ? body.checkedInAt : undefined;
  if (checkedInAt && (Number.isNaN(Date.parse(checkedInAt)) || new Date(checkedInAt) > new Date())) {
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
  const { academy } = result;

  const { data: student } = await supabase
    .from("students")
    .select("id, name, phone_full")
    .eq("id", id)
    .eq("academy_id", academy.id)
    .maybeSingle();

  if (!student) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  // Admin-side manual check-ins (today's quick-add or a backfilled past date)
  // never notify — only an actual kiosk tap should trigger the parent alimtalk.
  const checkinResult = await performCheckin(supabase, academy.id, student, true, false, checkedInAt);

  return NextResponse.json(checkinResult);
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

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
  const { academy } = result;

  const { data: student } = await supabase
    .from("students")
    .select("id, name")
    .eq("id", id)
    .eq("academy_id", academy.id)
    .maybeSingle();

  if (!student) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { data: checkins } = await supabase
    .from("checkins")
    .select("checked_in_at")
    .eq("student_id", id)
    .eq("academy_id", academy.id)
    .order("checked_in_at", { ascending: false });

  const rows = checkins ?? [];

  const monthlyCounts = new Map<string, number>();
  for (const c of rows) {
    const month = c.checked_in_at.slice(0, 7); // "2026-08"
    monthlyCounts.set(month, (monthlyCounts.get(month) ?? 0) + 1);
  }

  return NextResponse.json({
    status: "ok",
    studentName: student.name,
    total: rows.length,
    checkedInAt: rows.map((c) => c.checked_in_at),
    monthly: Array.from(monthlyCounts.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, count]) => ({ month, count })),
  });
}
