"use client";

import { useParams } from "next/navigation";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { CHOSUNG_LIST, getChosung } from "@/lib/chosung";

type Student = { id: string; name: string };
type CheckinMode = "phone_last4" | "chosung";
type Result =
  | { status: "found"; student: Student }
  | { status: "single"; student: Student; checkedInAt: string }
  | { status: "multiple"; students: Student[] }
  | { status: "duplicate_confirm"; student: Student; count: number }
  | { status: "not_found" }
  | { status: "invalid" };
type Toast =
  | { variant: "success"; name: string; time: string }
  | { variant: "error"; message: string };
type Modal =
  | { type: "confirm_single"; student: Student; last4: string }
  | { type: "multiple"; students: Student[] }
  | { type: "duplicate"; student: Student; count: number };

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Seoul",
  });
}

const AVATAR_COLORS = [
  { bg: "bg-blue-500/20", text: "text-blue-400" },
  { bg: "bg-purple-500/20", text: "text-purple-400" },
  { bg: "bg-pink-500/20", text: "text-pink-400" },
  { bg: "bg-amber-500/20", text: "text-amber-400" },
  { bg: "bg-emerald-500/20", text: "text-emerald-400" },
  { bg: "bg-cyan-500/20", text: "text-cyan-400" },
  { bg: "bg-rose-500/20", text: "text-rose-400" },
  { bg: "bg-indigo-500/20", text: "text-indigo-400" },
];
function avatarColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

const ORDINAL_BADGE_DARK_COLORS = [
  "bg-[#262a34] text-[#c3c5d9]",
  "bg-amber-950/80 text-amber-400",
  "bg-orange-950/80 text-orange-400",
  "bg-rose-950/80 text-rose-400",
];

function ChosungPicker({
  roster,
  academyName,
  todaySummary,
  onPendingStudent,
  onOpenStatus,
  disabled,
}: {
  roster: Student[];
  academyName: string | null;
  todaySummary: { count: number; lastName: string | null } | null;
  onPendingStudent: (student: Student) => void;
  onOpenStatus: () => void;
  disabled: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [viewAll, setViewAll] = useState(false);
  const [subFilter, setSubFilter] = useState<string | null>(null);

  function reset() {
    setSelected(null);
    setViewAll(false);
    setSubFilter(null);
  }

  const available = CHOSUNG_LIST.filter((c) =>
    roster.some((s) => getChosung(s.name[0]) === c)
  );
  const matches = viewAll
    ? roster
    : selected
      ? roster.filter((s) => getChosung(s.name[0]) === selected)
      : [];
  const surnameCounts = new Map<string, number>();
  for (const s of matches) {
    const surname = s.name[0];
    surnameCounts.set(surname, (surnameCounts.get(surname) ?? 0) + 1);
  }
  const surnameGroups = [...surnameCounts.entries()].sort((a, b) => b[1] - a[1]);
  const visibleMatches = subFilter
    ? matches.filter((s) => s.name[0] === subFilter)
    : matches;

  if (!selected && !viewAll) {
    return (
      <>
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-7 landscape:hidden">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-blue-400">
            <span className="size-1.5 animate-pulse rounded-full bg-blue-400" />
            <span>{academyName ?? "매치체크 키오스크"}</span>
          </div>

          <div className="text-center">
            <h1 className="text-2xl font-extrabold text-white">이름 초성 선택</h1>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm font-bold text-rose-400">
            <span className="text-lg">⚠️</span>
            <span>신중하게! 실수로 누르면 -100 포인트</span>
          </div>

          <div className="grid w-full grid-cols-4 gap-2.5 sm:gap-3.5">
            {available.map((c) => (
              <button
                key={c}
                onClick={() => setSelected(c)}
                disabled={disabled}
                className="flex aspect-square items-center justify-center rounded-2xl bg-[#262a34] text-3xl font-bold text-[#dfe2ef] shadow-md transition-all duration-100 active:scale-90 active:bg-[#0052ff] active:text-white disabled:opacity-40 sm:text-4xl"
              >
                {c}
              </button>
            ))}
            <button
              onClick={onOpenStatus}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border border-amber-500/20 bg-[#262a34] shadow-md transition-all duration-100 active:scale-95 active:bg-[#31353f]"
            >
              <span className="flex items-center gap-1 text-[9px] font-bold tracking-wide text-amber-400 uppercase">
                <span className="size-1 animate-pulse rounded-full bg-amber-400" />
                오늘
              </span>
              <span className="text-2xl leading-none font-black text-white sm:text-3xl">
                {todaySummary?.count ?? 0}
              </span>
              <span className="text-[11px] font-bold leading-none text-[#c3c5d9]">명 출석</span>
            </button>
            <button
              onClick={() => setViewAll(true)}
              disabled={disabled}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl bg-[#0052ff] font-black text-white shadow-lg shadow-[#0052ff]/30 transition-all duration-100 active:scale-95 active:bg-blue-600 disabled:opacity-40"
            >
              <span className="text-base">전체</span>
              <span className="text-[11px] font-bold">목록</span>
            </button>
          </div>

          <div className="flex w-full items-center gap-3 rounded-2xl border border-slate-700/50 bg-gradient-to-r from-[#1b2337]/90 via-[#182035]/80 to-slate-900/70 p-3.5 shadow-lg backdrop-blur-sm">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/20 text-blue-400 shadow-inner">
              <svg className="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-white">
                <span>1초 안심 등·하원 알림 서비스</span>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                  AUTO
                </span>
              </div>
              <div className="mt-0.5 truncate text-xs leading-normal text-slate-400">
                선택 즉시 학부모님 카카오 알림톡이 전송됩니다
              </div>
            </div>
          </div>

          {todaySummary && todaySummary.lastName && (
            <div className="flex w-full items-center justify-between text-xs font-medium text-[#8d90a2]">
              <span className="flex items-center gap-1.5 truncate">
                <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" />
                <span className="truncate text-[#c3c5d9]">{todaySummary.lastName}</span>
                <span className="shrink-0">방금 출석 완료</span>
              </span>
              <span className="shrink-0">오늘 {todaySummary.count}명 출석</span>
            </div>
          )}
        </div>

        <div className="hidden w-full landscape:grid landscape:h-full landscape:grid-cols-12 landscape:items-stretch landscape:gap-16">
          <section className="landscape:col-span-5 flex flex-col justify-center gap-10 text-left">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-4 py-2 text-sm font-semibold tracking-wide text-blue-400">
                <span className="size-2 animate-pulse rounded-full bg-blue-400" />
                <span>{academyName ?? "매치체크 키오스크"}</span>
              </div>
              <h1 className="flex flex-col gap-1 text-5xl font-bold leading-normal tracking-normal text-white xl:text-6xl">
                <span>이름 초성을</span>
                <span className="bg-gradient-to-r from-blue-400 via-blue-200 to-white bg-clip-text text-transparent">
                  눌러주세요
                </span>
              </h1>
              <div className="mt-1 inline-flex items-center gap-2.5 whitespace-nowrap rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-lg font-bold text-rose-400 xl:text-xl">
                <span className="text-2xl">⚠️</span>
                <span>신중하게 눌러주세요! 실수로 누르면 -100 포인트</span>
              </div>
            </div>

            <div className="flex max-w-[560px] items-center gap-5 rounded-2xl border border-slate-700/50 bg-gradient-to-r from-[#1b2337]/90 via-[#182035]/80 to-slate-900/70 p-5 shadow-lg backdrop-blur-sm">
              <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/20 text-3xl font-bold text-blue-400 shadow-inner">
                ?
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-lg font-bold tracking-tight text-white">초성을 누르면</div>
                <div className="mt-1 truncate text-base leading-normal text-slate-400">
                  해당 초성의 원생 이름 목록이 표시됩니다
                </div>
              </div>
            </div>

            <div className="flex max-w-[560px] items-center gap-5 rounded-2xl border border-slate-700/50 bg-gradient-to-r from-[#1b2337]/90 via-[#182035]/80 to-slate-900/70 p-5 shadow-lg backdrop-blur-sm">
              <div className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/20 text-blue-400 shadow-inner">
                <svg className="size-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    d="M13 10V3L4 14h7v7l9-11h-7z"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.2"
                  />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-lg font-bold tracking-tight text-white">
                  <span>1초 자동 안심 등·하원</span>
                  <span className="rounded border border-emerald-500/30 bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                    실시간 전송
                  </span>
                </div>
                <div className="mt-1 truncate text-base leading-normal text-slate-400">
                  선택 즉시 학부모님 스마트폰으로 알림톡 발송
                </div>
              </div>
            </div>
          </section>

          <section className="landscape:col-span-7 flex h-full flex-col items-center justify-center">
            <div className="flex h-full w-full flex-col justify-center rounded-[32px] border border-slate-800/80 bg-slate-950/60 p-6 shadow-2xl backdrop-blur-xl xl:p-8">
              <div className="grid h-full auto-rows-fr grid-cols-4 gap-4 xl:gap-6">
                {available.map((c) => (
                  <button
                    key={c}
                    onClick={() => setSelected(c)}
                    disabled={disabled}
                    className="flex items-center justify-center rounded-2xl border border-slate-700/60 bg-gradient-to-b from-[#212b45] to-[#182035] text-4xl font-extrabold text-white shadow-lg transition-all duration-100 active:scale-95 active:from-[#283556] active:to-[#1e2842] disabled:opacity-40 xl:text-5xl"
                  >
                    {c}
                  </button>
                ))}
                <button
                  onClick={onOpenStatus}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-amber-500/30 bg-gradient-to-b from-[#2a2338] to-[#1f1a2c] shadow-md transition-all duration-100 active:scale-95"
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-amber-400 uppercase xl:text-sm">
                    <span className="size-1.5 animate-pulse rounded-full bg-amber-400" />
                    오늘
                  </span>
                  <span className="text-4xl leading-none font-black text-white xl:text-5xl">
                    {todaySummary?.count ?? 0}
                  </span>
                  <span className="text-sm font-bold tracking-wider text-slate-300 xl:text-base">명 출석</span>
                </button>
                <button
                  onClick={() => setViewAll(true)}
                  disabled={disabled}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-blue-400/50 bg-gradient-to-br from-[#2563eb] via-[#1d4ed8] to-[#1e40af] font-black text-white shadow-[0_10px_28px_rgba(37,99,235,0.45)] transition-all duration-100 active:scale-95 disabled:opacity-40"
                >
                  <span className="text-2xl xl:text-3xl">전체</span>
                  <span className="text-sm font-bold xl:text-base">목록보기 →</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-3.5 landscape:max-w-2xl landscape:mx-auto">
      <div className="flex w-full items-center gap-2">
        <button
          onClick={reset}
          disabled={disabled}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-500/30 bg-[#262a34] px-5 py-4 text-lg font-bold text-amber-400 shadow-md transition-all active:scale-95 active:bg-[#31353f] disabled:opacity-40"
        >
          <span className="text-2xl leading-none">←</span>
          초성 다시 선택
        </button>
      </div>

      <h2 className="w-full text-xl font-extrabold text-[#dfe2ef]">
        내 이름을 선택해주세요
      </h2>

      {surnameGroups.length > 1 && (
        <div className="flex w-full items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            onClick={() => setSubFilter(null)}
            disabled={disabled}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-40 ${
              subFilter === null ? "bg-[#0052ff] text-white" : "bg-[#262a34] text-[#8d90a2]"
            }`}
          >
            전체 ({matches.length})
          </button>
          {surnameGroups.map(([surname, count]) => (
            <button
              key={surname}
              onClick={() => setSubFilter(surname)}
              disabled={disabled}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-40 ${
                subFilter === surname ? "bg-[#0052ff] text-white" : "bg-[#262a34] text-[#8d90a2]"
              }`}
            >
              {surname} ({count})
            </button>
          ))}
        </div>
      )}

      <div className="grid w-full grid-cols-3 gap-2.5">
        {visibleMatches.map((s) => (
          <button
            key={s.id}
            onClick={() => onPendingStudent(s)}
            disabled={disabled}
            className="relative flex min-h-24 items-center justify-center rounded-2xl bg-[#262a34] px-3 py-5 text-center shadow-md transition-all active:scale-95 active:bg-[#0052ff]/20 disabled:opacity-40"
          >
            <span className="truncate text-3xl font-black text-[#dfe2ef]">{s.name}</span>
          </button>
        ))}
      </div>

      <p className="flex items-center gap-1.5 text-xs text-[#8d90a2]">
        ✓ 이름을 터치하면 즉시 출석 및 학부모님께 알림톡이 전송됩니다
      </p>
    </div>
  );
}

export default function KioskPage() {
  const { slug } = useParams<{ slug: string }>();
  const [academyName, setAcademyName] = useState<string | null>(null);
  const [checkinMode, setCheckinMode] = useState<CheckinMode | null>(null);
  const [roster, setRoster] = useState<Student[] | null>(null);
  const [digits, setDigits] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [modal, setModal] = useState<Modal | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [clock, setClock] = useState<string | null>(null);
  const [todaySummary, setTodaySummary] = useState<{ count: number; lastName: string | null } | null>(
    null
  );
  const [statusOpen, setStatusOpen] = useState(false);
  const [statusList, setStatusList] = useState<
    { checkedInAt: string; name: string; studentId: string; ordinal: number; countToday: number }[] | null
  >(null);
  const autoSubmitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function tick() {
      setClock(
        new Date().toLocaleTimeString("ko-KR", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Seoul",
        })
      );
    }
    tick();
    const t = setInterval(tick, 15_000);
    // iOS suspends timers for backgrounded/locked PWAs; re-sync the
    // instant the kiosk screen comes back instead of waiting for the
    // next interval tick (which can show a stale time briefly).
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  useEffect(() => {
    fetch(`/api/academy/${slug}`)
      .then((r) => r.json())
      .then((d) => {
        setAcademyName(d.name ?? null);
        setCheckinMode(d.checkinMode === "chosung" ? "chosung" : "phone_last4");
      })
      .catch(() => setCheckinMode("phone_last4"));
  }, [slug]);

  useEffect(() => {
    if (checkinMode !== "chosung") return;
    fetch(`/api/kiosk/${slug}/roster`)
      .then((r) => r.json())
      .then((d) => setRoster(d.students ?? []))
      .catch(() => setRoster([]));
  }, [checkinMode, slug]);

  function loadTodaySummary() {
    fetch(`/api/kiosk/${slug}/today`)
      .then((r) => r.json())
      .then((d) => {
        const checkins: { checkedInAt: string; name: string; studentId: string }[] = d.checkins ?? [];
        setTodaySummary({
          count: checkins.length,
          lastName: checkins.length > 0 ? checkins[checkins.length - 1].name : null,
        });
        // checkins arrives sorted ascending by time; derive each student's
        // ordinal (1회차/2회차...) from that order before reversing for display.
        const countByStudent = new Map<string, number>();
        for (const c of checkins) {
          countByStudent.set(c.studentId, (countByStudent.get(c.studentId) ?? 0) + 1);
        }
        const seenByStudent = new Map<string, number>();
        const withOrdinal = checkins.map((c) => {
          const ordinal = (seenByStudent.get(c.studentId) ?? 0) + 1;
          seenByStudent.set(c.studentId, ordinal);
          return { ...c, ordinal, countToday: countByStudent.get(c.studentId) ?? 1 };
        });
        setStatusList(withOrdinal.reverse());
      })
      .catch(() => {});
  }

  useEffect(() => {
    if (checkinMode !== "chosung") return;
    loadTodaySummary();
    const t = setInterval(loadTodaySummary, 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkinMode, slug]);

  useEffect(() => {
    if (!statusOpen) return;
    loadTodaySummary();
    const t = setInterval(loadTodaySummary, 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusOpen]);

  function flashToast(next: Toast) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(next);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }

  function applyResult(data: Result, last4?: string) {
    if (data.status === "found") {
      setModal({ type: "confirm_single", student: data.student, last4: last4 ?? "" });
    } else if (data.status === "single") {
      flashToast({
        variant: "success",
        name: data.student.name,
        time: formatTime(data.checkedInAt),
      });
      setModal(null);
      if (checkinMode === "chosung") loadTodaySummary();
    } else if (data.status === "multiple") {
      setModal({ type: "multiple", students: data.students });
    } else if (data.status === "duplicate_confirm") {
      setModal({ type: "duplicate", student: data.student, count: data.count });
    } else if (data.status === "not_found") {
      flashToast({ variant: "error", message: "등록된 번호를 찾을 수 없어요" });
      setModal(null);
    } else {
      flashToast({ variant: "error", message: "잠시 후 다시 시도해주세요" });
      setModal(null);
    }
  }

  async function submitLast4(last4: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, last4 }),
      });
      const data: Result = await res.json();
      applyResult(data, last4);
    } catch {
      flashToast({ variant: "error", message: "잠시 후 다시 시도해주세요" });
    } finally {
      setLoading(false);
      setDigits("");
    }
  }

  async function confirmStudent(studentId: string, force: boolean) {
    setLoading(true);
    try {
      const res = await fetch("/api/checkin/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, studentId, force }),
      });
      const data: Result = await res.json();
      applyResult(data);
    } catch {
      flashToast({ variant: "error", message: "잠시 후 다시 시도해주세요" });
      setModal(null);
    } finally {
      setLoading(false);
      setResetKey((k) => k + 1);
    }
  }

  function pushDigit(d: string) {
    if (loading || modal) return;
    setDigits((prev) => {
      if (prev.length >= 4) return prev;
      const next = prev + d;
      if (next.length === 4) {
        if (autoSubmitTimer.current) clearTimeout(autoSubmitTimer.current);
        autoSubmitTimer.current = setTimeout(() => submitLast4(next), 250);
      }
      return next;
    });
  }

  function backspace() {
    if (loading || modal) return;
    if (autoSubmitTimer.current) clearTimeout(autoSubmitTimer.current);
    setDigits((prev) => prev.slice(0, -1));
  }

  function submitNow() {
    if (loading || modal || digits.length !== 4) return;
    if (autoSubmitTimer.current) clearTimeout(autoSubmitTimer.current);
    submitLast4(digits);
  }

  const keyClass =
    "h-20 sm:h-24 md:h-28 rounded-2xl bg-[#262a34] shadow-md flex items-center justify-center font-bold text-[#dfe2ef] text-3xl sm:text-4xl md:text-5xl transition-all duration-100 active:scale-95 active:bg-[#0052ff] active:text-white disabled:opacity-40";

  return (
    <div
      className="relative flex min-h-dvh touch-manipulation select-none flex-col items-center overflow-y-auto overflow-x-hidden bg-[#0f131c] p-6 landscape:h-dvh landscape:bg-[#090d16]"
      style={{
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
        paddingLeft: "max(1.5rem, env(safe-area-inset-left))",
        paddingRight: "max(1.5rem, env(safe-area-inset-right))",
      }}
    >
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[36rem] -translate-x-1/2 rounded-full bg-[#0052ff]/10 blur-[120px] landscape:hidden" />
      <div className="pointer-events-none absolute inset-0 hidden landscape:block">
        <div className="absolute top-[40%] left-[18%] h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2563eb]/10 blur-[100px]" />
        <div className="absolute top-[65%] left-[82%] h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1e40af]/10 blur-[100px]" />
      </div>

      <div className="relative z-10 flex w-full max-w-2xl items-center justify-between pb-2 landscape:max-w-none landscape:pb-3">
        <div className="flex items-center gap-3 landscape:gap-2.5">
          <Image
            src="/logo.jpg"
            alt="매치체크"
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-xl object-cover shadow-md landscape:size-8"
          />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-[#dfe2ef] landscape:text-xl">
                매치체크
              </span>
              <span className="rounded-full bg-[#262a34] px-2 py-0.5 text-[10px] font-bold text-[#c3c5d9] landscape:hidden">
                키오스크
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#8d90a2] landscape:hidden">
              {academyName ?? "실시간 출결 시스템"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5 landscape:gap-2">
          <button
            onClick={() => window.location.reload()}
            className="flex size-8 items-center justify-center rounded-full bg-[#262a34] text-[#c3c5d9] shadow-sm active:bg-[#31353f] landscape:rounded-lg landscape:border landscape:border-[#434656]/60"
            aria-label="새로고침"
          >
            <svg
              className="size-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
          </button>
          <div className="flex items-center gap-1.5 rounded-full border border-[#434656]/30 bg-[#262a34] px-3 py-1.5 landscape:h-8 landscape:gap-1.5 landscape:rounded-lg landscape:border-emerald-500/30 landscape:bg-emerald-950/40 landscape:px-3">
            <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
            <span className="text-[10px] font-bold tracking-wider text-emerald-400 uppercase">
              실시간
            </span>
          </div>
          {clock && (
            <div className="flex items-center gap-1.5 rounded-full border border-[#434656]/30 bg-[#262a34] px-3.5 py-1.5 landscape:h-8 landscape:rounded-lg landscape:px-3.5">
              <span className="text-sm font-bold tracking-tight text-[#dfe2ef] tabular-nums landscape:text-xs">
                {clock}
              </span>
            </div>
          )}
        </div>
      </div>

<div className="relative z-10 flex w-full max-w-lg flex-1 flex-col items-center justify-center landscape:max-w-[1360px] landscape:py-2">
        {checkinMode === "phone_last4" && (
          <div className="flex w-full flex-col items-center space-y-4 py-3 text-center landscape:hidden">
            <div className="space-y-1.5">
              <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-[#dfe2ef] sm:text-4xl">
                전화번호 뒷 4자리를 눌러주세요
              </h1>
            </div>

            <div className="inline-flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm font-bold text-rose-400">
              <span className="text-lg">⚠️</span>
              <span>신중하게! 실수로 누르면 -100 포인트</span>
            </div>

            <div className="mx-auto grid w-full max-w-md grid-cols-4 gap-3 pt-2 sm:gap-5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`flex h-24 items-center justify-center rounded-2xl border-2 border-[#0052ff] text-4xl font-black text-[#b7c4ff] shadow-[0_0_24px_rgba(0,82,255,0.25)] transition-all duration-150 sm:h-28 sm:text-5xl ${
                    digits[i] ? "bg-[#31353f]" : "bg-[#262a34]"
                  }`}
                >
                  {digits[i] ?? ""}
                </div>
              ))}
            </div>

            <div className="mx-auto grid w-full max-w-lg grid-cols-3 gap-3 pt-2 sm:gap-4">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  onClick={() => pushDigit(d)}
                  disabled={loading || !!modal}
                  className={keyClass}
                >
                  <span className="leading-none tabular-nums">{d}</span>
                </button>
              ))}
              <button
                onClick={backspace}
                disabled={loading || !!modal}
                className="flex h-20 flex-col items-center justify-center gap-1 rounded-2xl border border-amber-500/20 bg-[#262a34] text-amber-400 shadow-md transition-all duration-100 active:scale-95 active:bg-[#31353f] active:text-amber-300 disabled:opacity-40 sm:h-24 md:h-28"
              >
                <span className="text-2xl leading-none sm:text-3xl">⌫</span>
                <span className="text-xs font-bold leading-none text-[#c3c5d9] sm:text-sm">지움</span>
              </button>
              <button
                onClick={() => pushDigit("0")}
                disabled={loading || !!modal}
                className={keyClass}
              >
                <span className="leading-none tabular-nums">0</span>
              </button>
              <button
                onClick={submitNow}
                disabled={loading || !!modal || digits.length !== 4}
                className="flex h-20 items-center justify-center gap-1.5 rounded-2xl bg-[#0052ff] font-black text-white shadow-xl shadow-[#0052ff]/30 transition-all duration-100 active:scale-95 active:bg-blue-600 disabled:opacity-40 sm:h-24 md:h-28"
              >
                <span className="text-xl sm:text-2xl">출석</span>
                <span className="text-2xl sm:text-3xl">→</span>
              </button>
            </div>
          </div>
        )}

        {checkinMode === "phone_last4" && (
          <div className="hidden w-full landscape:grid landscape:h-full landscape:grid-cols-12 landscape:items-stretch landscape:gap-16">
            {/* Left: headline + PIN slots + helper card */}
            <section className="landscape:col-span-5 flex flex-col justify-center gap-7 text-left">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-4 py-2 text-sm font-semibold tracking-wide text-blue-400">
                  <span className="size-2 animate-pulse rounded-full bg-blue-400" />
                  <span>{academyName ?? "매치체크 키오스크"}</span>
                </div>
                <h1 className="flex flex-col gap-1 text-4xl font-bold leading-normal tracking-normal text-white xl:text-5xl">
                  <span>전화번호 뒷 4자리를</span>
                  <span className="bg-gradient-to-r from-blue-400 via-blue-200 to-white bg-clip-text text-transparent">
                    눌러주세요
                  </span>
                </h1>
                <div className="mt-1 inline-flex items-center gap-2.5 whitespace-nowrap rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-lg font-bold text-rose-400 xl:text-xl">
                  <span className="text-2xl">⚠️</span>
                  <span>신중하게 눌러주세요! 실수로 누르면 -100 포인트</span>
                </div>
              </div>

              <div>
                <div className="grid max-w-[520px] grid-cols-4 gap-4">
                  {[0, 1, 2, 3].map((i) => {
                    const filled = Boolean(digits[i]);
                    const active = i === digits.length;
                    return (
                      <div
                        key={i}
                        className={`flex aspect-[3/4] items-center justify-center rounded-2xl border-2 transition-all duration-150 ${
                          filled
                            ? "border-blue-500/80 bg-gradient-to-b from-[#1c2438] to-[#121929] shadow-[0_0_24px_rgba(37,99,235,0.28)]"
                            : active
                              ? "border-blue-400 bg-gradient-to-b from-[#18233d] to-[#0e1628] shadow-[0_0_30px_rgba(59,130,246,0.45)] ring-4 ring-blue-500/20"
                              : "border-slate-700/60 bg-[#111726]/60"
                        }`}
                      >
                        {filled ? (
                          <span className="text-5xl font-black tracking-tighter text-white drop-shadow-md">
                            {digits[i]}
                          </span>
                        ) : active ? (
                          <span className="h-2 w-6 animate-pulse rounded-full bg-blue-400 shadow-[0_0_10px_#60a5fa]" />
                        ) : (
                          <span className="size-3 rounded-full bg-slate-700/90" />
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 flex items-center gap-2 text-base font-medium text-slate-400">
                  <span className="size-2.5 rounded-full bg-blue-500 shadow-[0_0_6px_#3b82f6]" />
                  <span>4자리를 입력하면 자동으로 출결이 체크됩니다</span>
                </div>
              </div>

              <div className="flex max-w-[520px] items-center gap-5 rounded-2xl border border-slate-700/50 bg-gradient-to-r from-[#1b2337]/90 via-[#182035]/80 to-slate-900/70 p-5 shadow-lg backdrop-blur-sm">
                <div className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/20 text-blue-400 shadow-inner">
                  <svg className="size-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      d="M13 10V3L4 14h7v7l9-11h-7z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2.2"
                    />
                  </svg>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-lg font-bold tracking-tight text-white">
                    <span>1초 자동 안심 등·하원</span>
                    <span className="rounded border border-emerald-500/30 bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                      실시간 전송
                    </span>
                  </div>
                  <div className="mt-1 truncate text-base leading-normal text-slate-400">
                    입력 즉시 학부모님 스마트폰으로 알림톡 발송
                  </div>
                </div>
              </div>
            </section>

            {/* Right: glass keypad panel */}
            <section className="landscape:col-span-7 flex h-full flex-col items-center justify-center">
              <div className="flex h-full w-full flex-col justify-center rounded-[32px] border border-slate-800/80 bg-slate-950/60 p-6 shadow-2xl backdrop-blur-xl xl:p-8">
                <div className="grid h-full auto-rows-fr grid-cols-3 gap-4 xl:gap-6">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <button
                      key={d}
                      onClick={() => pushDigit(d)}
                      disabled={loading || !!modal}
                      className="flex items-center justify-center rounded-2xl border border-slate-700/60 bg-gradient-to-b from-[#212b45] to-[#182035] text-4xl font-extrabold text-white shadow-lg transition-all duration-100 active:scale-95 active:from-[#283556] active:to-[#1e2842] disabled:opacity-40 xl:text-5xl"
                    >
                      <span className="leading-none tabular-nums">{d}</span>
                    </button>
                  ))}
                  <button
                    onClick={backspace}
                    disabled={loading || !!modal}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-amber-500/30 bg-gradient-to-b from-[#2a2338] to-[#1f1a2c] text-amber-400 shadow-md transition-all duration-100 active:scale-95 disabled:opacity-40"
                  >
                    <svg className="size-8 xl:size-9" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l6.414-6.414a2 2 0 011.414-.586H19a2 2 0 012 2v10a2 2 0 01-2 2h-9.172a2 2 0 01-1.414-.586L3 12z"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2.2"
                      />
                    </svg>
                    <span className="text-sm font-bold tracking-wider text-slate-300 xl:text-base">지움</span>
                  </button>
                  <button
                    onClick={() => pushDigit("0")}
                    disabled={loading || !!modal}
                    className="flex items-center justify-center rounded-2xl border border-slate-700/60 bg-gradient-to-b from-[#212b45] to-[#182035] text-4xl font-extrabold text-white shadow-lg transition-all duration-100 active:scale-95 active:from-[#283556] active:to-[#1e2842] disabled:opacity-40 xl:text-5xl"
                  >
                    <span className="leading-none tabular-nums">0</span>
                  </button>
                  <button
                    onClick={submitNow}
                    disabled={loading || !!modal || digits.length !== 4}
                    className="flex items-center justify-center gap-2 rounded-2xl border border-blue-400/50 bg-gradient-to-br from-[#2563eb] via-[#1d4ed8] to-[#1e40af] text-2xl font-black text-white shadow-[0_10px_28px_rgba(37,99,235,0.45)] transition-all duration-100 active:scale-95 disabled:opacity-40 xl:text-3xl"
                  >
                    <span className="tracking-tight">출석</span>
                    <svg className="size-6 xl:size-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        d="M13 7l5 5m0 0l-5 5m5-5H6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2.8"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {checkinMode === "chosung" && (
          <div className="animate-fade-in-up flex w-full flex-1 flex-col items-center landscape:h-full landscape:items-stretch">
            {roster === null && (
              <p className="text-sm text-[#8d90a2]">불러오는 중...</p>
            )}
            {roster && (
              <ChosungPicker
                key={resetKey}
                roster={roster}
                academyName={academyName}
                todaySummary={todaySummary}
                onPendingStudent={(student) =>
                  setModal({ type: "confirm_single", student, last4: "" })
                }
                onOpenStatus={() => setStatusOpen(true)}
                disabled={loading}
              />
            )}
          </div>
        )}
      </div>

      <div className="relative z-10 w-full max-w-lg pt-2 pb-safe landscape:max-w-[1360px] landscape:pt-3">
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 shadow-lg backdrop-blur-md transition-colors landscape:hidden ${
            toast?.variant === "error"
              ? "border-rose-500/30 bg-rose-950/60"
              : "border-[#434656]/30 bg-[#262a34]/90"
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex size-7 shrink-0 items-center justify-center rounded-full ${
                toast?.variant === "error"
                  ? "bg-rose-500/20 text-rose-400"
                  : "bg-[#0052ff]/20 text-[#7bd0ff]"
              }`}
            >
              {toast?.variant === "error" ? "!" : "✓"}
            </div>
            <div className="flex min-w-0 items-center gap-2 truncate">
              {toast ? (
                toast.variant === "success" ? (
                  <>
                    <span className="truncate text-sm font-bold text-[#dfe2ef] sm:text-base">
                      방금 출석: {toast.name}
                    </span>
                    <span className="hidden truncate text-xs text-[#8d90a2] sm:inline-block">
                      • {toast.time} · 학부모 카카오 알림톡 전송완료
                    </span>
                  </>
                ) : (
                  <span className="truncate text-sm font-bold text-rose-300 sm:text-base">
                    {toast.message}
                  </span>
                )
              ) : (
                <span className="truncate text-sm font-medium text-[#8d90a2]">
                  아직 오늘 체크인한 친구가 없어요
                </span>
              )}
            </div>
          </div>
          {toast?.variant === "success" && (
            <div className="flex shrink-0 items-center pl-2 text-[#7bd0ff]">🔔</div>
          )}
        </div>
        {toast && (
          <div className="hidden items-center gap-2 pt-3 text-xs text-slate-500 landscape:flex">
            <span
              className={`size-1.5 shrink-0 rounded-full ${
                toast.variant === "error" ? "bg-rose-400" : "bg-[#7bd0ff]"
              }`}
            />
            <span className="truncate">
              {toast.variant === "success" ? (
                <>
                  <span className="font-semibold text-slate-300">
                    방금 출석: {toast.name}
                  </span>
                  <span className="text-slate-500">
                    {" "}
                    · {toast.time} · 알림톡 전송완료
                  </span>
                </>
              ) : (
                <span className="font-semibold text-rose-300">{toast.message}</span>
              )}
            </span>
          </div>
        )}
      </div>

      {statusOpen && (
        <div className="fixed inset-0 z-40 flex flex-col bg-[#0a0e17] p-6 sm:p-10">
          <div className="flex w-full items-center justify-between pb-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold tracking-wide text-amber-400 uppercase">
                <span className="size-2 animate-pulse rounded-full bg-amber-400" />
                실시간 출석 현황
              </div>
              <div className="mt-1 text-5xl font-black text-white sm:text-6xl">
                오늘 {todaySummary?.count ?? 0}명 출석
              </div>
            </div>
            <button
              onClick={() => setStatusOpen(false)}
              className="flex h-16 items-center gap-2 rounded-2xl bg-[#262a34] px-6 text-xl font-bold text-[#c3c5d9] shadow-sm transition-all active:scale-95 active:bg-[#31353f] active:text-white"
            >
              <span className="text-2xl leading-none">✕</span>
              닫기
            </button>
          </div>
          <div className="flex-1 overflow-y-auto rounded-3xl border border-[#232736] bg-[#131722] p-4 sm:p-6">
            {statusList === null ? (
              <p className="py-10 text-center text-base text-[#8d90a2]">불러오는 중...</p>
            ) : statusList.length === 0 ? (
              <p className="py-10 text-center text-base text-[#8d90a2]">
                아직 오늘 출석한 원생이 없어요
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {statusList.map((c, i) => {
                  const color = avatarColor(c.name);
                  const isFirst = i === 0;
                  const rank = statusList.length - i;
                  return (
                    <div
                      key={`${c.name}-${c.checkedInAt}-${i}`}
                      className={`relative flex items-center gap-3 overflow-hidden rounded-xl px-4 py-3.5 ${
                        isFirst ? "bg-[#1b2337] ring-1 ring-amber-400/40" : "bg-[#1c1f29]"
                      }`}
                    >
                      {isFirst && <div className="absolute inset-y-0 left-0 w-1 rounded-l-xl bg-amber-400" />}
                      <div
                        className={`flex size-10 shrink-0 items-center justify-center rounded-full text-base font-bold ${
                          isFirst ? "bg-amber-400 text-[#1a1304]" : `${color.bg} ${color.text}`
                        }`}
                      >
                        {rank}
                      </div>
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <span className="truncate text-lg font-bold text-white">{c.name}</span>
                        {c.countToday > 1 && (
                          <span
                            title="오늘 여러 번 출석 체크됨"
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              ORDINAL_BADGE_DARK_COLORS[
                                Math.min(c.ordinal - 1, ORDINAL_BADGE_DARK_COLORS.length - 1)
                              ]
                            }`}
                          >
                            {c.ordinal}회차
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        {isFirst && (
                          <span className="rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">
                            방금
                          </span>
                        )}
                        <span className="font-mono text-sm font-semibold text-[#8d90a2]">
                          {formatTime(c.checkedInAt)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {modal && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a0e17]/90 p-6 backdrop-blur-xl"
          onClick={() => {
            setModal(null);
            setResetKey((k) => k + 1);
          }}
        >
          {modal.type === "confirm_single" ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex w-full max-w-3xl flex-col overflow-hidden rounded-[2.5rem] border border-[#232736] bg-[#181b25] px-10 py-10 shadow-2xl sm:px-16"
            >
              <div className="pointer-events-none absolute -top-20 -right-20 size-60 rounded-full bg-[#0052ff]/10 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-20 -left-20 size-60 rounded-full bg-[#0052ff]/10 blur-3xl" />

              <div className="flex w-full items-center justify-between border-b border-[#232736] pb-6">
                <button
                  onClick={() => setModal(null)}
                  disabled={loading}
                  className="flex items-center gap-2 rounded-2xl bg-[#262a34] px-5 py-3 text-lg font-bold text-[#c3c5d9] shadow-sm transition-all active:scale-95 active:bg-[#31353f] active:text-white disabled:opacity-40"
                >
                  <span>←</span>
                  <span>다시 입력</span>
                </button>
                <p className="text-lg font-semibold text-[#8d90a2]">확인해주세요</p>
              </div>

              <div className="flex w-full flex-col items-center gap-3 py-14 text-center">
                {modal.last4 && (
                  <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-blue-800/40 bg-blue-950/60 px-4 py-1.5 text-sm font-semibold text-blue-400">
                    <span className="size-2 animate-pulse rounded-full bg-[#b7c4ff]" />
                    <span className="tracking-wide">번호 끝자리 {modal.last4}</span>
                  </div>
                )}
                <h1 className="text-[5.2rem] leading-[1.05] font-extrabold tracking-[-0.01em] text-white">
                  {modal.student.name}
                </h1>
                <p className="text-xl font-semibold tracking-wide text-[#8d90a2]">
                  본인이 맞나요?
                </p>
              </div>

              <button
                onClick={() => confirmStudent(modal.student.id, false)}
                disabled={loading}
                className="flex h-32 w-full items-center justify-center gap-4 rounded-3xl bg-[#0052ff] text-5xl font-black text-white shadow-lg shadow-blue-600/30 transition-all active:scale-95 active:bg-blue-600 disabled:opacity-40"
              >
                <span>✓</span>
                <span>네, 맞아요</span>
              </button>
            </div>
          ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            className={
              modal.type === "multiple"
                ? "flex w-full max-w-lg flex-col items-center gap-5 rounded-2xl border border-[#434656]/40 bg-[#1c1f29] p-6 text-center shadow-2xl sm:p-8"
                : "flex w-full max-w-2xl flex-col items-center gap-8 rounded-[2.5rem] border border-[#434656]/40 bg-[#1c1f29] p-10 text-center shadow-2xl sm:p-14"
            }
          >
            {modal.type === "multiple" ? (
              <>
                <div className="w-full space-y-1.5">
                  <div className="mx-auto mb-1 inline-flex items-center gap-1.5 rounded-full bg-[#0052ff]/20 px-3 py-1 text-xs font-bold text-[#b7c4ff]">
                    함께 등록된 학생
                  </div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-[#dfe2ef] sm:text-3xl">
                    원생을 선택해주세요
                  </h2>
                  <p className="text-sm font-medium text-[#8d90a2] sm:text-base">
                    같은 번호로 등록된 학생 {modal.students.length}명
                  </p>
                </div>
                <div className="flex w-full flex-col gap-3 pt-1 text-left">
                  {modal.students.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => confirmStudent(s.id, false)}
                      disabled={loading}
                      className="flex w-full items-center justify-between gap-3.5 rounded-2xl border border-[#434656]/30 bg-[#262a34] p-4 transition-all active:scale-[0.98] disabled:opacity-40 sm:p-5"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#0052ff]/20 text-xl font-extrabold text-[#b7c4ff]">
                          {s.name[0]}
                        </div>
                        <span className="text-xl font-black tracking-tight text-[#dfe2ef] sm:text-2xl">
                          {s.name}
                        </span>
                      </div>
                      <span className="flex shrink-0 items-center gap-2 rounded-xl bg-[#0052ff] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#0052ff]/30">
                        <span>✓</span>
                        이 학생 출석하기
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setModal(null)}
                  className="pt-1 text-sm font-semibold text-[#8d90a2] transition-colors hover:text-[#dfe2ef]"
                >
                  찾는 학생이 아닌가요? 다시 입력하기
                </button>
              </>
            ) : (
              <>
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-amber-500/15 text-5xl">
                  🤔
                </div>
                <h2 className="text-3xl font-bold leading-snug text-[#dfe2ef] sm:text-4xl">
                  {modal.student.name}
                  <span className="text-[#8d90a2]">님, </span>
                  오늘 이미
                  <br />
                  <span className="text-amber-400">{modal.count}번</span> 출석했어요
                  <br />
                  <span className="text-[#8d90a2]">또 출석하시겠어요?</span>
                </h2>
                <div className="flex gap-4">
                  <button
                    onClick={() => {
                      setModal(null);
                      setResetKey((k) => k + 1);
                    }}
                    disabled={loading}
                    className="rounded-2xl bg-[#262a34] px-8 py-5 text-xl font-semibold text-[#c3c5d9] shadow-sm transition-all active:scale-95 active:bg-[#31353f]"
                  >
                    아니요
                  </button>
                  <button
                    onClick={() => confirmStudent(modal.student.id, true)}
                    disabled={loading}
                    className="rounded-2xl bg-emerald-500 px-8 py-5 text-xl font-semibold text-white shadow-[0_4px_16px_-4px_rgba(16,185,129,0.4)] transition-all active:scale-95 active:bg-emerald-600"
                  >
                    네, 출석할게요
                  </button>
                </div>
              </>
            )}
          </div>
          )}
        </div>
      )}
    </div>
  );
}
