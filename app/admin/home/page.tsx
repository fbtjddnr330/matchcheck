// 원장 관제센터 홈 (/admin/home). 미니멀하지만 똑똑: 현황 신호 타일 + 채팅 입구(두뇌는 다음 단계).
// 신호 타일은 전부 지금 데이터(출결·피드백)로 계산 — LLM/토큰 안 씀.
import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getAcademyForUser } from "@/lib/academy-auth";
import { currentCycle } from "@/lib/grading";
import HomeChat from "./home-chat";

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

  return (
    <div className="min-h-dvh bg-[#EBEFEC] text-[#161C24]">
      <div className="mx-auto max-w-3xl px-4 pb-24 pt-6 sm:pt-10">
        {/* 상단 */}
        <div className="mb-4 flex items-baseline gap-3 px-1">
          <div className="text-[15px] font-extrabold tracking-tight sm:text-lg">{academy.name}</div>
          <div className="ml-auto text-xs font-semibold text-[#5A6570]">
            오늘 <b className="text-[#0A8C47]">{todayAttend}명</b> 출석 · 재원 {activeCount}명
          </div>
        </div>

        {/* ★ 채팅 히어로 */}
        <HomeChat />

        {/* 지금 신경 쓸 것 + 현황 */}
        <div className="mt-5 grid gap-3 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E8EDE9] bg-white p-4">
            <div className="mb-3 flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#5A6570]">
              <span className="text-[#03B254]">★</span> 지금 신경 쓸 것
            </div>
            <div className="flex flex-col gap-2.5">
              <SignalRow
                tone="red"
                icon="⚠️"
                title="이탈 조짐"
                count={churnCount}
                desc="최근 11일 안 온 재원"
                href="/admin"
                go="확인"
              />
              <SignalRow
                tone="green"
                icon="📝"
                title="검토 대기"
                count={reviewWaiting}
                desc="강사가 쓴 피드백, 컨펌하면 발송"
                href="/admin/feedback"
                go="검토"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8EDE9] bg-white p-4">
            <div className="mb-3 text-xs font-extrabold tracking-wide text-[#5A6570]">오늘 현황</div>
            <div className="flex gap-2.5">
              <StatTile n={todayAttend} unit="명" label="오늘 출석" />
              <StatTile n={activeCount} unit="명" label="전체 재원" />
              <StatTile n={sentCount} unit="명" label="이번 달 발송" />
            </div>
          </div>
        </div>

        {/* 바로가기 */}
        <div className="mt-5 px-1 text-xs font-extrabold tracking-wide text-[#5A6570]">바로가기</div>
        <div className="mt-2.5 grid grid-cols-4 gap-2">
          <QuickLink href="/admin" emoji="🖥️" label="출결" />
          <QuickLink href="/admin" emoji="👥" label="원생" />
          <QuickLink href="/admin/feedback" emoji="💛" label="피드백" />
          <QuickLink href="/admin" emoji="⚙️" label="설정" />
        </div>
      </div>
    </div>
  );
}

function SignalRow({
  tone,
  icon,
  title,
  count,
  desc,
  href,
  go,
}: {
  tone: "red" | "green";
  icon: string;
  title: string;
  count: number;
  desc: string;
  href: string;
  go: string;
}) {
  const palette =
    tone === "red"
      ? { ic: "#FBEBEB", cnt: "#C53434", go: "#C53434", goText: "#fff" }
      : { ic: "#E7F7EE", cnt: "#0A8C47", go: "#03B254", goText: "#fff" };
  return (
    <Link href={href} className="flex items-center gap-3 rounded-2xl border border-[#E8EDE9] p-3 transition hover:bg-[#F7F9F8]">
      <span className="grid h-9 w-9 flex-none place-items-center rounded-xl text-[17px]" style={{ background: palette.ic }}>{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5 text-sm font-extrabold">
          {title} <span className="text-[17px]" style={{ color: palette.cnt }}>{count}명</span>
        </div>
        <div className="text-[11.5px] text-[#5A6570]">{desc}</div>
      </div>
      <span className="flex-none rounded-lg px-3 py-1.5 text-xs font-extrabold" style={{ background: palette.go, color: palette.goText }}>{go}</span>
    </Link>
  );
}

function StatTile({ n, unit, label }: { n: number; unit: string; label: string }) {
  return (
    <div className="flex-1 rounded-xl bg-[#F4F6F8] p-3.5">
      <div className="text-2xl font-extrabold tracking-tight tabular-nums">
        {n}
        <small className="text-sm font-bold text-[#5A6570]">{unit}</small>
      </div>
      <div className="mt-0.5 text-[11.5px] text-[#5A6570]">{label}</div>
    </div>
  );
}

function QuickLink({ href, emoji, label }: { href: string; emoji: string; label: string }) {
  return (
    <Link href={href} className="rounded-2xl border border-[#E8EDE9] bg-white p-3 text-center transition hover:bg-[#F7F9F8]">
      <div className="text-[22px]">{emoji}</div>
      <div className="mt-1 text-[11px] font-bold">{label}</div>
    </Link>
  );
}
