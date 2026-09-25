"use client";

import { useParams } from "next/navigation";
import Image from "next/image";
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
      className="fixed inset-0 z-20 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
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
                      <span
                        className="text-[#7bd0ff]"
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
  const keyClass =
    "key-btn h-20 sm:h-24 md:h-28 rounded-2xl bg-[#262a34] shadow-md flex items-center justify-center font-bold text-[#dfe2ef] text-3xl sm:text-4xl md:text-5xl transition-all duration-100 active:scale-95 active:bg-[#0052ff] active:text-white disabled:opacity-40";

  return (
    <div className="grid w-full grid-cols-3 gap-3 sm:gap-4 md:gap-5">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
        <button key={d} onClick={() => onDigit(d)} disabled={disabled} className={keyClass}>
          <span className="leading-none tabular-nums">{d}</span>
        </button>
      ))}
      <button
        onClick={onBackspace}
        disabled={disabled}
        className="h-20 rounded-2xl bg-[#1c1f29] text-[#c3c5d9] shadow-md flex flex-col items-center justify-center gap-1 transition-all duration-100 active:scale-95 active:bg-[#31353f] active:text-white disabled:opacity-40 sm:h-24 md:h-28"
      >
        <span className="text-2xl leading-none sm:text-3xl">⌫</span>
        <span className="text-xs font-bold leading-none sm:text-sm">지우기</span>
      </button>
      <button onClick={() => onDigit("0")} disabled={disabled} className={keyClass}>
        <span className="leading-none tabular-nums">0</span>
      </button>
      <div />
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
          <span className="text-lg font-bold text-[#8d90a2]">
            님 맞나요?
          </span>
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

      <div className="relative z-10 flex w-full max-w-2xl items-center justify-between pb-6">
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
            {academyName && (
              <span className="text-[11px] font-medium text-[#8d90a2]">{academyName}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowLog(true)}
            className="rounded-full bg-[#262a34] px-3 py-2 text-xs font-semibold text-[#c3c5d9] shadow-sm active:bg-[#31353f]"
          >
            오늘 출석
          </button>
          <button
            onClick={() => window.location.reload()}
            aria-label="새로고침"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#262a34] text-sm text-[#8d90a2] shadow-sm active:bg-[#31353f]"
          >
            ↻
          </button>
          {clock && (
            <span className="flex items-center gap-1.5 rounded-full bg-[#262a34] px-3 py-1.5 text-xs font-bold tabular-nums text-[#dfe2ef] shadow-sm">
              <span className="size-1.5 animate-pulse rounded-full bg-rose-400" />
              {clock}
            </span>
          )}
        </div>
      </div>

      {showLog && (
        <TodayLog slug={slug} onClose={() => setShowLog(false)} />
      )}

      <div
        className={`relative z-10 flex w-full flex-1 flex-col items-center justify-center ${
          !result && checkinMode === "chosung" ? "max-w-2xl" : "max-w-lg"
        }`}
      >
        {!result && checkinMode === "phone_last4" && (
          <div className="animate-fade-in-up flex w-full flex-col items-center">
            <h1 className="mb-1 text-center text-2xl font-extrabold text-[#dfe2ef] sm:text-3xl">
              전화번호 뒷 4자리를 눌러주세요
            </h1>
            <p className="mb-8 text-sm font-medium text-[#8d90a2]">
              부모님 전화번호 뒷 4자리를 입력해주세요.
            </p>

            <div className="mb-8 grid w-full max-w-md grid-cols-4 gap-3 sm:gap-5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={`flex h-20 items-center justify-center rounded-2xl text-4xl font-black transition-all duration-150 sm:h-24 ${
                    digits[i]
                      ? "bg-[#31353f] text-[#b7c4ff] shadow-[0_0_24px_rgba(0,82,255,0.25)]"
                      : "bg-[#1c1f29] text-transparent"
                  }`}
                >
                  {digits[i] ?? ""}
                </div>
              ))}
            </div>

            <Keypad onDigit={pressDigit} onBackspace={backspace} disabled={loading} />
          </div>
        )}

        {!result && checkinMode === "chosung" && (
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

        {result?.status === "multiple" && (
          <div className="animate-fade-in-up flex flex-col items-center gap-6">
            <h2 className="text-center text-xl font-bold text-[#dfe2ef]">
              같은 번호를 쓰는 학생이 있어요
              <br />
              <span className="text-[#8d90a2]">본인을 선택하세요</span>
            </h2>
            <div className="flex flex-wrap justify-center gap-3">
              {result.students.map((s) => (
                <button
                  key={s.id}
                  onClick={() => confirmStudent(s.id, false)}
                  disabled={loading}
                  className="flex items-center gap-3 rounded-2xl bg-[#262a34] px-6 py-4 text-lg font-semibold text-[#dfe2ef] shadow-md transition-all active:scale-95 active:bg-[#0052ff]/20"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0052ff]/20 text-sm font-bold text-[#b7c4ff]">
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
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-500/15 text-4xl">
              🤔
            </div>
            <h2 className="text-xl font-bold text-[#dfe2ef]">
              {result.student.name}
              <span className="text-[#8d90a2]">님, </span>
              오늘 이미
              <br />
              <span className="text-amber-400">{result.count}번</span> 출석했어요
              <br />
              <span className="text-[#8d90a2]">또 출석하시겠어요?</span>
            </h2>
            <div className="flex gap-3">
              <button
                onClick={reset}
                disabled={loading}
                className="rounded-2xl bg-[#262a34] px-6 py-3.5 text-base font-semibold text-[#c3c5d9] shadow-sm transition-all active:scale-95 active:bg-[#31353f]"
              >
                아니요
              </button>
              <button
                onClick={() => confirmStudent(result.student.id, true)}
                disabled={loading}
                className="rounded-2xl bg-emerald-500 px-6 py-3.5 text-base font-semibold text-white shadow-[0_4px_16px_-4px_rgba(16,185,129,0.4)] transition-all active:scale-95 active:bg-emerald-600"
              >
                네, 출석할게요
              </button>
            </div>
          </div>
        )}

        {result?.status === "single" && (
          <div className="animate-pop-in flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15 text-4xl">
              ✓
            </div>
            <h2 className="text-3xl font-extrabold text-[#dfe2ef]">
              {result.student.name}
              <span className="text-[#8d90a2]">님</span>
            </h2>
            <p className="text-base font-semibold text-emerald-400">출석 완료</p>
            <p className="text-sm text-[#8d90a2]">
              {formatTime(result.checkedInAt)}
            </p>
          </div>
        )}

        {result?.status === "not_found" && (
          <div className="animate-pop-in flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-rose-500/15 text-4xl">
              ✕
            </div>
            <h2 className="text-2xl font-bold text-[#dfe2ef]">
              등록된 번호를 찾을 수 없어요
            </h2>
            <p className="text-sm text-[#8d90a2]">선생님께 문의해주세요</p>
          </div>
        )}

        {result?.status === "invalid" && (
          <div className="animate-pop-in flex flex-col items-center gap-3 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-500/15 text-4xl">
              !
            </div>
            <h2 className="text-2xl font-bold text-[#dfe2ef]">
              잠시 후 다시 시도해주세요
            </h2>
          </div>
        )}
      </div>

      <div
        className="relative z-10 flex w-full max-w-2xl items-center justify-between pt-4 text-[11px] text-[#8d90a2]"
        style={{ paddingBottom: "max(0.25rem, env(safe-area-inset-bottom))" }}
      >
        <span className="font-semibold">매치체크(MatchCheck) 키오스크 모드</span>
        <span className="hidden sm:inline">인식이 잘 안 되나요? 안내 데스크 선생님께 말씀해 주세요.</span>
      </div>
    </div>
  );
}
