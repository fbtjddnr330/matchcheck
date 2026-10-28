import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const checkedInAt = body.checkedInAt;
  if (
    typeof checkedInAt !== "string" ||
    Number.isNaN(Date.parse(checkedInAt)) ||
    new Date(checkedInAt) > new Date()
  ) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { error } = await supabase
    .from("checkins")
    .update({ checked_in_at: checkedInAt })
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
