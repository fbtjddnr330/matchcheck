"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { parseRosterFile } from "@/lib/parse-roster";
import { formatPhone } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Award,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Pencil,
  Table as TableIcon,
  UploadCloud,
  Users,
  Zap,
} from "lucide-react";

const STEPS = ["academy", "match"] as const;
type Step = (typeof STEPS)[number];
const STEP_LABEL: Record<Step, string> = {
  academy: "학원 정보",
  match: "명단 업로드",
};

function StepBadge({ n }: { n: number }) {
  return (
    <span className="rounded-md bg-[#2563eb] px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white uppercase">
      STEP {n}
    </span>
  );
}

function UseToggle({
  active,
  onChange,
}: {
  active: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <button
        type="button"
        onClick={() => onChange(true)}
        className={`flex h-12 items-center justify-center gap-1.5 rounded-xl text-[14px] font-black transition-all ${
          active
            ? "border-2 border-[#0052ff] bg-[#0052ff] text-white shadow-lg shadow-[#0052ff]/25"
            : "border border-[#293244] bg-[#141923] font-bold text-[#8b9bb4] hover:text-white"
        }`}
      >
        {active && <Check className="size-[18px]" />}
        사용
      </button>
      <button
        type="button"
        onClick={() => onChange(false)}
        className={`flex h-12 items-center justify-center gap-1.5 rounded-xl text-[14px] font-black transition-all ${
          !active
            ? "border-2 border-[#0052ff] bg-[#0052ff] text-white shadow-lg shadow-[#0052ff]/25"
            : "border border-[#293244] bg-[#141923] font-bold text-[#8b9bb4] hover:text-white"
        }`}
      >
        {!active && <Check className="size-[18px]" />}
        미사용
      </button>
    </div>
  );
}

export default function OnboardingClient() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("academy");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const [showUploadGuide, setShowUploadGuide] = useState(false);
  const [academyId, setAcademyId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [agreedContact, setAgreedContact] = useState(false);

  const [useClass, setUseClass] = useState(true);
  const [useLevel, setUseLevel] = useState(true);
  const [editingMatch, setEditingMatch] = useState(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [nameCol, setNameCol] = useState(0);
  const [phoneCol, setPhoneCol] = useState(1);
  const [classCol, setClassCol] = useState(2);
  const [levelCol, setLevelCol] = useState(3);

  const stepIndex = STEPS.indexOf(step);
  const hasFile = headers.length > 0;

  const contactPhoneDigits = contactPhone.replace(/\D/g, "");

  async function submitAcademy() {
    if (!name.trim() || contactPhoneDigits.length < 10 || !agreedContact) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/onboarding/academy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, contactPhone }),
      });
      if (res.status === 401) {
        setError("로그인이 필요해요. 다시 로그인해주세요.");
        return;
      }
      const data = await res.json();
      if (data.status !== "ok") throw new Error();
      setAcademyId(data.academyId);
      setStep("match");
    } catch {
      setError("잠시 후 다시 시도해주세요");
    } finally {
      setLoading(false);
    }
  }

  function resetUpload() {
    setFileName(null);
    setHeaders([]);
    setRows([]);
    setNameCol(0);
    setPhoneCol(1);
    setClassCol(2);
    setLevelCol(3);
    setEditingMatch(false);
    setError(null);
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const { headers, rows } = await parseRosterFile(file);
      setFileName(file.name);
      setHeaders(headers);
      setRows(rows);
      setNameCol(0);
      setPhoneCol(Math.min(1, headers.length - 1));
      setClassCol(Math.min(2, headers.length - 1));
      setLevelCol(Math.min(3, headers.length - 1));
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "파일을 읽을 수 없어요. 엑셀(.xlsx) 또는 CSV 파일인지 확인해주세요"
      );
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
        className: useClass ? (r[classCol]?.toString().trim() ?? "") : "",
        level: useLevel ? (r[levelCol]?.toString().trim() ?? "") : "",
      }));
      const res = await fetch("/api/onboarding/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ academyId, students }),
      });
      const data = await res.json();
      if (data.status !== "ok") throw new Error();
      setSubmitted(true);
      setTimeout(() => router.push("/admin"), 700);
    } catch {
      setError("업로드에 실패했어요. 다시 시도해주세요");
    } finally {
      setLoading(false);
    }
  }

  const matchSummary = [
    `이름(${headers[nameCol] ? String.fromCharCode(65 + nameCol) : "A"})`,
    `뒷번호(${headers[phoneCol] ? String.fromCharCode(65 + phoneCol) : "B"})`,
    useClass ? `반(${String.fromCharCode(65 + classCol)})` : null,
    useLevel ? `급수(${String.fromCharCode(65 + levelCol)})` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex min-h-dvh flex-1 flex-col items-center bg-[#0b0f17] p-0">
      <header className="sticky top-0 z-10 w-full border-b border-[#293244]/60 bg-[#0b0f17]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-md items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <Image
              src="/logo.jpg"
              alt="매치체크"
              width={36}
              height={36}
              className="size-9 shrink-0 rounded-xl object-cover shadow-md ring-2 ring-[#0052ff]/30"
            />
            <span className="text-[18px] font-black tracking-tight text-white">매치체크</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-[#293244]/80 bg-[#141923] px-2.5 py-1 text-[11px] font-extrabold tracking-wider text-[#38bdf8] shadow-inner">
            <span className="size-1.5 animate-pulse rounded-full bg-[#38bdf8]" />
            <span>실시간</span>
          </div>
        </div>
      </header>

      <div className="w-full max-w-md flex-1 px-5 py-6">
        <div className="mb-5">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#8b9bb4]">
            <span>{STEP_LABEL[step]}</span>
            <span>
              {stepIndex + 1} / {STEPS.length}
            </span>
          </div>
          <Progress value={((stepIndex + 1) / STEPS.length) * 100} className="[&_[data-slot=progress-track]]:bg-[#141923]" />
        </div>

        {step === "academy" && (
          <div className="space-y-3 rounded-2xl border border-[#293244] bg-[#1b2230] p-4 shadow-md">
            <div>
              <h2 className="text-[16px] font-extrabold tracking-tight text-white">
                학원 정보를 알려주세요
              </h2>
              <p className="mt-1 text-[13px] text-[#8b9bb4]">
                키오스크에 표시될 학원 이름이에요. 지점이 있다면 함께
                적어주세요.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-[#c3c9d9]">학원 이름</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예: OO학원 OO지점"
                className="border-[#293244] bg-[#141923] text-white placeholder:text-[#5c6478]"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-[#c3c9d9]">원장님 연락처</Label>
              <Input
                value={contactPhone}
                onChange={(e) => setContactPhone(formatPhone(e.target.value))}
                placeholder="010-0000-0000"
                inputMode="numeric"
                className="border-[#293244] bg-[#141923] text-white placeholder:text-[#5c6478]"
              />
              <label className="flex items-start gap-2 pt-1 text-xs text-[#8b9bb4]">
                <Checkbox
                  checked={agreedContact}
                  onCheckedChange={(v) => setAgreedContact(v === true)}
                  className="mt-0.5 border-[#293244]"
                />
                <span>
                  (필수) 학원 운영에 도움될 소식이 있을 때 카카오톡으로
                  보내드려요. 알림을 끄셔도 돼요.
                </span>
              </label>
            </div>
            <Button
              onClick={submitAcademy}
              disabled={
                loading ||
                !name.trim() ||
                contactPhoneDigits.length < 10 ||
                !agreedContact
              }
              className="mt-2 h-12 w-full rounded-2xl bg-[#0052ff] text-[15px] font-black shadow-lg shadow-[#0052ff]/25 hover:bg-blue-600"
            >
              다음
            </Button>
          </div>
        )}

        {step === "match" && (
          <div className="flex flex-col gap-4">
            {/* Essential Auto-included Bar */}
            <div className="flex items-center justify-between rounded-xl border border-[#293244] bg-[#1b2230]/70 px-4 py-3 shadow-sm">
              <div className="flex items-center gap-2.5">
                <Zap className="size-5 text-[#2563eb]" />
                <span className="text-[13px] font-bold tracking-tight text-white">
                  필수 항목 기본 탑재
                </span>
              </div>
              <span className="rounded-md border border-[#0052ff]/30 bg-[#0052ff]/15 px-2.5 py-1 text-[11px] font-bold text-[#38bdf8]">
                이름 · 학부모 번호
              </span>
            </div>

            {/* Step 1: 수강반 구분 */}
            <div className="space-y-3 rounded-2xl border border-[#293244] bg-[#1b2230] p-4 shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <StepBadge n={1} />
                  <span className="text-[16px] font-extrabold tracking-tight text-white">
                    수강반 구분
                  </span>
                </div>
                <Users className="size-5 text-[#8b9bb4]" />
              </div>
              <UseToggle active={useClass} onChange={setUseClass} />
            </div>

            {/* Step 2: 급수·레벨 */}
            <div className="space-y-3 rounded-2xl border border-[#293244] bg-[#1b2230] p-4 shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <StepBadge n={2} />
                  <span className="text-[16px] font-extrabold tracking-tight text-white">
                    급수 · 레벨 (띠)
                  </span>
                </div>
                <Award className="size-5 text-[#8b9bb4]" />
              </div>
              <UseToggle active={useLevel} onChange={setUseLevel} />
            </div>

            {/* Step 3: Excel Upload & Auto Matching */}
            <div className="space-y-3 rounded-2xl border border-[#293244] bg-[#1b2230] p-4 shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <StepBadge n={3} />
                  <span className="text-[16px] font-extrabold tracking-tight text-white">
                    명단 파일 매칭
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md border border-[#293244] bg-[#141923] px-2 py-0.5 text-[11px] font-black text-[#38bdf8]">
                  <span className="size-1.5 animate-ping rounded-full bg-[#38bdf8]" />
                  자동 매칭
                </span>
              </div>

              {!hasFile ? (
                <>
                  <label
                    htmlFor="roster-file"
                    className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-[#0052ff]/60 bg-[#141923] px-4 py-8 text-center transition-colors hover:bg-[#1b2230]"
                  >
                    <UploadCloud className="size-6 text-[#38bdf8]" />
                    <span className="text-sm font-medium text-white">
                      파일 선택하기
                    </span>
                    <span className="text-xs text-[#8b9bb4]">
                      .xlsx · .xls · .csv
                    </span>
                    <input
                      id="roster-file"
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFile}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowUploadGuide((v) => !v)}
                    className="flex w-full items-center justify-center gap-1 text-xs font-medium text-[#8b9bb4] transition-colors hover:text-white"
                  >
                    파일 준비가 처음이신가요? 안내 보기
                    <ChevronDown
                      className={`size-3.5 transition-transform ${
                        showUploadGuide ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {showUploadGuide && (
                    <div className="flex flex-col gap-4 rounded-xl border border-[#293244] bg-[#141923] p-4">
                      <div className="flex gap-3">
                        <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0052ff]/15 text-xs font-bold text-[#38bdf8]">
                          1
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">
                            엑셀(.xlsx) 파일이 있다면
                          </p>
                          <p className="text-xs text-[#8b9bb4]">
                            변환 없이 그대로 올리면 돼요.
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0052ff]/15 text-xs font-bold text-[#38bdf8]">
                          2
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-semibold text-white">
                            구글 스프레드시트를 쓰고 있다면
                          </p>
                          <p className="text-xs text-[#8b9bb4]">
                            시트 화면의 파일 메뉴에서 다운로드를 누르고, 엑셀
                            또는 CSV로 저장한 뒤 올려주세요.
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0052ff]/15 text-xs font-bold text-[#38bdf8]">
                          3
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-white">
                            컬럼 순서는 상관없어요
                          </p>
                          <p className="text-xs text-[#8b9bb4]">
                            아래에서 어떤 컬럼이 이름·전화번호인지 직접
                            확인하고 지정할 수 있어요.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* File Pill Card */}
                  <div className="flex items-center justify-between rounded-xl border border-dashed border-[#0052ff]/60 bg-[#141923] p-3 transition-colors">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#0052ff]/20 text-[#38bdf8]">
                        <TableIcon className="size-5" />
                      </div>
                      <span className="truncate text-[13px] font-bold text-white">
                        {fileName}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#0052ff] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm">
                      {rows.length}명 감지
                    </span>
                  </div>

                  {/* Ultra-clean column matching summary (tap to fix) */}
                  {!editingMatch ? (
                    <button
                      type="button"
                      onClick={() => setEditingMatch(true)}
                      className="flex w-full items-center justify-between rounded-xl border border-[#293244]/80 bg-[#141923]/90 px-3.5 py-2.5 text-left transition-colors hover:border-[#0052ff]/40"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="size-4 text-[#38bdf8]" />
                        <span className="text-[12px] font-bold text-white">컬럼 매칭 완료</span>
                      </div>
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-tight text-[#8b9bb4]">
                        {matchSummary}
                        <Pencil className="size-3" />
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-[#293244]/80 bg-[#141923]/90 p-3">
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                          <Label className="text-[11px] text-[#8b9bb4]">이름 컬럼</Label>
                          <select
                            value={nameCol}
                            onChange={(e) => setNameCol(Number(e.target.value))}
                            className="rounded-lg border border-[#293244] bg-[#0b0f17] px-2 py-1.5 text-xs font-bold text-white outline-none"
                          >
                            {headers.map((h, i) => (
                              <option key={i} value={i}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label className="text-[11px] text-[#8b9bb4]">뒷번호 컬럼</Label>
                          <select
                            value={phoneCol}
                            onChange={(e) => setPhoneCol(Number(e.target.value))}
                            className="rounded-lg border border-[#293244] bg-[#0b0f17] px-2 py-1.5 text-xs font-bold text-white outline-none"
                          >
                            {headers.map((h, i) => (
                              <option key={i} value={i}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </div>
                        {useClass && (
                          <div className="flex flex-col gap-1">
                            <Label className="text-[11px] text-[#8b9bb4]">반 컬럼</Label>
                            <select
                              value={classCol}
                              onChange={(e) => setClassCol(Number(e.target.value))}
                              className="rounded-lg border border-[#293244] bg-[#0b0f17] px-2 py-1.5 text-xs font-bold text-white outline-none"
                            >
                              {headers.map((h, i) => (
                                <option key={i} value={i}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        {useLevel && (
                          <div className="flex flex-col gap-1">
                            <Label className="text-[11px] text-[#8b9bb4]">급수 컬럼</Label>
                            <select
                              value={levelCol}
                              onChange={(e) => setLevelCol(Number(e.target.value))}
                              className="rounded-lg border border-[#293244] bg-[#0b0f17] px-2 py-1.5 text-xs font-bold text-white outline-none"
                            >
                              {headers.map((h, i) => (
                                <option key={i} value={i}>
                                  {h}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingMatch(false)}
                        className="w-full rounded-lg bg-[#0052ff]/15 py-1.5 text-[11px] font-bold text-[#38bdf8]"
                      >
                        완료
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={resetUpload}
                    className="text-center text-xs font-semibold text-[#8b9bb4] underline underline-offset-4 transition-colors hover:text-white"
                  >
                    다른 파일로 다시 올리기
                  </button>
                </>
              )}
            </div>

            {/* Action Area */}
            <div className="space-y-3 pt-1">
              <Button
                onClick={hasFile ? confirmUpload : undefined}
                disabled={!hasFile || loading || submitted}
                className={`h-14 w-full gap-2 rounded-2xl text-[18px] font-black tracking-wide shadow-xl transition-all ${
                  submitted
                    ? "bg-emerald-600 shadow-emerald-600/25 hover:bg-emerald-600"
                    : "bg-[#0052ff] shadow-[#0052ff]/30 hover:bg-blue-600"
                }`}
              >
                {submitted ? (
                  <>
                    <CheckCircle2 className="size-[22px]" />
                    완료! 출결 시작
                  </>
                ) : loading ? (
                  <>
                    <Loader2 className="size-[22px] animate-spin" />
                    키오스크 준비 중...
                  </>
                ) : (
                  <>
                    <span>시작하기</span>
                    <ArrowRight className="size-[22px]" />
                  </>
                )}
              </Button>
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => router.push("/admin")}
                  className="text-[12px] font-semibold text-[#8b9bb4] underline underline-offset-4 transition-colors hover:text-white"
                >
                  파일 없이 직접 입력으로 시작
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <Alert variant="destructive" className="mt-4">
            <AlertDescription>
              {error}
              {error.includes("로그인") && (
                <>
                  {" "}
                  <Link href="/" className="underline">
                    로그인하러 가기
                  </Link>
                </>
              )}
            </AlertDescription>
          </Alert>
        )}
      </div>
    </div>
  );
}
