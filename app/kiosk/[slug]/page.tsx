"use client";

import { useParams } from "next/navigation";
import { useState } from "react";

type Student = { id: string; name: string };
type Result =
  | { status: "single"; student: Student; checkedInAt: string }
  | { status: "multiple"; students: Student[] }
  | { status: "not_found" }
  | { status: "invalid" };

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function KioskPage() {
  const { slug } = useParams<{ slug: string }>();
  const [digits, setDigits] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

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

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6">
      {!result && (
        <>
          <h1 className="mb-2 text-3xl font-bold text-slate-800">
            전화번호 뒷 4자리를 입력하세요
          </h1>
          <p className="mb-8 text-lg text-slate-500">
            본인 또는 부모님 전화번호
          </p>

          <div className="mb-8 flex gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex h-16 w-16 items-center justify-center rounded-xl border-2 border-slate-300 bg-white text-3xl font-bold text-slate-800"
              >
                {digits[i] ? "●" : ""}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-4">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button
                key={d}
                onClick={() => pressDigit(d)}
                disabled={loading}
                className="h-20 w-20 rounded-2xl bg-white text-3xl font-semibold text-slate-800 shadow active:bg-slate-100"
              >
                {d}
              </button>
            ))}
            <button
              onClick={backspace}
              disabled={loading}
              className="h-20 w-20 rounded-2xl bg-slate-200 text-xl font-semibold text-slate-600 shadow active:bg-slate-300"
            >
              지우기
            </button>
            <button
              onClick={() => pressDigit("0")}
              disabled={loading}
              className="h-20 w-20 rounded-2xl bg-white text-3xl font-semibold text-slate-800 shadow active:bg-slate-100"
            >
              0
            </button>
          </div>
        </>
      )}

      {result?.status === "multiple" && (
        <div className="flex flex-col items-center gap-4">
          <h2 className="text-2xl font-bold text-slate-800">
            같은 번호를 쓰는 학생이 여러 명이에요. 본인을 선택하세요.
          </h2>
          <div className="flex flex-wrap justify-center gap-4">
            {result.students.map((s) => (
              <button
                key={s.id}
                onClick={() => confirmStudent(s.id)}
                disabled={loading}
                className="rounded-2xl bg-white px-8 py-6 text-2xl font-semibold text-slate-800 shadow active:bg-slate-100"
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {result?.status === "single" && (
        <div className="flex flex-col items-center gap-3">
          <div className="text-6xl">✅</div>
          <h2 className="text-4xl font-bold text-slate-800">
            {result.student.name}님, 출석 완료!
          </h2>
          <p className="text-2xl text-slate-500">
            {formatTime(result.checkedInAt)}
          </p>
        </div>
      )}

      {result?.status === "not_found" && (
        <div className="flex flex-col items-center gap-3">
          <div className="text-6xl">❌</div>
          <h2 className="text-3xl font-bold text-slate-800">
            등록된 번호를 찾을 수 없어요
          </h2>
          <p className="text-xl text-slate-500">선생님께 문의해주세요</p>
        </div>
      )}

      {result?.status === "invalid" && (
        <div className="flex flex-col items-center gap-3">
          <div className="text-6xl">⚠️</div>
          <h2 className="text-3xl font-bold text-slate-800">
            잠시 후 다시 시도해주세요
          </h2>
        </div>
      )}
    </div>
  );
}
