// 원장 피드백 관리 (/admin/feedback). 기존 admin-client.tsx(거대)와 분리된 독립 페이지.
import Link from "next/link";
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

// 최근 n개월 cycle("YYYY-MM") 목록 — 월 선택용
function recentCycles(n: number): string[] {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" }).formatToParts(new Date());
  let y = Number(parts.find((p) => p.type === "year")!.value);
  let m = Number(parts.find((p) => p.type === "month")!.value);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) { m = 12; y -= 1; }
  }
  return out;
}
function cycleLabel(c: string): string {
  const [y, m] = c.split("-");
  return `${y}년 ${Number(m)}월`;
}

export default async function FeedbackAdminPage({ searchParams }: { searchParams: Promise<{ cycle?: string }> }) {
  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) redirect(`/?next=${encodeURIComponent("/admin/feedback")}`);

  const db = supabaseAdmin();
  const result = await getAcademyForUser(db, user.id, user.email ?? null);
  if (!result) redirect("/onboarding");
  const academy = result.academy;
  const sp = await searchParams;
  const months = recentCycles(4);
  const cycle = /^\d{4}-\d{2}$/.test(sp.cycle ?? "") ? sp.cycle! : currentCycle();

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

  const monthSet = Array.from(new Set([cycle, ...months]));

  return (
    <AdminShell academyName={academy.name} active="feedback">
      <div className="mx-auto mb-3 flex max-w-[560px] flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[12px] font-bold" style={{ color: "#8f8a79" }}>피드백 월</span>
        {monthSet.map((m) => {
          const on = m === cycle;
          return (
            <Link
              key={m}
              href={`/admin/feedback?cycle=${m}`}
              className="rounded-full px-3 py-1.5 text-[12px] font-bold"
              style={on ? { background: "#0D9488", color: "#fff" } : { background: "#EDE8DD", color: "#6a776f" }}
            >
              {cycleLabel(m)}
            </Link>
          );
        })}
      </div>
      <FeedbackAdmin
        academyName={academy.name}
        cycle={cycle}
        teachers={(teachersRes.data ?? []).map((t) => ({ id: t.id, name: t.name }))}
        rows={rows}
      />
    </AdminShell>
  );
}
