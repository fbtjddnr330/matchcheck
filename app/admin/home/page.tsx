// 원장 관제센터 홈 (/admin/home). 미니멀하지만 똑똑: 현황 신호 타일 + 채팅 입구(두뇌는 다음 단계).
// 신호 타일은 전부 지금 데이터(출결·피드백)로 계산 — LLM/토큰 안 씀.
import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getAcademyForUser } from "@/lib/academy-auth";
import { currentCycle } from "@/lib/grading";
import HomeChat from "./home-chat";

export const metadata = { title: "관제센터" };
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

  // A안: 중앙 채팅(Claude/GPT식). 큰 입력창 + 추천/신호 카드. 현황은 상단 우측에 작게.
  return (
    <div className="min-h-dvh bg-[#EBEFEC] text-[#161C24]">
      <div className="absolute right-4 top-4 z-10 text-xs font-semibold text-[#5A6570]">
        {academy.name} · 오늘 <b className="text-[#0A8C47]">{todayAttend}명</b> 출석 · 재원 {activeCount}
      </div>
      <div className="mx-auto flex min-h-dvh max-w-2xl flex-col items-center justify-center px-4 py-20">
        <h2 className="mb-7 text-center text-[28px] font-extrabold tracking-tight sm:text-[32px]">
          원장님, 무엇을 도와드릴까요?
        </h2>

        <HomeChat />

        <div className="mt-4 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
          <PromptCard title="가은이 보강 언제 돼요?" sub="출결·규정 긁어서 답장 초안" />
          <PromptCard title="오늘 요일별 몇 명?" sub="실시간 현황" />
          <PromptCard tone="red" title={`⚠️ 이탈 조짐 ${churnCount}명`} sub="최근 안 온 아이 보기" href="/admin" />
          <PromptCard tone="green" title={`📝 검토 대기 ${reviewWaiting}명`} sub="컨펌하면 발송" href="/admin/feedback" />
        </div>

        {/* 임시 하단 네비 (사이드바는 다음 단계) */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] font-semibold text-[#5A6570]">
          <Link href="/admin" className="hover:text-[#0A8C47]">🖥️ 출결</Link>
          <Link href="/admin" className="hover:text-[#0A8C47]">👥 원생</Link>
          <Link href="/admin/feedback" className="hover:text-[#0A8C47]">💛 피드백</Link>
          <Link href="/admin" className="hover:text-[#0A8C47]">⚙️ 설정</Link>
          <span className="text-[#C3CAD2]">·</span>
          <span className="text-[#9AA3AC]">이번 달 발송 {sentCount}명</span>
        </div>
      </div>
    </div>
  );
}

function PromptCard({
  title,
  sub,
  tone,
  href,
}: {
  title: string;
  sub: string;
  tone?: "red" | "green";
  href?: string;
}) {
  const bg = tone === "red" ? "#FDF4F4" : tone === "green" ? "#F2FBF5" : "#fff";
  const border = tone === "red" ? "#F0D2D2" : tone === "green" ? "#CDEBD9" : "#E8EDE9";
  const inner = (
    <div className="h-full rounded-2xl border p-4 text-left transition hover:brightness-[0.98]" style={{ background: bg, borderColor: border }}>
      <div className="text-[14.5px] font-bold">{title}</div>
      <div className="mt-0.5 text-[11.5px] font-medium text-[#5A6570]">{sub}</div>
    </div>
  );
  return href ? <Link href={href} className="block">{inner}</Link> : inner;
}
