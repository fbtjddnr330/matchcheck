import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function POST(req: NextRequest) {
  const { slug, last4 } = await req.json();

  if (typeof slug !== "string" || !/^[0-9]{4}$/.test(last4)) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const supabase = supabaseAdmin();

  const { data: academy } = await supabase
    .from("academies")
    .select("id")
    .eq("slug", slug)
    .single();

  if (!academy) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { data: students } = await supabase
    .from("students")
    .select("id, name")
    .eq("academy_id", academy.id)
    .eq("phone_last4", last4);

  if (!students || students.length === 0) {
    return NextResponse.json({ status: "not_found" });
  }

  if (students.length > 1) {
    return NextResponse.json({ status: "multiple", students });
  }

  const student = students[0];
  const { data: checkin } = await supabase
    .from("checkins")
    .insert({ student_id: student.id, academy_id: academy.id })
    .select("checked_in_at")
    .single();

  return NextResponse.json({
    status: "single",
    student,
    checkedInAt: checkin?.checked_in_at,
  });
}
