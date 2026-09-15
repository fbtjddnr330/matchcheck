import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { performCheckin } from "@/lib/checkin";

export async function POST(req: NextRequest) {
  const { slug, last4 } = await req.json();

  if (typeof slug !== "string" || !/^[0-9]{4}$/.test(last4)) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const supabase = supabaseAdmin();

  const { data: academy } = await supabase
    .from("academies")
    .select("id, notifications_enabled")
    .eq("slug", slug)
    .single();

  if (!academy) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { data: students } = await supabase
    .from("students")
    .select("id, name, phone_full")
    .eq("academy_id", academy.id)
    .eq("phone_last4", last4)
    .neq("status", "withdrawn");

  if (!students || students.length === 0) {
    return NextResponse.json({ status: "not_found" });
  }

  if (students.length > 1) {
    return NextResponse.json({
      status: "multiple",
      students: students.map((s) => ({ id: s.id, name: s.name })),
    });
  }

  const student = students[0];
  const result = await performCheckin(
    supabase,
    academy.id,
    student,
    false,
    academy.notifications_enabled === true
  );

  return NextResponse.json(result);
}
