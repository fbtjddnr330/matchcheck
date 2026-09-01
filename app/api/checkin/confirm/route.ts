import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function POST(req: NextRequest) {
  const { slug, studentId } = await req.json();

  if (typeof slug !== "string" || typeof studentId !== "string") {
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

  const { data: student } = await supabase
    .from("students")
    .select("id, name")
    .eq("id", studentId)
    .eq("academy_id", academy.id)
    .single();

  if (!student) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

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
