import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { performCheckin } from "@/lib/checkin";

export async function POST(req: NextRequest) {
  const { slug, studentId, force } = await req.json();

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

  const result = await performCheckin(
    supabase,
    academy.id,
    student,
    force === true
  );

  return NextResponse.json(result);
}
