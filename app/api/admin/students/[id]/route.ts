import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";

async function myAcademyId(userId: string) {
  const supabase = supabaseAdmin();
  const { data } = await supabase
    .from("academies")
    .select("id")
    .eq("owner_user_id", userId)
    .maybeSingle();
  return data?.id ?? null;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { name, phone } = await req.json();

  if (typeof name !== "string" || typeof phone !== "string" || !name.trim()) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) {
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  const academyId = await myAcademyId(user.id);
  if (!academyId) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("students")
    .update({
      name: name.trim(),
      phone_last4: digits.slice(-4),
      phone_full: digits,
    })
    .eq("id", id)
    .eq("academy_id", academyId);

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
  const { data: academy } = await supabase
    .from("academies")
    .select("id")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!academy) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  await supabase
    .from("students")
    .delete()
    .eq("id", id)
    .eq("academy_id", academy.id);

  return NextResponse.json({ status: "ok" });
}
