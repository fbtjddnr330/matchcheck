"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import * as XLSX from "xlsx";
import * as cptable from "xlsx/dist/cpexcel.full.mjs";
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
import { UploadCloud } from "lucide-react";

// 구버전(.xls) 엑셀은 한글을 EUC-KR 등 로컬 코드페이지로 저장하는 경우가 많아
// 전체 코드페이지 테이블을 등록해야 깨지지 않는다.
XLSX.set_cptable(cptable);

const STEPS = ["academy", "upload", "map"] as const;
type Step = (typeof STEPS)[number];
const STEP_LABEL: Record<Step, string> = {
  academy: "학원 정보",
  upload: "명단 업로드",
  map: "컬럼 확인",
};

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

function decodeCsv(buf: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("euc-kr").decode(buf);
  }
}

export default function OnboardingClient() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("academy");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [academyId, setAcademyId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [agreedContact, setAgreedContact] = useState(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [nameCol, setNameCol] = useState(0);
  const [phoneCol, setPhoneCol] = useState(1);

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
    setError(null);
    setStep("upload");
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
      setFileName(file.name);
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
    <div className="flex flex-1 flex-col items-center justify-center bg-muted/30 p-6">
      <div className="w-full max-w-md">
        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span>{STEP_LABEL[step]}</span>
            <span>
              {stepIndex + 1} / {STEPS.length}
            </span>
          </div>
          <Progress value={((stepIndex + 1) / STEPS.length) * 100} />
        </div>

        <Card>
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
                      (필수) 진짜 도움되는 소식만 가끔 카카오톡 채널로
                      보내드려요. 필요 없으시면 그때 채널을 차단하시면 돼요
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
                  className="mt-2 h-11 w-full rounded-full"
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
              <CardContent>
                <label
                  htmlFor="roster-file"
                  className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-input px-4 py-10 text-center transition-colors hover:bg-muted/50"
                >
                  <UploadCloud className="size-6 text-muted-foreground" />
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
              </CardContent>
            </>
          )}

          {step === "map" && (
            <>
              <CardHeader>
                <CardTitle>컬럼을 확인해주세요</CardTitle>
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
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label>이름 컬럼</Label>
                    <Select
                      value={String(nameCol)}
                      onValueChange={(v) => setNameCol(Number(v))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {headers.map((h, i) => (
                          <SelectItem key={i} value={String(i)}>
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
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {headers.map((h, i) => (
                          <SelectItem key={i} value={String(i)}>
                            {h}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>이름</TableHead>
                        <TableHead className="text-right">전화번호</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.slice(0, 3).map((r, i) => (
                        <TableRow key={i}>
                          <TableCell>{r[nameCol]}</TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {r[phoneCol]}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <p className="text-xs text-muted-foreground">
                  총 {rows.length}명이 업로드됩니다
                </p>

                <div className="flex gap-2">
                  <Button
                    onClick={resetUpload}
                    disabled={loading}
                    variant="outline"
                    className="h-11 rounded-full"
                  >
                    다시 올리기
                  </Button>
                  <Button
                    onClick={confirmUpload}
                    disabled={loading}
                    className="h-11 flex-1 rounded-full"
                  >
                    확정하고 시작하기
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
                  <a href="/" className="underline">
                    로그인하러 가기
                  </a>
                </>
              )}
            </AlertDescription>
          </Alert>
        )}
      </div>
    </div>
  );
}
