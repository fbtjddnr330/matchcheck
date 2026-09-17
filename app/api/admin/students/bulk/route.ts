import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";

type IncomingStudent = {
  name: string;
  phone: string;
  status?: "active" | "paused";
  classIds?: string[];
  customFields?: Record<string, string | boolean>;
};

function last4(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.slice(-4);
}

export async function POST(req: NextRequest) {
  const { students } = await req.json();

  if (!Array.isArray(students)) {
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
  const { academy } = result;

  const incoming = (students as IncomingStudent[]).filter(
    (s) => s.name?.trim() && last4(s.phone ?? "").length === 4
  );
  const rows = incoming.map((s) => ({
    academy_id: academy.id,
    name: s.name.trim(),
    phone_last4: last4(s.phone),
    phone_full: s.phone.replace(/\D/g, ""),
    status: s.status === "paused" ? "paused" : "active",
    custom_fields: s.customFields ?? {},
  }));

  if (rows.length === 0) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data: inserted, error } = await supabase
    .from("students")
    .insert(rows)
    .select("id");

  if (error || !inserted) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  const studentClassRows = inserted.flatMap((row, i) =>
    (incoming[i].classIds ?? []).map((classId) => ({
      student_id: row.id,
      class_id: classId,
    }))
  );
  if (studentClassRows.length > 0) {
    await supabase.from("student_classes").insert(studentClassRows);
  }

  const { count } = await supabase
    .from("students")
    .select("id", { count: "exact", head: true })
    .eq("academy_id", academy.id);

  await supabase
    .from("academies")
    .update({ student_count: count })
    .eq("id", academy.id);

  return NextResponse.json({ status: "ok", count: rows.length });
}
