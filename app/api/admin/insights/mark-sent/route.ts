import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { canUseAiFeedback } from "@/lib/entitlements";

export async function POST(req: NextRequest) {
  const { studentId, insightType, insightKey, message, keyword } = await req.json();

  if (
    typeof studentId !== "string" ||
    typeof insightType !== "string" ||
    typeof insightKey !== "string" ||
    typeof message !== "string"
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
    .select("id")
    .eq("id", studentId)
    .eq("academy_id", academy.id)
    .maybeSingle();

  if (!student) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  await supabase.from("ai_feedback_events").insert({
    academy_id: academy.id,
    student_id: studentId,
    insight_type: insightType,
    insight_key: insightKey,
    status: "sent",
    message_sent: message,
    keyword: typeof keyword === "string" && keyword.trim() ? keyword : null,
  });

  return NextResponse.json({ status: "ok" });
}
