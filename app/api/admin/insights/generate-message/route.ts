import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { generateFeedbackMessage } from "@/lib/gemini";

const TEMPLATE_TYPES = [
  "first_checkin",
  "absence_streak",
  "special_day",
  "regular_feedback",
] as const;

export async function POST(req: NextRequest) {
  const { studentId, templateType, keyword, daysSince } = await req.json();

  if (
    typeof studentId !== "string" ||
    !TEMPLATE_TYPES.includes(templateType) ||
    typeof keyword !== "string"
  ) {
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
  const { data: academy } = await supabase
    .from("academies")
    .select("id")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!academy) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { data: student } = await supabase
    .from("students")
    .select("id, name")
    .eq("id", studentId)
    .eq("academy_id", academy.id)
    .maybeSingle();

  if (!student) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  try {
    const draft = await generateFeedbackMessage({
      studentName: student.name,
      templateType,
      keyword,
      daysSince: typeof daysSince === "number" ? daysSince : undefined,
    });
    return NextResponse.json({ status: "ok", draft });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
