import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

export async function GET() {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { data } = await supabase
    .from("teachers")
    .select("id, name")
    .eq("academy_id", academy.id)
    .order("name");

  return NextResponse.json({ status: "ok", teachers: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { name } = await req.json();
  if (typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("teachers")
    .insert({ academy_id: academy.id, name: name.trim() })
    .select("id, name")
    .single();

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok", teacher: data });
}
