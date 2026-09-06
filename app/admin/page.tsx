import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { startOfTodayKstIso, formatKstDateTime } from "@/lib/kst";
import AdminClient from "./admin-client";

const FIRST_CHECKIN_WINDOW_MS = 48 * 60 * 60 * 1000;
const ABSENCE_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000;

type Insight = {
  studentId: string;
  studentName: string;
  insightType: "first_checkin" | "absence_streak";
  insightKey: string;
  daysSince?: number;
};

function computeInsights(
  studentNameById: Map<string, string>,
  perStudent: Map<string, { first: string; last: string; count: number }>,
  handledKeys: Set<string>
): Insight[] {
  const now = Date.now();
  const insights: Insight[] = [];

  for (const [studentId, stats] of perStudent) {
    const studentName = studentNameById.get(studentId);
    if (!studentName) continue;

    if (
      stats.count === 1 &&
      now - new Date(stats.first).getTime() < FIRST_CHECKIN_WINDOW_MS
    ) {
      const insightKey = `first:${formatKstDateTime(stats.first).date}`;
      if (!handledKeys.has(`${studentId}:first_checkin:${insightKey}`)) {
        insights.push({
          studentId,
          studentName,
          insightType: "first_checkin",
          insightKey,
        });
      }
    }

    if (stats.count >= 2 && now - new Date(stats.last).getTime() >= ABSENCE_THRESHOLD_MS) {
      const insightKey = `absence:${formatKstDateTime(stats.last).date}`;
      if (!handledKeys.has(`${studentId}:absence_streak:${insightKey}`)) {
        insights.push({
          studentId,
          studentName,
          insightType: "absence_streak",
          insightKey,
          daysSince: Math.floor((now - new Date(stats.last).getTime()) / (24 * 60 * 60 * 1000)),
        });
      }
    }
  }

  insights.sort((a, b) => {
    if (a.insightType !== b.insightType) {
      return a.insightType === "first_checkin" ? -1 : 1;
    }
    return a.studentName.localeCompare(b.studentName);
  });

  return insights;
}

export default async function AdminPage() {
  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();

  if (!user) {
    redirect("/");
  }

  const supabase = supabaseAdmin();
  const { data: academy, error: academyError } = await supabase
    .from("academies")
    .select("id, slug, name, checkin_mode, prompt_template, example_messages")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (academyError) {
    throw new Error(`학원 정보를 불러오지 못했습니다: ${academyError.message}`);
  }

  if (!academy) {
    redirect("/onboarding");
  }

  const [
    { data: students },
    { data: checkins },
    { data: todayCheckins },
    { data: allCheckins },
    { data: handledInsights },
  ] = await Promise.all([
    supabase
      .from("students")
      .select("id, name, phone_last4, phone_full")
      .eq("academy_id", academy.id)
      .order("name"),
    supabase
      .from("checkins")
      .select("checked_in_at, students(name)")
      .eq("academy_id", academy.id)
      .order("checked_in_at", { ascending: false })
      .limit(50),
    supabase
      .from("checkins")
      .select("student_id")
      .eq("academy_id", academy.id)
      .gte("checked_in_at", startOfTodayKstIso()),
    supabase
      .from("checkins")
      .select("student_id, checked_in_at")
      .eq("academy_id", academy.id),
    supabase
      .from("ai_feedback_events")
      .select("student_id, insight_type, insight_key")
      .eq("academy_id", academy.id),
  ]);

  const studentNameById = new Map(
    (students ?? []).map((s) => [s.id, s.name] as const)
  );

  const perStudent = new Map<string, { first: string; last: string; count: number }>();
  for (const c of allCheckins ?? []) {
    const existing = perStudent.get(c.student_id);
    if (!existing) {
      perStudent.set(c.student_id, {
        first: c.checked_in_at,
        last: c.checked_in_at,
        count: 1,
      });
    } else {
      existing.count += 1;
      if (c.checked_in_at < existing.first) existing.first = c.checked_in_at;
      if (c.checked_in_at > existing.last) existing.last = c.checked_in_at;
    }
  }

  const handledKeys = new Set(
    (handledInsights ?? []).map(
      (h) => `${h.student_id}:${h.insight_type}:${h.insight_key}`
    )
  );

  const insights = computeInsights(studentNameById, perStudent, handledKeys);

  return (
    <AdminClient
      academy={academy}
      students={students ?? []}
      checkedInTodayIds={[...new Set((todayCheckins ?? []).map((c) => c.student_id))]}
      checkins={
        (checkins ?? []).map((c) => ({
          checkedInAt: c.checked_in_at,
          studentName: (c.students as unknown as { name: string } | null)?.name ?? "알 수 없음",
        }))
      }
      insights={insights}
    />
  );
}
