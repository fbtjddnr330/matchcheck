import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";

function randomSlug() {
  return Math.random().toString(36).slice(2, 10);
}

export async function POST(req: NextRequest) {
  const { name, contactPhone } = await req.json();
  const phoneDigits = typeof contactPhone === "string" ? contactPhone.replace(/\D/g, "") : "";

  if (typeof name !== "string" || !name.trim() || phoneDigits.length < 10) {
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

  const { data: existing } = await supabase
    .from("academies")
    .select("id, slug")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ status: "ok", academyId: existing.id, slug: existing.slug });
  }

  const slug = randomSlug();
  const { data: academy, error } = await supabase
    .from("academies")
    .insert({
      slug,
      name: name.trim(),
      owner_user_id: user.id,
      owner_email: user.email,
      contact_phone: typeof contactPhone === "string" ? contactPhone : null,
    })
    .select("id, slug")
    .single();

  if (error || !academy) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  await supabase
    .from("events")
    .insert({ type: "signup_started", academy_id: academy.id });

  return NextResponse.json({ status: "ok", academyId: academy.id, slug: academy.slug });
}
