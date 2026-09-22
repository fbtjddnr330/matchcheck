import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { generateFeedbackMessage } from "@/lib/gemini";
import { canUseAiFeedback } from "@/lib/entitlements";

const TEMPLATE_TYPES = [
  "first_checkin",
  "absence_streak",
  "special_day",
  "regular_feedback",
] as const;

const HISTORY_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const HISTORY_LIMIT = 5;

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
  const result = await getAcademyForUser(supabase, user.id, user.email ?? null);
  if (!result) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }
  const { academy } = result;
  if (!canUseAiFeedback(academy)) {
    return NextResponse.json({ status: "forbidden" }, { status: 403 });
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

  const since = new Date(Date.now() - HISTORY_WINDOW_MS).toISOString();
  const { data: historyRows } = await supabase
    .from("ai_feedback_events")
    .select("created_at, keyword")
    .eq("academy_id", academy.id)
    .eq("student_id", studentId)
    .not("keyword", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(HISTORY_LIMIT);

  const history = (historyRows ?? [])
    .filter((h) => h.keyword && h.keyword.trim())
    .map((h) => ({
      date: h.created_at.slice(0, 10),
      note: h.keyword as string,
    }));

  try {
    const draft = await generateFeedbackMessage({
      studentName: student.name,
      academyName: academy.name,
      templateType,
      keyword,
      daysSince: typeof daysSince === "number" ? daysSince : undefined,
      promptTemplate: academy.prompt_template,
      history,
    });
    return NextResponse.json({ status: "ok", draft });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}
