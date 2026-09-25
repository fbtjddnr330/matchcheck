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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Check, CheckCircle2, ChevronDown, ChevronRight, Loader2, UploadCloud } from "lucide-react";

const STEPS = ["academy", "upload", "map"] as const;
type Step = (typeof STEPS)[number];
const STEP_LABEL: Record<Step, string> = {
  academy: "학원 정보",
  upload: "명단 업로드",
  map: "컬럼 확인",
};

function StepBadge({ n }: { n: number }) {
  return (
    <span className="rounded-md bg-[#0052ff] px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-white uppercase">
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
        className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition-all ${
          active
            ? "border-2 border-[#0052ff] bg-[#0052ff] text-white shadow-md shadow-[#0052ff]/20"
            : "border border-[#e2e8f0] bg-[#f8fafc] text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a]"
        }`}
      >
        {active && <Check className="size-4" />}
        사용
      </button>
      <button
        type="button"
        onClick={() => onChange(false)}
        className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition-all ${
          !active
            ? "border-2 border-[#0052ff] bg-[#0052ff] text-white shadow-md shadow-[#0052ff]/20"
            : "border border-[#e2e8f0] bg-[#f8fafc] text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a]"
        }`}
      >
        {!active && <Check className="size-4" />}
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

  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [nameCol, setNameCol] = useState(0);
  const [phoneCol, setPhoneCol] = useState(1);
  const [classCol, setClassCol] = useState<number | null>(null);
  const [levelCol, setLevelCol] = useState<number | null>(null);

  const stepIndex = STEPS.indexOf(step);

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
      setStep("upload");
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
    setClassCol(null);
    setLevelCol(null);
    setError(null);
    setStep("upload");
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
      setClassCol(useClass && headers.length > 2 ? 2 : null);
      setLevelCol(useLevel && headers.length > 3 ? 3 : null);
      setStep("map");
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
        className: classCol !== null ? (r[classCol]?.toString().trim() ?? "") : "",
        level: levelCol !== null ? (r[levelCol]?.toString().trim() ?? "") : "",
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

  return (
    <div className="flex flex-1 flex-col items-center bg-[#f8fafc] p-0">
      <header className="sticky top-0 z-10 w-full border-b border-[#e2e8f0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-md items-center justify-between px-5">
          <div className="flex items-center gap-2.5">
            <Image
              src="/logo.jpg"
              alt="매치체크"
              width={32}
              height={32}
              className="size-8 shrink-0 rounded-xl object-cover ring-2 ring-[#0052ff]/20"
            />
            <span className="text-[15px] font-black tracking-tight text-[#0f172a]">
              매치체크
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-3 py-1.5 text-xs font-bold tracking-wide text-[#1d4ed8]">
            <span className="size-2 animate-pulse rounded-full bg-[#0052ff]" />
            출결 키오스크
          </div>
        </div>
      </header>

      <div className="w-full max-w-md flex-1 px-5 py-6">
        <div className="mb-5">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#64748b]">
            <span>{STEP_LABEL[step]}</span>
            <span>
              {stepIndex + 1} / {STEPS.length}
            </span>
          </div>
          <Progress value={((stepIndex + 1) / STEPS.length) * 100} />
        </div>

        <Card className="border-[#e2e8f0]">
          {step === "academy" && (
            <>
              <CardHeader>
                <CardTitle>학원 정보를 알려주세요</CardTitle>
                <CardDescription>
                  키오스크에 표시될 학원 이름이에요. 지점이 있다면 함께
                  적어주세요.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="academy-name">학원 이름</Label>
                  <Input
                    id="academy-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="예: OO학원 OO지점"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="academy-phone">원장님 연락처</Label>
                  <Input
                    id="academy-phone"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(formatPhone(e.target.value))}
                    placeholder="010-0000-0000"
                    inputMode="numeric"
                  />
                  <label
                    htmlFor="agree-contact"
                    className="flex items-start gap-2 pt-1 text-xs text-muted-foreground"
                  >
                    <Checkbox
                      id="agree-contact"
                      checked={agreedContact}
                      onCheckedChange={(v) => setAgreedContact(v === true)}
                      className="mt-0.5"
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
              </CardContent>
            </>
          )}

          {step === "upload" && (
            <>
              <CardHeader>
                <CardTitle>원생 명단을 올려주세요</CardTitle>
                <CardDescription>
                  쓰시던 엑셀이나 CSV를 그대로 올리면 돼요. 첫 줄은 이름,
                  전화번호 같은 컬럼 이름이어야 해요.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex items-center justify-between rounded-xl border border-[#dbeafe] bg-[#f0f7ff] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-bold text-[#0f172a]">필수 항목 기본 탑재</span>
                  </div>
                  <span className="rounded-md border border-[#bfdbfe] bg-[#dbeafe] px-2.5 py-1 text-[11px] font-bold text-[#1e40af]">
                    이름 · 학부모 번호
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm">
                    <div className="mb-3 flex items-center gap-2">
                      <StepBadge n={1} />
                      <span className="text-[15px] font-extrabold text-[#0f172a]">수강반 구분</span>
                    </div>
                    <UseToggle active={useClass} onChange={setUseClass} />
                  </div>
                  <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 shadow-sm">
                    <div className="mb-3 flex items-center gap-2">
                      <StepBadge n={2} />
                      <span className="text-[15px] font-extrabold text-[#0f172a]">급수 · 레벨</span>
                    </div>
                    <UseToggle active={useLevel} onChange={setUseLevel} />
                  </div>
                </div>

                <label
                  htmlFor="roster-file"
                  className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-[#93c5fd] bg-[#f8faff] px-4 py-10 text-center transition-colors hover:bg-[#eff6ff]"
                >
                  <UploadCloud className="size-6 text-[#0052ff]" />
                  <span className="text-sm font-medium text-foreground">
                    파일 선택하기
                  </span>
                  <span className="text-xs text-muted-foreground">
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

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => router.push("/admin")}
                    className="text-xs font-semibold text-[#64748b] underline underline-offset-4 transition-colors hover:text-[#0f172a]"
                  >
                    파일 없이 직접 입력으로 시작
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowUploadGuide((v) => !v)}
                  className="flex w-full items-center justify-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  파일 준비가 처음이신가요? 안내 보기
                  <ChevronDown
                    className={`size-3.5 transition-transform ${
                      showUploadGuide ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {showUploadGuide && (
                  <div className="flex flex-col gap-4 rounded-xl border bg-muted/30 p-4">
                    <div className="flex gap-3">
                      <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0052ff]/10 text-xs font-bold text-[#0052ff]">
                        1
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          엑셀(.xlsx) 파일이 있다면
                        </p>
                        <p className="text-xs text-muted-foreground">
                          변환 없이 그대로 올리면 돼요.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0052ff]/10 text-xs font-bold text-[#0052ff]">
                        2
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-foreground">
                          구글 스프레드시트를 쓰고 있다면
                        </p>
                        <p className="text-xs text-muted-foreground">
                          시트 화면의 파일 메뉴에서 다운로드를 누르고, 엑셀
                          또는 CSV로 저장한 뒤 올려주세요.
                        </p>
                        <div className="mt-2 flex items-start gap-1">
                          <div className="w-fit overflow-hidden rounded-lg border bg-card shadow-sm">
                            <div className="border-b bg-muted/50 px-3 py-1.5 text-[11px] font-medium text-foreground">
                              파일
                            </div>
                            <div className="px-3 py-1.5 text-[11px] text-muted-foreground">
                              공유
                            </div>
                            <div className="flex items-center justify-between gap-4 bg-[#0052ff]/10 px-3 py-1.5 text-[11px] font-medium text-foreground">
                              다운로드
                              <ChevronRight className="size-3" />
                            </div>
                          </div>
                          <div className="mt-6 w-fit overflow-hidden rounded-lg border bg-card shadow-sm">
                            <div className="px-3 py-1.5 text-[11px] text-muted-foreground">
                              Microsoft Excel(.xlsx)
                            </div>
                            <div className="bg-[#0052ff]/10 px-3 py-1.5 text-[11px] font-medium text-foreground">
                              쉼표로 구분된 값(.csv)
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-3">
                      <div className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0052ff]/10 text-xs font-bold text-[#0052ff]">
                        3
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          컬럼 순서는 상관없어요
                        </p>
                        <p className="text-xs text-muted-foreground">
                          업로드 후 다음 화면에서 어떤 컬럼이 이름·전화번호인지
                          직접 확인하고 지정할 수 있어요.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </>
          )}

          {step === "map" && (
            <>
              <CardHeader>
                <div className="mb-1 flex items-center justify-end">
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#bae6fd] bg-[#f0f9ff] px-2.5 py-0.5 text-[11px] font-bold text-[#0284c7]">
                    <span className="size-1.5 animate-ping rounded-full bg-[#0284c7]" />
                    자동 매칭
                  </span>
                </div>
                <CardTitle>명단 파일 매칭</CardTitle>
                <CardDescription>
                  {fileName && (
                    <>
                      <span className="font-medium text-foreground">
                        {fileName}
                      </span>{" "}
                      ·{" "}
                    </>
                  )}
                  어떤 컬럼이 이름이고 전화번호인지 확인해주세요.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <div className="flex items-center justify-between rounded-xl border border-dashed border-[#93c5fd] bg-[#f8faff] p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#dbeafe] bg-[#eff6ff] text-[#0052ff]">
                      <UploadCloud className="size-4" />
                    </div>
                    <span className="truncate text-[13px] font-bold text-[#0f172a]">
                      {fileName}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#0052ff] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm">
                    {rows.length}명 감지
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label>이름 컬럼</Label>
                    <Select
                      value={String(nameCol)}
                      onValueChange={(v) => setNameCol(Number(v))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>{headers[nameCol]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {headers.map((h, i) => (
                          <SelectItem key={i} value={String(i)} label={h}>
                            {h}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label>전화번호 컬럼</Label>
                    <Select
                      value={String(phoneCol)}
                      onValueChange={(v) => setPhoneCol(Number(v))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>{headers[phoneCol]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {headers.map((h, i) => (
                          <SelectItem key={i} value={String(i)} label={h}>
                            {h}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {(useClass || useLevel) && (
                  <div className="grid grid-cols-2 gap-3">
                    {useClass && (
                      <div className="flex flex-col gap-1.5">
                        <Label>반 컬럼</Label>
                        <Select
                          value={classCol === null ? "none" : String(classCol)}
                          onValueChange={(v) => setClassCol(v === "none" ? null : Number(v))}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue>
                              {classCol === null ? "매핑 안 함" : headers[classCol]}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" label="매핑 안 함">
                              매핑 안 함
                            </SelectItem>
                            {headers.map((h, i) => (
                              <SelectItem key={i} value={String(i)} label={h}>
                                {h}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    {useLevel && (
                      <div className="flex flex-col gap-1.5">
                        <Label>급수 컬럼</Label>
                        <Select
                          value={levelCol === null ? "none" : String(levelCol)}
                          onValueChange={(v) => setLevelCol(v === "none" ? null : Number(v))}
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue>
                              {levelCol === null ? "매핑 안 함" : headers[levelCol]}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" label="매핑 안 함">
                              매핑 안 함
                            </SelectItem>
                            {headers.map((h, i) => (
                              <SelectItem key={i} value={String(i)} label={h}>
                                {h}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                )}

                <div className="overflow-hidden rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>이름</TableHead>
                        <TableHead>전화번호</TableHead>
                        {classCol !== null && <TableHead>반</TableHead>}
                        {levelCol !== null && <TableHead>급수</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.slice(0, 3).map((r, i) => (
                        <TableRow key={i}>
                          <TableCell>{r[nameCol]}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {r[phoneCol]}
                          </TableCell>
                          {classCol !== null && (
                            <TableCell className="text-muted-foreground">{r[classCol]}</TableCell>
                          )}
                          {levelCol !== null && (
                            <TableCell className="text-muted-foreground">{r[levelCol]}</TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <p className="text-xs text-muted-foreground">
                  총 {rows.length}명이 업로드됩니다
                </p>

                <div className="flex gap-2 pt-1">
                  <Button
                    onClick={resetUpload}
                    disabled={loading}
                    variant="outline"
                    className="h-12 rounded-2xl"
                  >
                    다시 올리기
                  </Button>
                  <Button
                    onClick={confirmUpload}
                    disabled={loading || submitted}
                    className={`h-12 flex-1 gap-1.5 rounded-2xl text-[15px] font-black shadow-lg transition-all ${
                      submitted
                        ? "bg-emerald-600 shadow-emerald-600/25 hover:bg-emerald-600"
                        : "bg-[#0052ff] shadow-[#0052ff]/25 hover:bg-blue-600"
                    }`}
                  >
                    {submitted ? (
                      <>
                        <CheckCircle2 className="size-5" />
                        완료! 출결 시작
                      </>
                    ) : loading ? (
                      <>
                        <Loader2 className="size-5 animate-spin" />
                        키오스크 준비 중...
                      </>
                    ) : (
                      "확정하고 시작하기"
                    )}
                  </Button>
                </div>
              </CardContent>
            </>
          )}
        </Card>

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
