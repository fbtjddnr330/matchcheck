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
    .select("name, checkin_mode")
    .eq("slug", slug)
    .single();

  if (!academy) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  return NextResponse.json({
    name: academy.name,
    checkinMode: academy.checkin_mode,
  });
}
