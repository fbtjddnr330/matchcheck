// 원장 관제센터 홈 (/admin/home). 미니멀하지만 똑똑: 현황 신호 타일 + 채팅 입구(두뇌는 다음 단계).
// 신호 타일은 전부 지금 데이터(출결·피드백)로 계산 — LLM/토큰 안 씀.
import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getAcademyForUser } from "@/lib/academy-auth";
import { currentCycle } from "@/lib/grading";
import HomeChat from "./home-chat";
import { AdminShell } from "../admin-shell";

export const metadata = { title: "홈" };
export const dynamic = "force-dynamic";

function kstTodayDateStr(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

// 체크인 전체를 페이지네이션으로 안전하게 (1000행 제한 회피)
async function fetchCheckinsSince(
  db: ReturnType<typeof supabaseAdmin>,
  academyId: string,
  sinceIso: string
): Promise<{ student_id: string; checked_in_at: string }[]> {
  const all: { student_id: string; checked_in_at: string }[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("checkins")
      .select("student_id, checked_in_at")
      .eq("academy_id", academyId)
      .gte("checked_in_at", sinceIso)
      .order("checked_in_at", { ascending: false })
      .range(from, from + PAGE - 1);
    if (error || !data || data.length === 0) break;
    all.push(...(data as { student_id: string; checked_in_at: string }[]));
    if (data.length < PAGE) break;
  }
  return all;
}

export default async function HomePage() {
  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) redirect(`/?next=${encodeURIComponent("/admin/home")}`);

  const db = supabaseAdmin();
  const result = await getAcademyForUser(db, user.id, user.email ?? null);
  if (!result) redirect("/onboarding");
  const academy = result.academy;
  const cycle = currentCycle();

  const todayStr = kstTodayDateStr();
  const todayStartIso = `${todayStr}T00:00:00+09:00`;
  const base = new Date(`${todayStr}T00:00:00+09:00`);
  const recentCutoffIso = new Date(base.getTime() - 11 * 86400000).toISOString(); // 최근 11일
  const priorCutoffIso = new Date(base.getTime() - 45 * 86400000).toISOString(); // 11~45일 전

  const [studentsRes, todayRes, reviewRes, sentRes, recentCheckins] = await Promise.all([
    db.from("students").select("id", { count: "exact" }).eq("academy_id", academy.id).eq("status", "active"),
    db.from("checkins").select("student_id").eq("academy_id", academy.id).gte("checked_in_at", todayStartIso),
    db.from("feedback_cycles").select("id", { count: "exact", head: true }).eq("academy_id", academy.id).eq("cycle", cycle).eq("state", "drafted").is("approved_at", null),
    db.from("feedback_cycles").select("id", { count: "exact", head: true }).eq("academy_id", academy.id).eq("cycle", cycle).eq("state", "sent"),
    fetchCheckinsSince(db, academy.id, priorCutoffIso),
  ]);

  const activeIds = new Set((studentsRes.data ?? []).map((s) => s.id));
  const activeCount = studentsRes.count ?? activeIds.size;
  const todayAttend = new Set((todayRes.data ?? []).map((c) => c.student_id)).size;
  const reviewWaiting = reviewRes.count ?? 0;
  const sentCount = sentRes.count ?? 0;

  // 이탈 조짐: 11~45일 전엔 왔는데 최근 11일 안 온 재원 (다니다 끊긴 신호)
  const recentSet = new Set<string>();
  const priorSet = new Set<string>();
  for (const c of recentCheckins) {
    if (c.checked_in_at >= recentCutoffIso) recentSet.add(c.student_id);
    else priorSet.add(c.student_id);
  }
  let churnCount = 0;
  for (const id of priorSet) {
    if (activeIds.has(id) && !recentSet.has(id)) churnCount++;
  }

  void sentCount;
  const dateLabel = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(new Date());

  // 공통 틀(AdminShell)로 감싼 홈 — 빈 상태 화면 중앙 정렬. 기능 동일.
  return (
    <AdminShell academyName={academy.name} active="home" center>
      <div className="mx-auto w-full max-w-2xl text-center">
        <div className="mb-3.5 flex flex-wrap items-center justify-center gap-2.5">
          <Wordmark h={32} />
          <span className="rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: "#D6F0EC", color: "#0E7C70" }}>{academy.name}</span>
        </div>
        <h2 className="text-[24px] font-extrabold tracking-tight md:text-[28px]">원장님, 무엇을 도와드릴까요?</h2>
        <p className="mt-1 text-[12.5px]" style={{ color: "#8f8a79" }}>{dateLabel} · 재원 {activeCount}명</p>

        <div className="mt-6 flex flex-col gap-6">
          <div className="order-2 grid grid-cols-3 gap-2.5 md:order-1 md:gap-3">
            <SignalCard n={todayAttend} label="오늘 출석" href={`/admin/home?ask=${encodeURIComponent("오늘 몇 명 왔어?")}`} />
            <SignalCard n={reviewWaiting} label="검토 대기" tone="warn" href="/admin/feedback" />
            <SignalCard n={churnCount} label="이탈 조짐" tone="bad" href={`/admin/home?ask=${encodeURIComponent("이탈 조짐 누구야? 명단 보여줘")}`} />
          </div>
          <div className="order-1 md:order-2"><HomeChat /></div>
        </div>
      </div>
    </AdminShell>
  );
}

// eslint-disable-next-line @next/next/no-img-element
function Wordmark({ h }: { h: number }) {
  return <img src="/matchcare-logo.png" alt="매치케어" style={{ height: h, width: "auto", mixBlendMode: "multiply" }} />;
}

function SignalCard({ n, label, tone, href }: { n: number; label: string; tone?: "warn" | "bad"; href?: string }) {
  const c = tone === "warn" ? "#B5722A" : tone === "bad" ? "#A8443C" : "#0D9488";
  const inner = (
    <div className="rounded-2xl border bg-white p-3.5 md:p-4" style={{ borderColor: "#E9E3D7" }}>
      <div className="text-[24px] font-extrabold leading-none tracking-tight md:text-[27px]" style={{ color: c }}>{n}</div>
      <div className="mt-1.5 text-[11.5px] font-semibold md:text-[12px]" style={{ color: "#8f8a79" }}>{label}</div>
    </div>
  );
  return href ? <Link href={href} className="block transition hover:brightness-[0.99]">{inner}</Link> : inner;
}
