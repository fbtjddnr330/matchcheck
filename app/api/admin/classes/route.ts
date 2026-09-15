import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

export async function GET() {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { data } = await supabase
    .from("classes")
    .select("id, name, teacher_id, teachers(name)")
    .eq("academy_id", academy.id)
    .order("name");

  const classes = (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    teacherId: c.teacher_id,
    teacherName: (c.teachers as unknown as { name: string } | null)?.name ?? null,
  }));

  return NextResponse.json({ status: "ok", classes });
}

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { name, teacherId } = await req.json();
  if (typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("classes")
    .insert({
      academy_id: academy.id,
      name: name.trim(),
      teacher_id: typeof teacherId === "string" ? teacherId : null,
    })
    .select("id, name, teacher_id")
    .single();

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok", class: data });
}
