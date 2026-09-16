import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

type ClassTeacherRow = { teacher_id: string; teachers: { name: string } | null };

export async function GET() {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { data } = await supabase
    .from("classes")
    .select("id, name, sort_order, class_teachers(teacher_id, teachers(name))")
    .eq("academy_id", academy.id)
    .order("sort_order");

  const classes = (data ?? []).map((c) => {
    const rows = (c.class_teachers ?? []) as unknown as ClassTeacherRow[];
    return {
      id: c.id,
      name: c.name,
      sortOrder: c.sort_order,
      teacherIds: rows.map((r) => r.teacher_id),
      teacherNames: rows.map((r) => r.teachers?.name ?? "").filter(Boolean),
    };
  });

  return NextResponse.json({ status: "ok", classes });
}

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { name, teacherIds } = await req.json();
  if (typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  const ids = Array.isArray(teacherIds)
    ? teacherIds.filter((id): id is string => typeof id === "string")
    : [];

  const { count } = await supabase
    .from("classes")
    .select("id", { count: "exact", head: true })
    .eq("academy_id", academy.id);

  const { data, error } = await supabase
    .from("classes")
    .insert({ academy_id: academy.id, name: name.trim(), sort_order: count ?? 0 })
    .select("id, name, sort_order")
    .single();

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  if (ids.length > 0) {
    await supabase
      .from("class_teachers")
      .insert(ids.map((teacherId) => ({ class_id: data.id, teacher_id: teacherId })));
  }

  return NextResponse.json({
    status: "ok",
    class: { id: data.id, name: data.name, sortOrder: data.sort_order, teacherIds: ids },
  });
}
