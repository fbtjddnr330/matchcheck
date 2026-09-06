import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";

type IncomingStudent = { name: string; phone: string };

function last4(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.slice(-4);
}

export async function POST(req: NextRequest) {
  const { academyId, students } = await req.json();

  if (typeof academyId !== "string" || !Array.isArray(students)) {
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
  if (!result || result.academy.id !== academyId) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }
  const { academy } = result;

  const rows = (students as IncomingStudent[])
    .filter((s) => s.name?.trim() && last4(s.phone ?? "").length === 4)
    .map((s) => ({
      academy_id: academy.id,
      name: s.name.trim(),
      phone_last4: last4(s.phone),
      phone_full: s.phone.replace(/\D/g, ""),
    }));

  if (rows.length === 0) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { error } = await supabase.from("students").insert(rows);

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  await supabase
    .from("academies")
    .update({ student_count: rows.length })
    .eq("id", academy.id);

  await supabase
    .from("events")
    .insert({ type: "signup_completed", academy_id: academy.id });

  return NextResponse.json({ status: "ok", count: rows.length });
}
