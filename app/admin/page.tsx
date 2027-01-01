import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { startOfTodayKstIso, formatKstDateTime } from "@/lib/kst";
import AdminClient from "./admin-client";

export const metadata = { title: "출결·명단" };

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

// checkins 전체를 페이지네이션으로 (1000행 제한 회피 → 출석 통계 정확)
async function fetchAllCheckins(
  supabase: ReturnType<typeof supabaseAdmin>,
  academyId: string
): Promise<{ student_id: string; checked_in_at: string }[]> {
  const all: { student_id: string; checked_in_at: string }[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("checkins")
      .select("student_id, checked_in_at")
      .eq("academy_id", academyId)
      .order("checked_in_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error || !data || data.length === 0) break;
    all.push(...(data as { student_id: string; checked_in_at: string }[]));
    if (data.length < PAGE) break;
  }
  return all;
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
  const result = await getAcademyForUser(supabase, user.id, user.email ?? null);

  if (!result) {
    redirect("/onboarding");
  }

  const { academy, role } = result;

  const [
    { data: students },
    { data: todayCheckins },
    allCheckins,
    { data: handledInsights },
  ] = await Promise.all([
    supabase
      .from("students")
      .select(
        "id, name, phone_last4, phone_full, status, custom_fields, draft_template, draft_keyword, draft_message, student_classes(class_id)"
      )
      .eq("academy_id", academy.id)
      .neq("status", "withdrawn")
      .order("name"),
    supabase
      .from("checkins")
      .select("id, student_id, checked_in_at, students(name)")
      .eq("academy_id", academy.id)
      .gte("checked_in_at", startOfTodayKstIso())
      .order("checked_in_at", { ascending: false }),
    fetchAllCheckins(supabase, academy.id),
    supabase
      .from("ai_feedback_events")
      .select("student_id, insight_type, insight_key, status")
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

  const todayWeekday = new Date(
    new Date().getTime() + 9 * 60 * 60 * 1000
  ).getUTCDay();

  const handledKeys = new Set(
    (handledInsights ?? []).map(
      (h) => `${h.student_id}:${h.insight_type}:${h.insight_key}`
    )
  );

  const insights = computeInsights(studentNameById, perStudent, handledKeys);

  const feedbackSentIds = [
    ...new Set(
      (handledInsights ?? [])
        .filter((h) => h.status === "sent")
        .map((h) => h.student_id)
    ),
  ];

  const teamMembers =
    role === "owner"
      ? (
          await supabase
            .from("academy_members")
            .select("id, email, role, invited_at, joined_at")
            .eq("academy_id", academy.id)
            .order("role", { ascending: true })
            .order("invited_at", { ascending: true })
        ).data ?? []
      : [];

  const attendanceCounts = Object.fromEntries(
    [...perStudent].map(([studentId, stats]) => [studentId, stats.count])
  );

  const studentsWithClasses = (students ?? []).map((s) => {
    const { student_classes, ...rest } = s as typeof s & {
      student_classes: { class_id: string }[] | null;
    };
    return { ...rest, classIds: (student_classes ?? []).map((sc) => sc.class_id) };
  });

  return (
    <AdminClient
      academy={{ ...academy, role }}
      teamMembers={teamMembers}
      students={studentsWithClasses}
      checkedInTodayIds={[...new Set((todayCheckins ?? []).map((c) => c.student_id))]}
      todayCheckins={
        (todayCheckins ?? []).map((c) => ({
          id: c.id,
          studentId: c.student_id,
          checkedInAt: c.checked_in_at,
          studentName: (c.students as unknown as { name: string } | null)?.name ?? "알 수 없음",
        }))
      }
      insights={insights}
      feedbackSentIds={feedbackSentIds}
      todayWeekday={todayWeekday}
      attendanceCounts={attendanceCounts}
      googleServiceAccountEmail={process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? null}
    />
  );
}
