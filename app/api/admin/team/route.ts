import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { canManageTeam } from "@/lib/entitlements";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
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

  const { data: members } = await supabase
    .from("academy_members")
    .select("id, email, role, invited_at, joined_at")
    .eq("academy_id", result.academy.id)
    .order("role", { ascending: true })
    .order("invited_at", { ascending: true });

  return NextResponse.json({ status: "ok", members: members ?? [] });
}

export async function POST(req: NextRequest) {
  const { email } = await req.json();

  if (typeof email !== "string" || !EMAIL_RE.test(email.trim())) {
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
  if (result.role !== "owner" || !canManageTeam(result.academy)) {
    return NextResponse.json({ status: "forbidden" }, { status: 403 });
  }

  const { error } = await supabase.from("academy_members").insert({
    academy_id: result.academy.id,
    email: email.trim().toLowerCase(),
    role: "staff",
  });

  if (error) {
    return NextResponse.json({ status: "duplicate" }, { status: 409 });
  }

  return NextResponse.json({ status: "ok" });
}

export async function DELETE(req: NextRequest) {
  const { memberId } = await req.json();

  if (typeof memberId !== "string") {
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
  if (result.role !== "owner" || !canManageTeam(result.academy)) {
    return NextResponse.json({ status: "forbidden" }, { status: 403 });
  }

  await supabase
    .from("academy_members")
    .delete()
    .eq("id", memberId)
    .eq("academy_id", result.academy.id)
    .eq("role", "staff");

  return NextResponse.json({ status: "ok" });
}
