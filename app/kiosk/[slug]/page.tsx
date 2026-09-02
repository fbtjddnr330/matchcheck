"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

type Student = { id: string; name: string };
type Result =
  | { status: "single"; student: Student; checkedInAt: string }
  | { status: "multiple"; students: Student[] }
  | { status: "not_found" }
  | { status: "invalid" };
type TodayCheckin = { checkedInAt: string; name: string };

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
      className="fixed inset-0 z-20 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-fade-in-up flex max-h-[80vh] w-full max-w-sm flex-col rounded-t-3xl border border-white/10 bg-[#12172a] p-5 shadow-2xl sm:rounded-3xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">오늘 출석 현황</h2>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/40 active:bg-white/10"
          >
            ✕
          </button>
        </div>

        {checkins === null && (
          <p className="py-8 text-center text-sm text-white/30">
            불러오는 중...
          </p>
        )}
        {checkins?.length === 0 && (
          <p className="py-8 text-center text-sm text-white/30">
            아직 오늘 체크인한 친구가 없어요
          </p>
        )}
        {checkins && checkins.length > 0 && (
          <div className="flex flex-col gap-1 overflow-y-auto">
            {checkins.map((c, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 odd:bg-white/[0.04]"
              >
                <span className="text-sm font-medium text-white">
                  {c.name}
                </span>
                <span className="text-sm tabular-nums text-white/40">
                  {formatTime(c.checkedInAt)}
                </span>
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
    <div className="grid grid-cols-3 gap-4">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
        <button
          key={d}
          onClick={() => onDigit(d)}
          disabled={disabled}
          className="h-20 w-20 rounded-full border border-white/10 bg-white/[0.06] text-3xl font-medium tabular-nums text-white shadow-lg backdrop-blur-sm transition-all duration-100 active:scale-90 active:bg-white/20 disabled:opacity-40"
        >
          {d}
        </button>
      ))}
      <button
        onClick={onBackspace}
        disabled={disabled}
        className="flex h-20 w-20 items-center justify-center rounded-full text-sm font-medium text-white/40 transition-all duration-100 active:scale-90 active:text-white/70 disabled:opacity-40"
      >
        지우기
      </button>
      <button
        onClick={() => onDigit("0")}
        disabled={disabled}
        className="h-20 w-20 rounded-full border border-white/10 bg-white/[0.06] text-3xl font-medium tabular-nums text-white shadow-lg backdrop-blur-sm transition-all duration-100 active:scale-90 active:bg-white/20 disabled:opacity-40"
      >
        0
      </button>
    </div>
  );
}

export default function KioskPage() {
  const { slug } = useParams<{ slug: string }>();
  const [academyName, setAcademyName] = useState<string | null>(null);
  const [digits, setDigits] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [showLog, setShowLog] = useState(false);

  useEffect(() => {
    fetch(`/api/academy/${slug}`)
      .then((r) => r.json())
      .then((d) => setAcademyName(d.name ?? null))
      .catch(() => {});
  }, [slug]);

  function reset() {
    setDigits("");
    setResult(null);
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
      if (data.status !== "multiple") {
        setTimeout(reset, 2500);
      }
    } finally {
      setLoading(false);
    }
  }

  async function confirmStudent(studentId: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/checkin/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, studentId }),
      });
      const data: Result = await res.json();
      setResult(data);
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

  const resultTone =
    result?.status === "single"
      ? "from-emerald-500/25 via-transparent"
      : result?.status === "not_found" || result?.status === "invalid"
        ? "from-rose-500/20 via-transparent"
        : "from-indigo-500/20 via-transparent";

  return (
    <div
      className="relative flex min-h-dvh touch-manipulation select-none items-center justify-center overflow-y-auto overflow-x-hidden bg-[#0b0f1a] p-6"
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
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-indigo-600/20 blur-[100px]" />

      <button
        onClick={() => setShowLog(true)}
        className="absolute right-5 top-5 flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/40 backdrop-blur-sm active:bg-white/10"
        style={{
          top: "max(1.25rem, env(safe-area-inset-top))",
          right: "max(1.25rem, env(safe-area-inset-right))",
        }}
      >
        오늘 출석
      </button>

      {showLog && (
        <TodayLog slug={slug} onClose={() => setShowLog(false)} />
      )}

      <div className="relative flex w-full max-w-md flex-col items-center">
        {!result && (
          <div className="animate-fade-in-up flex flex-col items-center">
            {academyName && (
              <p className="mb-2 text-sm font-medium tracking-wide text-indigo-300">
                {academyName}
              </p>
            )}
            <h1 className="mb-1 text-2xl font-bold text-white">
              전화번호 뒷 4자리
            </h1>
            <p className="mb-10 text-sm text-white/40">
              본인 또는 부모님 번호를 입력하세요
            </p>

            <div className="mb-10 flex gap-5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex h-4 w-4 items-center justify-center border-b-2 border-white/20 pb-3"
                >
                  {digits[i] && (
                    <span className="animate-dot-fill block h-3 w-3 rounded-full bg-indigo-400" />
                  )}
                </div>
              ))}
            </div>

            <Keypad onDigit={pressDigit} onBackspace={backspace} disabled={loading} />
          </div>
        )}

        {result?.status === "multiple" && (
          <div className="animate-fade-in-up flex flex-col items-center gap-6">
            <h2 className="text-center text-xl font-semibold text-white">
              같은 번호를 쓰는 학생이 있어요
              <br />
              <span className="text-white/50">본인을 선택하세요</span>
            </h2>
            <div className="flex flex-wrap justify-center gap-3">
              {result.students.map((s) => (
                <button
                  key={s.id}
                  onClick={() => confirmStudent(s.id)}
                  disabled={loading}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-6 py-4 text-lg font-medium text-white shadow-lg backdrop-blur-sm transition-all active:scale-95 active:bg-white/20"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/30 text-sm font-bold text-indigo-200">
                    {s.name[0]}
                  </span>
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {result?.status === "single" && (
          <div className="animate-pop-in flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15 text-4xl">
              ✓
            </div>
            <h2 className="text-3xl font-bold text-white">
              {result.student.name}
              <span className="text-white/50">님</span>
            </h2>
            <p className="text-base text-emerald-300/80">출석 완료</p>
            <p className="text-sm text-white/30">
              {formatTime(result.checkedInAt)}
            </p>
          </div>
        )}

        {result?.status === "not_found" && (
          <div className="animate-pop-in flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-rose-500/15 text-4xl">
              ✕
            </div>
            <h2 className="text-2xl font-bold text-white">
              등록된 번호를 찾을 수 없어요
            </h2>
            <p className="text-sm text-white/40">선생님께 문의해주세요</p>
          </div>
        )}

        {result?.status === "invalid" && (
          <div className="animate-pop-in flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-500/15 text-4xl">
              !
            </div>
            <h2 className="text-2xl font-bold text-white">
              잠시 후 다시 시도해주세요
            </h2>
          </div>
        )}
      </div>
    </div>
  );
}
