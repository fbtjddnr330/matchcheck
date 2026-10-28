import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const { checkedInAt, studentId } = body;

  const update: { checked_in_at?: string; student_id?: string } = {};

  if (checkedInAt !== undefined) {
    if (
      typeof checkedInAt !== "string" ||
      Number.isNaN(Date.parse(checkedInAt)) ||
      new Date(checkedInAt) > new Date()
    ) {
      return NextResponse.json({ status: "invalid" }, { status: 400 });
    }
    update.checked_in_at = checkedInAt;
  }

  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  if (studentId !== undefined) {
    if (typeof studentId !== "string") {
      return NextResponse.json({ status: "invalid" }, { status: 400 });
    }
    const { data: student } = await supabase
      .from("students")
      .select("id")
      .eq("id", studentId)
      .eq("academy_id", academy.id)
      .maybeSingle();
    if (!student) {
      return NextResponse.json({ status: "invalid" }, { status: 400 });
    }
    update.student_id = studentId;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { error } = await supabase
    .from("checkins")
    .update(update)
    .eq("id", id)
    .eq("academy_id", academy.id);

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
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
    .from("checkins")
    .delete()
    .eq("id", id)
    .eq("academy_id", academy.id);

  return NextResponse.json({ status: "ok" });
}
