import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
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
    .neq("status", "withdrawn")
    .order("name");

  return NextResponse.json({
    status: "ok",
    students: students ?? [],
  });
}
