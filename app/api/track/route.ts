import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

const VALID_TYPES = ["landing_visit", "signup_started", "signup_completed"];

export async function POST(req: NextRequest) {
  const { type, academyId } = await req.json();

  if (typeof type !== "string" || !VALID_TYPES.includes(type)) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const supabase = supabaseAdmin();
  await supabase
    .from("events")
    .insert({ type, academy_id: academyId ?? null });

  return NextResponse.json({ status: "ok" });
}
