import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

const FIELD_TYPES = ["text", "select", "checkbox"] as const;

export async function GET() {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { data } = await supabase
    .from("academy_field_defs")
    .select("id, key, label, field_type, options, sort_order")
    .eq("academy_id", academy.id)
    .order("sort_order");

  return NextResponse.json({ status: "ok", fields: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { label, fieldType, options } = await req.json();
  if (
    typeof label !== "string" ||
    !label.trim() ||
    !FIELD_TYPES.includes(fieldType)
  ) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  if (
    fieldType === "select" &&
    (!Array.isArray(options) || options.some((o) => typeof o !== "string") || options.length === 0)
  ) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const key = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (!key) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { count } = await supabase
    .from("academy_field_defs")
    .select("id", { count: "exact", head: true })
    .eq("academy_id", academy.id);

  const { data, error } = await supabase
    .from("academy_field_defs")
    .insert({
      academy_id: academy.id,
      key,
      label: label.trim(),
      field_type: fieldType,
      options: fieldType === "select" ? options : null,
      sort_order: count ?? 0,
    })
    .select("id, key, label, field_type, options, sort_order")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ status: "duplicate" }, { status: 409 });
    }
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok", field: data });
}
