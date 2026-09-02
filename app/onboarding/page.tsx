"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import * as XLSX from "xlsx";
import * as cptable from "xlsx/dist/cpexcel.full.mjs";

// 구버전(.xls) 엑셀은 한글을 EUC-KR 등 로컬 코드페이지로 저장하는 경우가 많아
// 전체 코드페이지 테이블을 등록해야 깨지지 않는다.
XLSX.set_cptable(cptable);

type Step = "academy" | "upload" | "map";

function decodeCsv(buf: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("euc-kr").decode(buf);
  }
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("academy");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [academyId, setAcademyId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [contactPhone, setContactPhone] = useState("");

  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [nameCol, setNameCol] = useState(0);
  const [phoneCol, setPhoneCol] = useState(1);

  async function submitAcademy() {
    if (!name.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/onboarding/academy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, contactPhone }),
      });
      const data = await res.json();
      if (data.status !== "ok") throw new Error();
      setAcademyId(data.academyId);
      setStep("upload");
    } catch {
      setError("잠시 후 다시 시도해주세요");
    } finally {
      setLoading(false);
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const buf = await file.arrayBuffer();
      const isCsv = file.name.toLowerCase().endsWith(".csv");

      // CSV는 텍스트 인코딩이 파일마다 다를 수 있어(한국 엑셀 기본값은 UTF-8이
      // 아닌 EUC-KR인 경우가 많음) 직접 디코딩해서 깨짐을 방지한다.
      const workbook = isCsv
        ? XLSX.read(decodeCsv(buf), { type: "string" })
        : XLSX.read(buf, { type: "array" });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const data = XLSX.utils.sheet_to_json<string[]>(sheet, {
        header: 1,
        raw: false,
      });
      if (data.length < 2) {
        setError("파일에서 데이터를 찾을 수 없어요");
        return;
      }
      setHeaders(data[0].map((h, i) => h?.toString().trim() || `컬럼 ${i + 1}`));
      setRows(data.slice(1).filter((r) => r.some((c) => c?.toString().trim())));
      setStep("map");
    } catch {
      setError("파일을 읽을 수 없어요. 엑셀(.xlsx) 또는 CSV 파일인지 확인해주세요");
    }
  }

  async function confirmUpload() {
    if (!academyId) return;
    setLoading(true);
    setError(null);
    try {
      const students = rows.map((r) => ({
        name: r[nameCol]?.toString().trim() ?? "",
        phone: r[phoneCol]?.toString().trim() ?? "",
      }));
      const res = await fetch("/api/onboarding/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academyId, students }),
      });
      const data = await res.json();
      if (data.status !== "ok") throw new Error();
      router.push("/admin");
    } catch {
      setError("업로드에 실패했어요. 다시 시도해주세요");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-[#0b0f1a] p-6 text-white">
      <div className="w-full max-w-md">
        {step === "academy" && (
          <div className="flex flex-col gap-4">
            <h1 className="text-xl font-bold">학원 정보</h1>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="학원 이름"
              className="h-12 rounded-xl border border-white/10 bg-white/[0.06] px-4 text-white placeholder:text-white/30"
            />
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="원장님 연락처 (선택)"
              className="h-12 rounded-xl border border-white/10 bg-white/[0.06] px-4 text-white placeholder:text-white/30"
            />
            <button
              onClick={submitAcademy}
              disabled={loading || !name.trim()}
              className="h-12 rounded-xl bg-white font-semibold text-black disabled:opacity-40"
            >
              다음
            </button>
          </div>
        )}

        {step === "upload" && (
          <div className="flex flex-col gap-4">
            <h1 className="text-xl font-bold">원생 명단 업로드</h1>
            <p className="text-sm text-white/50">
              쓰시던 엑셀이나 구글시트를 CSV로 저장해서 그대로 올려주세요. 첫
              줄은 컬럼 이름(이름, 전화번호 등)이어야 해요.
            </p>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFile}
              className="rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3 text-sm"
            />
          </div>
        )}

        {step === "map" && (
          <div className="flex flex-col gap-4">
            <h1 className="text-xl font-bold">컬럼 확인</h1>
            <p className="text-sm text-white/50">
              어떤 컬럼이 이름이고 전화번호인지 확인해주세요.
            </p>

            <label className="flex flex-col gap-1 text-sm text-white/60">
              이름 컬럼
              <select
                value={nameCol}
                onChange={(e) => setNameCol(Number(e.target.value))}
                className="h-11 rounded-xl border border-white/10 bg-white/[0.06] px-3 text-white"
              >
                {headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm text-white/60">
              전화번호 컬럼
              <select
                value={phoneCol}
                onChange={(e) => setPhoneCol(Number(e.target.value))}
                className="h-11 rounded-xl border border-white/10 bg-white/[0.06] px-3 text-white"
              >
                {headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </label>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
              <p className="mb-2 text-white/40">미리보기</p>
              {rows.slice(0, 3).map((r, i) => (
                <div key={i} className="flex justify-between py-1">
                  <span>{r[nameCol]}</span>
                  <span className="text-white/50">{r[phoneCol]}</span>
                </div>
              ))}
              <p className="mt-2 text-xs text-white/30">
                총 {rows.length}명
              </p>
            </div>

            <button
              onClick={confirmUpload}
              disabled={loading}
              className="h-12 rounded-xl bg-white font-semibold text-black disabled:opacity-40"
            >
              확정하고 시작하기
            </button>
          </div>
        )}

        {error && <p className="mt-4 text-sm text-rose-400">{error}</p>}
      </div>
    </div>
  );
}
