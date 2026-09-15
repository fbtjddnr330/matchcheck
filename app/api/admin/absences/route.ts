import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

export async function GET(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const date = req.nextUrl.searchParams.get("date");
  const studentId = req.nextUrl.searchParams.get("studentId");

  let query = supabase
    .from("absences")
    .select("id, student_id, date, reason, makeup_date, makeup_completed")
    .eq("academy_id", academy.id)
    .order("date", { ascending: false });

  if (date) query = query.eq("date", date);
  if (studentId) query = query.eq("student_id", studentId);

  const { data } = await query;
  return NextResponse.json({ status: "ok", absences: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { studentId, date, reason, makeupDate, makeupCompleted } = await req.json();
  if (typeof studentId !== "string" || typeof date !== "string") {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data: student } = await supabase
    .from("students")
    .select("id")
    .eq("id", studentId)
    .eq("academy_id", academy.id)
    .maybeSingle();

  if (!student) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { data, error } = await supabase
    .from("absences")
    .upsert(
      {
        academy_id: academy.id,
        student_id: studentId,
        date,
        reason: typeof reason === "string" && reason.trim() ? reason.trim() : null,
        makeup_date:
          typeof makeupDate === "string" && makeupDate.trim() ? makeupDate : null,
        makeup_completed: makeupCompleted === true,
      },
      { onConflict: "student_id,date" }
    )
    .select("id, student_id, date, reason, makeup_date, makeup_completed")
    .single();

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok", absence: data });
}
