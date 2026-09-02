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

  const academyId = await myAcademyId(user.id);
  if (!academyId) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const supabase = supabaseAdmin();
  const { error } = await supabase.from("students").insert({
    academy_id: academyId,
    name: name.trim(),
    phone_last4: digits.slice(-4),
    phone_full: digits,
  });

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok" });
}
