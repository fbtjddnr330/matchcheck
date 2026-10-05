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
type TodayCheckin = {
  checkedInAt: string;
  name: string;
  notificationStatus: "sent" | "failed" | null;
  notificationError: string | null;
};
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
  });
}

function TodayLog({
  slug,
  onClose,
}: {
  slug: string;
  onClose: () => void;
}) {
  const [checkins, setCheckins] = useState<TodayCheckin[] | null>(null);

  useEffect(() => {
    fetch(`/api/kiosk/${slug}/today`)
      .then((r) => r.json())
      .then((d) => setCheckins(d.checkins ?? []))
      .catch(() => setCheckins([]));
  }, [slug]);

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-in-up flex max-h-[80vh] w-full max-w-sm flex-col rounded-t-3xl border border-[#434656]/40 bg-[#1c1f29] p-5 shadow-2xl sm:rounded-3xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#dfe2ef]">오늘 출석 현황</h2>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#8d90a2] active:bg-[#262a34]"
          >
            ✕
          </button>
        </div>

        {checkins === null && (
          <p className="py-8 text-center text-sm text-[#8d90a2]">
            불러오는 중...
          </p>
        )}
        {checkins?.length === 0 && (
          <p className="py-8 text-center text-sm text-[#8d90a2]">
            아직 오늘 체크인한 친구가 없어요
          </p>
        )}
        {checkins && checkins.length > 0 && (
          <div className="flex flex-col gap-1 overflow-y-auto">
            {checkins.map((c, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 odd:bg-[#262a34]"
              >
                <span className="text-sm font-medium text-[#dfe2ef]">
                  {c.name}
                </span>
                <div className="flex flex-col items-end gap-0.5">
                  <div className="flex items-center gap-1">
                    <span className="text-sm tabular-nums text-[#8d90a2]">
                      {formatTime(c.checkedInAt)}
                    </span>
                    {c.notificationStatus === "sent" && (
                      <span className="text-[#7bd0ff]" title="알림톡 발송됨">
                        ✓
                      </span>
                    )}
                    {c.notificationStatus === "failed" && (
                      <span className="text-rose-400" title="알림톡 발송 실패">
                        ⚠
                      </span>
                    )}
                  </div>
                  {c.notificationStatus === "failed" &&
                    c.notificationError && (
                      <span className="text-[10px] text-rose-400">
                        {c.notificationError}
                      </span>
                    )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ChosungPicker({
  roster,
  onSelectStudent,
  disabled,
}: {
  roster: Student[];
  onSelectStudent: (id: string) => void;
  disabled: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [pending, setPending] = useState<Student | null>(null);

  const available = CHOSUNG_LIST.filter((c) =>
    roster.some((s) => getChosung(s.name[0]) === c)
  );
  const matches = selected
    ? roster.filter((s) => getChosung(s.name[0]) === selected)
    : [];

  if (pending) {
    return (
      <div className="flex w-full flex-col items-center gap-6 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#0052ff]/15 text-4xl">
          🙋
        </div>
        <p className="flex flex-wrap items-baseline justify-center gap-x-1.5">
          <span className="text-4xl font-extrabold text-[#b7c4ff]">
            {pending.name}
          </span>
          <span className="text-lg font-bold text-[#8d90a2]">님 맞나요?</span>
        </p>
        <div className="flex w-full flex-col items-center gap-2">
          <button
            onClick={() => onSelectStudent(pending.id)}
            disabled={disabled}
            className="w-full rounded-full bg-[#0052ff] px-6 py-5 text-xl font-bold text-white shadow-[0_8px_24px_-6px_rgba(0,82,255,0.5)] transition-all active:scale-95 active:bg-blue-600 disabled:opacity-40"
          >
            네, 맞아요
          </button>
          <button
            onClick={() => setPending(null)}
            disabled={disabled}
            className="rounded-full px-5 py-2.5 text-sm font-semibold text-[#8d90a2] transition-all active:scale-95 active:bg-[#262a34] active:text-rose-400 disabled:opacity-40"
          >
            아니요, 다시 고를게요
          </button>
        </div>
      </div>
    );
  }

  if (!selected) {
    return (
      <div className="flex w-full flex-col items-center">
        <h1 className="mb-1 text-2xl font-extrabold text-[#dfe2ef]">
          이름 초성을 눌러주세요
        </h1>
        <p className="mb-10 text-sm text-[#8d90a2]">
          내 이름 첫 글자의 초성을 골라주세요
        </p>
        <div className="grid w-full grid-cols-4 gap-2.5 portrait:grid-cols-3 landscape:grid-cols-5 sm:gap-3.5 md:gap-4">
          {available.map((c) => (
            <button
              key={c}
              onClick={() => setSelected(c)}
              disabled={disabled}
              className="aspect-square rounded-full bg-[#262a34] text-3xl font-bold text-[#dfe2ef] shadow-md transition-all duration-100 active:scale-90 active:bg-[#0052ff] active:text-white disabled:opacity-40 sm:text-4xl md:text-5xl"
            >
              {c}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <button
        onClick={() => setSelected(null)}
        disabled={disabled}
        className="flex items-center gap-1.5 self-start rounded-2xl bg-[#262a34] px-5 py-3 text-base font-bold text-rose-400 shadow-sm transition-all active:scale-95 active:bg-[#31353f] disabled:opacity-40"
      >
        <span className="text-xl leading-none">←</span>
        다시 선택
      </button>
      <div className="grid w-full grid-cols-2 gap-3 landscape:grid-cols-3">
        {matches.map((s) => (
          <button
            key={s.id}
            onClick={() => setPending(s)}
            disabled={disabled}
            className="rounded-2xl bg-[#262a34] px-4 py-6 text-xl font-bold text-[#dfe2ef] shadow-md transition-all active:scale-95 active:bg-[#0052ff]/20 disabled:opacity-40"
          >
            {s.name}
          </button>
        ))}
      </div>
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
  const [showLog, setShowLog] = useState(false);
  const [clock, setClock] = useState<string | null>(null);
  const autoSubmitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function tick() {
      setClock(
        new Date().toLocaleTimeString("ko-KR", {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    }
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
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
      className="relative flex min-h-dvh touch-manipulation select-none flex-col items-center overflow-y-auto overflow-x-hidden bg-[#0f131c] p-6"
      style={{
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
        paddingLeft: "max(1.5rem, env(safe-area-inset-left))",
        paddingRight: "max(1.5rem, env(safe-area-inset-right))",
      }}
    >
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[36rem] -translate-x-1/2 rounded-full bg-[#0052ff]/10 blur-[120px]" />

      <div className="relative z-10 flex w-full max-w-2xl items-center justify-between pb-2">
        <div className="flex items-center gap-3">
          <Image
            src="/logo.jpg"
            alt="매치체크"
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-xl object-cover shadow-md"
          />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-[#dfe2ef]">
                매치체크
              </span>
              <span className="rounded-full bg-[#262a34] px-2 py-0.5 text-[10px] font-bold text-[#c3c5d9]">
                키오스크
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#8d90a2]">
              {academyName ?? "실시간 출결 시스템"}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowLog((v) => !v)}
            className="rounded-full bg-[#262a34] px-3 py-1.5 text-xs font-semibold text-[#c3c5d9] shadow-sm active:bg-[#31353f]"
          >
            오늘 출석
          </button>
          <div className="flex items-center gap-1.5 rounded-full border border-[#434656]/30 bg-[#262a34] px-3 py-1.5">
            <span className="size-2 animate-pulse rounded-full bg-rose-400" />
            <span className="text-[10px] font-bold tracking-wider text-rose-400 uppercase">
              LIVE
            </span>
          </div>
          {clock && (
            <div className="flex items-center gap-1.5 rounded-full border border-[#434656]/30 bg-[#262a34] px-3.5 py-1.5">
              <span className="text-sm font-bold tracking-tight text-[#dfe2ef] tabular-nums">
                {clock}
              </span>
            </div>
          )}
        </div>
      </div>

      {showLog && <TodayLog slug={slug} onClose={() => setShowLog(false)} />}

      <div className="relative z-10 flex w-full max-w-lg flex-1 flex-col items-center justify-center">
        {checkinMode === "phone_last4" && (
          <div className="flex w-full flex-col items-center space-y-4 py-3 text-center">
            <div className="space-y-1.5">
              <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-[#dfe2ef] sm:text-4xl">
                전화번호 뒷 4자리를 눌러주세요
              </h1>
              <p className="text-base font-medium text-[#c3c5d9] sm:text-lg">
                학부모 또는 관원 등록 전화번호 뒷자리 입력
              </p>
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
                className="flex h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-[#1c1f29] text-[#c3c5d9] shadow-md transition-all duration-100 active:scale-95 active:bg-[#31353f] active:text-white disabled:opacity-40 sm:h-24 md:h-28"
              >
                <span className="text-2xl leading-none sm:text-3xl">⌫</span>
                <span className="text-xs font-bold leading-none sm:text-sm">지움</span>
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

        {checkinMode === "chosung" && (
          <div className="animate-fade-in-up flex w-full flex-col items-center">
            {roster === null && (
              <p className="text-sm text-[#8d90a2]">불러오는 중...</p>
            )}
            {roster && (
              <ChosungPicker
                key={resetKey}
                roster={roster}
                onSelectStudent={(id) => confirmStudent(id, false)}
                disabled={loading}
              />
            )}
          </div>
        )}
      </div>

      <div className="relative z-10 w-full max-w-lg pt-2 pb-safe">
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 shadow-lg backdrop-blur-md transition-colors ${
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
        <div className="flex items-center justify-between pt-3 text-[11px] text-[#8d90a2]">
          <span className="font-semibold">매치체크(MatchCheck) 키오스크 모드</span>
          <span className="hidden sm:inline">인식이 잘 안 되나요? 안내 데스크 선생님께 말씀해 주세요.</span>
        </div>
      </div>

      {modal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0a0e17]/90 p-6 backdrop-blur-xl">
          {modal.type === "confirm_single" ? (
            <div className="relative flex w-full max-w-sm flex-col items-center overflow-hidden rounded-3xl border border-[#232736] bg-[#181b25] p-7 text-center shadow-2xl">
              <div className="pointer-events-none absolute -top-16 -right-16 size-36 rounded-full bg-[#0052ff]/10 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-16 -left-16 size-36 rounded-full bg-[#0052ff]/10 blur-3xl" />
              <div className="mb-6 flex w-full justify-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-800/40 bg-blue-950/60 px-4 py-1.5 text-sm font-semibold text-blue-400">
                  <span className="size-2 animate-pulse rounded-full bg-[#b7c4ff]" />
                  <span className="tracking-wide">번호 끝자리 {modal.last4}</span>
                </div>
              </div>
              <div className="mb-6 flex w-full flex-col items-center">
                <p className="mb-1.5 text-[11px] font-bold tracking-[0.14em] text-[#8d90a2] uppercase">
                  확인해주세요
                </p>
                <h1 className="mb-1 text-5xl font-extrabold tracking-[-0.01em] text-white">
                  {modal.student.name}
                </h1>
                <p className="text-sm font-semibold tracking-wide text-[#8d90a2]">
                  본인이 맞나요?
                </p>
              </div>
              <div className="flex w-full flex-col items-center gap-3">
                <button
                  onClick={() => confirmStudent(modal.student.id, false)}
                  disabled={loading}
                  className="flex h-24 w-full items-center justify-center gap-3 rounded-2xl bg-[#0052ff] text-3xl font-black text-white shadow-lg shadow-blue-600/30 transition-all active:scale-95 active:bg-blue-600 disabled:opacity-40"
                >
                  <span>✓</span>
                  <span>네, 맞아요</span>
                </button>
                <button
                  onClick={() => setModal(null)}
                  disabled={loading}
                  className="flex h-14 w-full items-center justify-center gap-1.5 rounded-2xl bg-[#262a34] text-base font-bold text-[#c3c5d9] shadow-sm transition-all active:scale-95 active:bg-[#31353f] active:text-white disabled:opacity-40"
                >
                  <span>←</span>
                  <span>아니요, 다시 입력할게요</span>
                </button>
              </div>
            </div>
          ) : (
          <div className="flex w-full max-w-lg flex-col items-center gap-5 rounded-2xl border border-[#434656]/40 bg-[#1c1f29] p-6 text-center shadow-2xl sm:p-8">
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
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-500/15 text-3xl">
                  🤔
                </div>
                <h2 className="text-xl font-bold text-[#dfe2ef]">
                  {modal.student.name}
                  <span className="text-[#8d90a2]">님, </span>
                  오늘 이미
                  <br />
                  <span className="text-amber-400">{modal.count}번</span> 출석했어요
                  <br />
                  <span className="text-[#8d90a2]">또 출석하시겠어요?</span>
                </h2>
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setModal(null);
                      setResetKey((k) => k + 1);
                    }}
                    disabled={loading}
                    className="rounded-2xl bg-[#262a34] px-6 py-3.5 text-base font-semibold text-[#c3c5d9] shadow-sm transition-all active:scale-95 active:bg-[#31353f]"
                  >
                    아니요
                  </button>
                  <button
                    onClick={() => confirmStudent(modal.student.id, true)}
                    disabled={loading}
                    className="rounded-2xl bg-emerald-500 px-6 py-3.5 text-base font-semibold text-white shadow-[0_4px_16px_-4px_rgba(16,185,129,0.4)] transition-all active:scale-95 active:bg-emerald-600"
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
