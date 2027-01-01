// 원장 피드백 관리 (/admin/feedback). 기존 admin-client.tsx(거대)와 분리된 독립 페이지.
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getAcademyForUser } from "@/lib/academy-auth";
import { currentCycle, parseLevel, parseTrack } from "@/lib/grading";
import FeedbackAdmin, { type Row } from "./feedback-admin";
import { AdminShell } from "../admin-shell";

export const metadata = { title: "피드백 검토" };
export const dynamic = "force-dynamic";

function kstTodayStart(): string {
  const d = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return `${d}T00:00:00+09:00`;
}

export default async function FeedbackAdminPage() {
  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) redirect(`/?next=${encodeURIComponent("/admin/feedback")}`);

  const db = supabaseAdmin();
  const result = await getAcademyForUser(db, user.id, user.email ?? null);
  if (!result) redirect("/onboarding");
  const academy = result.academy;
  const cycle = currentCycle();

  const [teachersRes, studentsRes, cyclesRes, checkinsRes] = await Promise.all([
    db.from("teachers").select("id, name").eq("academy_id", academy.id).order("name"),
    db
      .from("students")
      .select("id, name, grade_track, custom_fields")
      .eq("academy_id", academy.id)
      .eq("status", "active")
      .order("name"),
    db
      .from("feedback_cycles")
      .select(
        "id, student_id, state, assigned_teacher_id, parent_message, promoted, child_note, lesson_note, approved_at, review_note"
      )
      .eq("academy_id", academy.id)
      .eq("cycle", cycle),
    db
      .from("checkins")
      .select("student_id")
      .eq("academy_id", academy.id)
      .gte("checked_in_at", kstTodayStart()),
  ]);

  const cycleByStudent = new Map(
    (cyclesRes.data ?? []).map((c) => [c.student_id, c])
  );
  const checkedToday = new Set(
    (checkinsRes.data ?? []).map((c) => c.student_id)
  );

  const parseAge = (cf: unknown): number | null => {
    if (!cf || typeof cf !== "object") return null;
    const raw = (cf as Record<string, unknown>)["나이"];
    const m = raw != null ? String(raw).match(/\d+/) : null;
    return m ? parseInt(m[0], 10) : null;
  };

  const rows: Row[] = (studentsRes.data ?? []).map((s) => {
    const c = cycleByStudent.get(s.id);
    return {
      studentId: s.id,
      name: s.name,
      track: (s.grade_track as "junior" | "demo" | "athlete" | null) ?? parseTrack(s.custom_fields),
      level: parseLevel(s.custom_fields),
      age: parseAge(s.custom_fields),
      checkedToday: checkedToday.has(s.id),
      cycleId: c?.id ?? null,
      state: (c?.state as Row["state"]) ?? "none",
      assignedTeacherId: c?.assigned_teacher_id ?? null,
      promoted: c?.promoted ?? false,
      childNote: c?.child_note ?? null,
      lessonNote: c?.lesson_note ?? null,
      parentMessage: c?.parent_message ?? null,
      approvedAt: c?.approved_at ?? null,
      reviewNote: c?.review_note ?? null,
    };
  });

  return (
    <AdminShell academyName={academy.name} active="feedback">
      <FeedbackAdmin
        academyName={academy.name}
        cycle={cycle}
        teachers={(teachersRes.data ?? []).map((t) => ({ id: t.id, name: t.name }))}
        rows={rows}
      />
    </AdminShell>
  );
}
