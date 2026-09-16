import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { options } = await req.json();
  if (
    !Array.isArray(options) ||
    options.some((o) => typeof o !== "string" || !o.trim()) ||
    options.length === 0
  ) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("academy_field_defs")
    .update({ options: options.map((o: string) => o.trim()) })
    .eq("id", id)
    .eq("academy_id", academy.id)
    .eq("field_type", "select")
    .select("id, key, label, field_type, options, sort_order")
    .single();

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok", field: data });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  await supabase
    .from("academy_field_defs")
    .delete()
    .eq("id", id)
    .eq("academy_id", academy.id);

  return NextResponse.json({ status: "ok" });
}
