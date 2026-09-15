import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";

const STATUS_VALUES = ["active", "paused", "withdrawn"] as const;
type StudentStatus = (typeof STATUS_VALUES)[number];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { name, phone, status } = await req.json();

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

  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) {
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  const supabase = supabaseAdmin();
  const result = await getAcademyForUser(supabase, user.id, user.email ?? null);
  if (!result) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const update: Record<string, unknown> = {
    name: name.trim(),
    phone_last4: digits.slice(-4),
    phone_full: digits,
  };
  if (status !== undefined) {
    update.status = status;
    update.status_changed_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("students")
    .update(update)
    .eq("id", id)
    .eq("academy_id", result.academy.id);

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

  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) {
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  const supabase = supabaseAdmin();
  const result = await getAcademyForUser(supabase, user.id, user.email ?? null);
  if (!result) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const withdrawnStatus: StudentStatus = "withdrawn";
  await supabase
    .from("students")
    .update({ status: withdrawnStatus, status_changed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("academy_id", result.academy.id);

  return NextResponse.json({ status: "ok" });
}
