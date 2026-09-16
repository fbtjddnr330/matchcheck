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

  const { name, teacherIds, sortOrder } = await req.json();
  if (typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  const ids = Array.isArray(teacherIds)
    ? teacherIds.filter((tid): tid is string => typeof tid === "string")
    : undefined;

  const update: Record<string, unknown> = { name: name.trim() };
  if (typeof sortOrder === "number") {
    update.sort_order = sortOrder;
  }

  const { error } = await supabase
    .from("classes")
    .update(update)
    .eq("id", id)
    .eq("academy_id", academy.id);

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  if (ids) {
    await supabase.from("class_teachers").delete().eq("class_id", id);
    if (ids.length > 0) {
      await supabase
        .from("class_teachers")
        .insert(ids.map((teacherId) => ({ class_id: id, teacher_id: teacherId })));
    }
  }

  return NextResponse.json({ status: "ok" });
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
    .from("classes")
    .delete()
    .eq("id", id)
    .eq("academy_id", academy.id);

  return NextResponse.json({ status: "ok" });
}
