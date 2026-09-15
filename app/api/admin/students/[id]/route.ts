import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

const STATUS_VALUES = ["active", "paused", "withdrawn"] as const;
type StudentStatus = (typeof STATUS_VALUES)[number];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { name, phone, status, classId, customFields } = await req.json();

  if (typeof name !== "string" || typeof phone !== "string" || !name.trim()) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  if (status !== undefined && !STATUS_VALUES.includes(status)) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  if (
    customFields !== undefined &&
    (typeof customFields !== "object" || customFields === null || Array.isArray(customFields))
  ) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const update: Record<string, unknown> = {
    name: name.trim(),
    phone_last4: digits.slice(-4),
    phone_full: digits,
  };
  if (status !== undefined) {
    update.status = status;
    update.status_changed_at = new Date().toISOString();
  }
  if (classId !== undefined) {
    update.class_id = typeof classId === "string" ? classId : null;
  }
  if (customFields !== undefined) {
    update.custom_fields = customFields;
  }

  const { error } = await supabase
    .from("students")
    .update(update)
    .eq("id", id)
    .eq("academy_id", academy.id);

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok" });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const withdrawnStatus: StudentStatus = "withdrawn";
  await supabase
    .from("students")
    .update({ status: withdrawnStatus, status_changed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("academy_id", academy.id);

  return NextResponse.json({ status: "ok" });
}
