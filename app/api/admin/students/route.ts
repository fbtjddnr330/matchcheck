import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";

export async function POST(req: NextRequest) {
  const { name, phone } = await req.json();

  if (typeof name !== "string" || typeof phone !== "string") {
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

  const supabase = supabaseAdmin();
  const result = await getAcademyForUser(supabase, user.id, user.email ?? null);
  if (!result) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { error } = await supabase.from("students").insert({
    academy_id: result.academy.id,
    name: name.trim(),
    phone_last4: digits.slice(-4),
    phone_full: digits,
  });

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok" });
}
