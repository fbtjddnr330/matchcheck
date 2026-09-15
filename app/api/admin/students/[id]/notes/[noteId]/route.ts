import { NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; noteId: string }> }
) {
  const { id, noteId } = await params;
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  await supabase
    .from("student_notes")
    .delete()
    .eq("id", noteId)
    .eq("student_id", id)
    .eq("academy_id", academy.id);

  return NextResponse.json({ status: "ok" });
}
