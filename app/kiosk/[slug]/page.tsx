"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CHOSUNG_LIST, getChosung } from "@/lib/chosung";

type Student = { id: string; name: string };
type CheckinMode = "phone_last4" | "chosung";
type Result =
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
      className="fixed inset-0 z-20 flex items-end justify-center bg-slate-900/30 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-in-up flex max-h-[80vh] w-full max-w-sm flex-col rounded-t-3xl border border-slate-100 bg-white p-5 shadow-2xl sm:rounded-3xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">오늘 출석 현황</h2>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-300 active:bg-slate-100"
          >
            ✕
          </button>
        </div>

        {checkins === null && (
          <p className="py-8 text-center text-sm text-slate-300">
            불러오는 중...
          </p>
        )}
        {checkins?.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-300">
            아직 오늘 체크인한 친구가 없어요
          </p>
        )}
        {checkins && checkins.length > 0 && (
          <div className="flex flex-col gap-1 overflow-y-auto">
            {checkins.map((c, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 odd:bg-slate-50"
              >
                <span className="text-sm font-medium text-slate-700">
                  {c.name}
                </span>
                <div className="flex flex-col items-end gap-0.5">
                  <div className="flex items-center gap-1">
                    <span className="text-sm tabular-nums text-slate-400">
                      {formatTime(c.checkedInAt)}
                    </span>
                    {c.notificationStatus === "sent" && (
                      <span
                        className="text-emerald-500"
                        title="알림톡 발송됨"
                      >
                        ✓
                      </span>
                    )}
                    {c.notificationStatus === "failed" && (
                      <span
                        className="text-rose-400"
                        title="알림톡 발송 실패"
                      >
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

function Keypad({
  onDigit,
  onBackspace,
  disabled,
}: {
  onDigit: (d: string) => void;
  onBackspace: () => void;
  disabled: boolean;
}) {
  return (
    <div className="flex w-full flex-wrap">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
        <div key={d} className="w-1/3 p-2">
          <div className="relative w-full" style={{ paddingBottom: "100%" }}>
            <button
              onClick={() => onDigit(d)}
              disabled={disabled}
              className="absolute top-0 right-0 bottom-0 left-0 flex items-center justify-center rounded-full border border-slate-100 bg-white font-bold text-slate-700 shadow-[0_4px_16px_-4px_rgba(99,102,241,0.15)] transition-all duration-100 active:scale-90 active:bg-primary/10 active:text-primary disabled:opacity-40"
            >
              <span
                className="leading-none tabular-nums"
                style={{ fontSize: "clamp(2.5rem, 9vw, 3.5rem)" }}
              >
                {d}
              </span>
            </button>
          </div>
        </div>
      ))}
      <div className="w-1/3 p-2">
        <div className="relative w-full" style={{ paddingBottom: "100%" }}>
          <button
            onClick={onBackspace}
            disabled={disabled}
            className="absolute top-0 right-0 bottom-0 left-0 flex flex-col items-center justify-center gap-1 rounded-full border border-rose-100 bg-rose-50 text-rose-400 transition-all duration-100 active:scale-90 active:bg-rose-100 active:text-rose-500 disabled:opacity-40"
          >
            <span className="leading-none" style={{ fontSize: "clamp(1.75rem, 7vw, 2.5rem)" }}>
              ⌫
            </span>
            <span
              className="font-bold leading-none"
              style={{ fontSize: "clamp(0.875rem, 3.2vw, 1.25rem)" }}
            >
              지우기
            </span>
          </button>
        </div>
      </div>
      <div className="w-1/3 p-2">
        <div className="relative w-full" style={{ paddingBottom: "100%" }}>
          <button
            onClick={() => onDigit("0")}
            disabled={disabled}
            className="absolute top-0 right-0 bottom-0 left-0 flex items-center justify-center rounded-full border border-slate-100 bg-white font-bold text-slate-700 shadow-[0_4px_16px_-4px_rgba(99,102,241,0.15)] transition-all duration-100 active:scale-90 active:bg-primary/10 active:text-primary disabled:opacity-40"
          >
            <span
              className="leading-none tabular-nums"
              style={{ fontSize: "clamp(2.5rem, 9vw, 3.5rem)" }}
            >
              0
            </span>
          </button>
        </div>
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
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-4xl">
          🙋
        </div>
        <p className="flex flex-wrap items-baseline justify-center gap-x-1.5">
          <span className="text-4xl font-extrabold text-primary">
            {pending.name}
          </span>
          <span className="text-lg font-bold text-slate-400">
            님 맞나요?
          </span>
        </p>
        <div className="flex w-full flex-col items-center gap-2">
          <button
            onClick={() => onSelectStudent(pending.id)}
            disabled={disabled}
            className="w-full rounded-full bg-primary px-6 py-5 text-xl font-bold text-white shadow-[0_8px_24px_-6px_rgba(139,92,246,0.5)] transition-all active:scale-95 active:bg-primary/90 disabled:opacity-40"
          >
            네, 맞아요
          </button>
          <button
            onClick={() => setPending(null)}
            disabled={disabled}
            className="rounded-full px-5 py-2.5 text-sm font-semibold text-slate-400 transition-all active:scale-95 active:bg-rose-50 active:text-rose-400 disabled:opacity-40"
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
        <h1 className="mb-1 text-2xl font-extrabold text-slate-800">
          이름 초성을 눌러주세요
        </h1>
        <p className="mb-10 text-sm text-slate-400">
          내 이름 첫 글자의 초성을 골라주세요
        </p>
        <div className="flex w-full flex-wrap">
          {available.map((c) => (
            <div key={c} className="w-1/4 p-1.5 portrait:w-1/3 landscape:w-1/5">
              <div className="relative w-full" style={{ paddingBottom: "100%" }}>
                <button
                  onClick={() => setSelected(c)}
                  disabled={disabled}
                  className="absolute top-0 right-0 bottom-0 left-0 flex items-center justify-center rounded-full border border-slate-100 bg-white font-bold text-slate-700 shadow-[0_4px_16px_-4px_rgba(99,102,241,0.15)] transition-all duration-100 active:scale-90 active:bg-primary/10 active:text-primary disabled:opacity-40"
                >
                  <span
                    className="leading-none"
                    style={{ fontSize: "clamp(2.75rem, 11vw, 4.5rem)" }}
                  >
                    {c}
                  </span>
                </button>
              </div>
            </div>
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
        className="flex items-center gap-1.5 self-start rounded-2xl border border-rose-100 bg-rose-50 px-5 py-3 text-base font-bold text-rose-400 shadow-sm transition-all active:scale-95 active:bg-rose-100 disabled:opacity-40"
      >
        <span className="text-xl leading-none">←</span>
        다시 선택
      </button>
      <div className="flex w-full flex-wrap">
        {matches.map((s) => (
          <div key={s.id} className="w-1/2 p-1.5 landscape:w-1/3">
            <button
              onClick={() => setPending(s)}
              disabled={disabled}
              className="w-full rounded-2xl border border-slate-100 bg-white px-4 py-6 text-xl font-bold text-slate-700 shadow-[0_4px_16px_-4px_rgba(99,102,241,0.15)] transition-all active:scale-95 active:bg-primary/10 disabled:opacity-40"
            >
              {s.name}
            </button>
          </div>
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
  const [result, setResult] = useState<Result | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [clock, setClock] = useState<string | null>(null);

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

  function reset() {
    setDigits("");
    setResult(null);
    setResetKey((k) => k + 1);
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
      setResult(data);
      if (data.status !== "multiple" && data.status !== "duplicate_confirm") {
        setTimeout(reset, 2500);
      }
    } catch {
      setResult({ status: "invalid" });
      setTimeout(reset, 2500);
    } finally {
      setLoading(false);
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
      setResult(data);
      if (data.status !== "duplicate_confirm") {
        setTimeout(reset, 2500);
      }
    } catch {
      setResult({ status: "invalid" });
      setTimeout(reset, 2500);
    } finally {
      setLoading(false);
    }
  }

  function pressDigit(d: string) {
    if (loading || result) return;
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      submitLast4(next);
    }
  }

  function backspace() {
    if (loading || result) return;
    setDigits(digits.slice(0, -1));
  }

  useEffect(() => {
    if (result?.status !== "duplicate_confirm") return;
    const t = setTimeout(reset, 8000);
    return () => clearTimeout(t);
  }, [result]);

  const resultTone =
    result?.status === "single"
      ? "from-emerald-300/25 via-transparent"
      : result?.status === "not_found" || result?.status === "invalid"
        ? "from-rose-300/25 via-transparent"
        : result?.status === "duplicate_confirm"
          ? "from-amber-300/20 via-transparent"
          : "from-violet-300/20 via-transparent";

  return (
    <div
      className="relative flex min-h-dvh touch-manipulation select-none items-center justify-center overflow-y-auto overflow-x-hidden bg-gradient-to-br from-orange-50 via-rose-50 to-indigo-50 p-6"
      style={{
        paddingTop: "max(1.5rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
        paddingLeft: "max(1.5rem, env(safe-area-inset-left))",
        paddingRight: "max(1.5rem, env(safe-area-inset-right))",
      }}
    >
      <div
        className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${resultTone} to-transparent transition-colors duration-500`}
      />
      <div className="pointer-events-none absolute -top-32 -left-24 h-80 w-80 rounded-full bg-amber-300/40 blur-[100px]" />
      <div className="pointer-events-none absolute -top-40 right-0 h-96 w-96 rounded-full bg-sky-300/35 blur-[100px]" />
      <div className="pointer-events-none absolute -bottom-40 left-1/3 h-96 w-96 rounded-full bg-violet-300/30 blur-[110px]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-72 w-72 rounded-full bg-pink-300/30 blur-[100px]" />

      <button
        onClick={() => setShowLog(true)}
        className="absolute right-5 top-5 flex items-center gap-1.5 rounded-full border border-slate-100 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-500 shadow-sm backdrop-blur-sm active:bg-white"
        style={{
          top: "max(1.25rem, env(safe-area-inset-top))",
          right: "max(1.25rem, env(safe-area-inset-right))",
        }}
      >
        오늘 출석
      </button>

      <div
        className="absolute left-5 top-5 flex items-center gap-2"
        style={{
          top: "max(1.25rem, env(safe-area-inset-top))",
          left: "max(1.25rem, env(safe-area-inset-left))",
        }}
      >
        <button
          onClick={() => window.location.reload()}
          aria-label="새로고침"
          className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-100 bg-white/80 text-sm text-slate-300 shadow-sm backdrop-blur-sm active:bg-white active:text-slate-400"
        >
          ↻
        </button>
        {clock && (
          <span className="flex items-center gap-1.5 rounded-full border border-slate-100 bg-white/80 px-3 py-1.5 text-xs font-bold tabular-nums text-slate-500 shadow-sm backdrop-blur-sm">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
            {clock}
          </span>
        )}
      </div>

      {showLog && (
        <TodayLog slug={slug} onClose={() => setShowLog(false)} />
      )}

      <div
        className={`relative flex w-full flex-col items-center ${
          !result && checkinMode === "chosung" ? "max-w-2xl" : "max-w-md"
        }`}
      >
        {!result && checkinMode === "phone_last4" && (
          <div className="animate-fade-in-up flex w-full flex-col items-center">
            {academyName && (
              <p className="mb-2 text-sm font-bold tracking-wide text-primary">
                {academyName}
              </p>
            )}
            <h1 className="mb-1 text-2xl font-extrabold text-slate-800">
              전화번호 뒷 4자리
            </h1>
            <p className="mb-10 text-sm text-slate-400">
              부모님 전화번호 뒷 4자리를 입력해주세요.
            </p>

            <div className="mb-10 flex gap-5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex h-4 w-4 items-center justify-center border-b-2 border-slate-200 pb-3"
                >
                  {digits[i] && (
                    <span className="animate-dot-fill block h-3 w-3 rounded-full bg-primary" />
                  )}
                </div>
              ))}
            </div>

            <Keypad onDigit={pressDigit} onBackspace={backspace} disabled={loading} />
          </div>
        )}

        {!result && checkinMode === "chosung" && (
          <div className="animate-fade-in-up flex w-full flex-col items-center">
            {academyName && (
              <p className="mb-2 text-sm font-bold tracking-wide text-primary">
                {academyName}
              </p>
            )}

            {roster === null && (
              <p className="text-sm text-slate-300">불러오는 중...</p>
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

        {result?.status === "multiple" && (
          <div className="animate-fade-in-up flex flex-col items-center gap-6">
            <h2 className="text-center text-xl font-bold text-slate-800">
              같은 번호를 쓰는 학생이 있어요
              <br />
              <span className="text-slate-400">본인을 선택하세요</span>
            </h2>
            <div className="flex flex-wrap justify-center gap-3">
              {result.students.map((s) => (
                <button
                  key={s.id}
                  onClick={() => confirmStudent(s.id, false)}
                  disabled={loading}
                  className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-6 py-4 text-lg font-semibold text-slate-700 shadow-[0_4px_16px_-4px_rgba(99,102,241,0.15)] transition-all active:scale-95 active:bg-primary/10"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                    {s.name[0]}
                  </span>
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {result?.status === "duplicate_confirm" && (
          <div className="animate-fade-in-up flex flex-col items-center gap-6 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-4xl">
              🤔
            </div>
            <h2 className="text-xl font-bold text-slate-800">
              {result.student.name}
              <span className="text-slate-400">님, </span>
              오늘 이미
              <br />
              <span className="text-amber-500">{result.count}번</span> 출석했어요
              <br />
              <span className="text-slate-400">또 출석하시겠어요?</span>
            </h2>
            <div className="flex gap-3">
              <button
                onClick={reset}
                disabled={loading}
                className="rounded-2xl border border-slate-100 bg-white px-6 py-3.5 text-base font-semibold text-slate-500 shadow-sm transition-all active:scale-95 active:bg-slate-50"
              >
                아니요
              </button>
              <button
                onClick={() => confirmStudent(result.student.id, true)}
                disabled={loading}
                className="rounded-2xl border border-emerald-100 bg-emerald-500 px-6 py-3.5 text-base font-semibold text-white shadow-[0_4px_16px_-4px_rgba(16,185,129,0.4)] transition-all active:scale-95 active:bg-emerald-600"
              >
                네, 출석할게요
              </button>
            </div>
          </div>
        )}

        {result?.status === "single" && (
          <div className="animate-pop-in flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-4xl">
              ✓
            </div>
            <h2 className="text-3xl font-extrabold text-slate-800">
              {result.student.name}
              <span className="text-slate-400">님</span>
            </h2>
            <p className="text-base font-semibold text-emerald-500">출석 완료</p>
            <p className="text-sm text-slate-400">
              {formatTime(result.checkedInAt)}
            </p>
          </div>
        )}

        {result?.status === "not_found" && (
          <div className="animate-pop-in flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-rose-100 text-4xl">
              ✕
            </div>
            <h2 className="text-2xl font-bold text-slate-800">
              등록된 번호를 찾을 수 없어요
            </h2>
            <p className="text-sm text-slate-400">선생님께 문의해주세요</p>
          </div>
        )}

        {result?.status === "invalid" && (
          <div className="animate-pop-in flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-100 text-4xl">
              !
            </div>
            <h2 className="text-2xl font-bold text-slate-800">
              잠시 후 다시 시도해주세요
            </h2>
          </div>
        )}
      </div>
    </div>
  );
}
