"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { parseRosterFile } from "@/lib/parse-roster";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";

type Student = {
  id: string;
  name: string;
  phone_last4: string;
  phone_full: string | null;
};
type Checkin = { checkedInAt: string; studentName: string };
type StudentHistory = {
  total: number;
  monthly: { month: string; count: number }[];
  checkedInAt: string[];
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMonth(month: string) {
  const [, m] = month.split("-");
  return `${Number(m)}월`;
}

export default function AdminClient({
  academy,
  students,
  checkedInTodayIds,
  checkins,
}: {
  academy: {
    id: string;
    slug: string;
    name: string;
    checkin_mode: string;
  };
  students: Student[];
  checkedInTodayIds: string[];
  checkins: Checkin[];
}) {
  const router = useRouter();
  const [list, setList] = useState(students);
  const [checkedToday] = useState(() => new Set(checkedInTodayIds));
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState("");
  const [attendanceFilter, setAttendanceFilter] = useState<
    "all" | "present" | "absent"
  >("all");
  const [checkinMode, setCheckinMode] = useState(academy.checkin_mode);
  const [modeSaving, setModeSaving] = useState(false);

  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFileName, setUploadFileName] = useState<string | null>(null);
  const [uploadHeaders, setUploadHeaders] = useState<string[]>([]);
  const [uploadRows, setUploadRows] = useState<string[][]>([]);
  const [uploadNameCol, setUploadNameCol] = useState(0);
  const [uploadPhoneCol, setUploadPhoneCol] = useState(1);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [activeStudent, setActiveStudent] = useState<Student | null>(null);
  const [history, setHistory] = useState<Record<string, StudentHistory>>({});
  const [historyLoading, setHistoryLoading] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState(false);

  const presentCount = list.filter((s) => checkedToday.has(s.id)).length;

  const filteredList = list
    .filter((s) => !query.trim() || s.name.includes(query.trim()))
    .filter((s) => {
      if (attendanceFilter === "present") return checkedToday.has(s.id);
      if (attendanceFilter === "absent") return !checkedToday.has(s.id);
      return true;
    });

  const kioskUrl =
    typeof window !== "undefined"
      ? `${location.origin}/kiosk/${academy.slug}`
      : `/kiosk/${academy.slug}`;

  async function changeCheckinMode(mode: "phone_last4" | "chosung") {
    if (mode === checkinMode || modeSaving) return;
    setModeSaving(true);
    const prev = checkinMode;
    setCheckinMode(mode);
    try {
      const res = await fetch("/api/admin/academy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkinMode: mode }),
      });
      const data = await res.json();
      if (data.status !== "ok") {
        setCheckinMode(prev);
      }
    } catch {
      setCheckinMode(prev);
    } finally {
      setModeSaving(false);
    }
  }

  async function logout() {
    const supabase = supabaseBrowser();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  async function copyLink() {
    await navigator.clipboard.writeText(kioskUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function addStudent() {
    if (!name.trim() || phone.replace(/\D/g, "").length < 4) return;
    const res = await fetch("/api/admin/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone }),
    });
    const data = await res.json();
    if (data.status === "ok") {
      const digits = phone.replace(/\D/g, "");
      setList((prev) =>
        [
          ...prev,
          {
            id: crypto.randomUUID(),
            name: name.trim(),
            phone_last4: digits.slice(-4),
            phone_full: digits,
          },
        ].sort((a, b) => a.name.localeCompare(b.name))
      );
      setName("");
      setPhone("");
      setAddStudentOpen(false);
      router.refresh();
    }
  }

  function resetUploadState() {
    setUploadFileName(null);
    setUploadHeaders([]);
    setUploadRows([]);
    setUploadNameCol(0);
    setUploadPhoneCol(1);
    setUploadError(null);
  }

  async function handleUploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      const { headers, rows } = await parseRosterFile(file);
      setUploadFileName(file.name);
      setUploadHeaders(headers);
      setUploadRows(rows);
    } catch (err) {
      setUploadError(
        err instanceof Error && err.message
          ? err.message
          : "파일을 읽을 수 없어요. 엑셀(.xlsx) 또는 CSV 파일인지 확인해주세요"
      );
    }
  }

  async function confirmBulkUpload() {
    setUploading(true);
    setUploadError(null);
    try {
      const newStudents = uploadRows.map((r) => ({
        name: r[uploadNameCol]?.toString().trim() ?? "",
        phone: r[uploadPhoneCol]?.toString().trim() ?? "",
      }));
      const res = await fetch("/api/admin/students/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students: newStudents }),
      });
      const data = await res.json();
      if (data.status !== "ok") {
        setUploadError("업로드에 실패했어요. 다시 시도해주세요");
        return;
      }
      setList((prev) =>
        [
          ...prev,
          ...newStudents
            .filter((s) => s.name && s.phone.replace(/\D/g, "").length >= 4)
            .map((s) => {
              const digits = s.phone.replace(/\D/g, "");
              return {
                id: crypto.randomUUID(),
                name: s.name,
                phone_last4: digits.slice(-4),
                phone_full: digits,
              };
            }),
        ].sort((a, b) => a.name.localeCompare(b.name))
      );
      setUploadOpen(false);
      resetUploadState();
      router.refresh();
    } finally {
      setUploading(false);
    }
  }

  async function removeStudent(id: string) {
    setList((prev) => prev.filter((s) => s.id !== id));
    await fetch(`/api/admin/students/${id}`, { method: "DELETE" });
  }

  async function openHistory(student: Student) {
    setActiveStudent(student);
    setIsEditing(false);
    setEditError(false);
    if (history[student.id]) return;
    setHistoryLoading(student.id);
    try {
      const res = await fetch(`/api/admin/students/${student.id}/checkins`);
      const data = await res.json();
      if (data.status === "ok") {
        setHistory((prev) => ({
          ...prev,
          [student.id]: {
            total: data.total,
            monthly: data.monthly,
            checkedInAt: data.checkedInAt,
          },
        }));
      }
    } finally {
      setHistoryLoading(null);
    }
  }

  const activeHistory = activeStudent ? history[activeStudent.id] : null;

  function startEdit() {
    if (!activeStudent) return;
    setEditName(activeStudent.name);
    setEditPhone(activeStudent.phone_full ?? "");
    setEditError(false);
    setIsEditing(true);
  }

  async function saveEdit() {
    if (!activeStudent) return;
    if (!editName.trim() || editPhone.replace(/\D/g, "").length < 4) {
      setEditError(true);
      return;
    }
    setEditSaving(true);
    try {
      const res = await fetch(`/api/admin/students/${activeStudent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName, phone: editPhone }),
      });
      const data = await res.json();
      if (data.status !== "ok") {
        setEditError(true);
        return;
      }
      const digits = editPhone.replace(/\D/g, "");
      const updated: Student = {
        ...activeStudent,
        name: editName.trim(),
        phone_last4: digits.slice(-4),
        phone_full: digits,
      };
      setList((prev) =>
        prev
          .map((s) => (s.id === updated.id ? updated : s))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      setActiveStudent(updated);
      setIsEditing(false);
    } finally {
      setEditSaving(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 bg-muted/30 p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar className="size-10">
            <AvatarFallback className="bg-primary text-primary-foreground">
              {academy.name[0]}
            </AvatarFallback>
          </Avatar>
          <div>
            <h1 className="text-lg font-bold leading-tight text-foreground">
              {academy.name}
            </h1>
            <p className="text-xs text-muted-foreground">학원 관리자</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <a
            href="https://open.kakao.com/o/s3nS4ayg"
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm", className: "gap-1.5" })}
          >
            <MessageCircle className="size-3.5" />
            문의하기
          </a>
          <Button variant="ghost" size="sm" onClick={logout} className="gap-1.5">
            <LogOut className="size-3.5" />
            로그아웃
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">체크인 키오스크 링크</CardTitle>
          <CardDescription>
            태블릿 브라우저에 이 주소를 띄워두세요
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <Input readOnly value={kioskUrl} className="font-mono text-xs" />
            <Button onClick={copyLink} size="icon" variant="outline" className="shrink-0">
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">체크인 방식</CardTitle>
          <CardDescription>
            학생이 본인을 확인하는 방법이에요. 언제든 바꿔도 이전 출결
            기록에는 영향이 없어요.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 sm:flex-row">
          <button
            onClick={() => changeCheckinMode("phone_last4")}
            disabled={modeSaving}
            className={`flex-1 rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${
              checkinMode === "phone_last4"
                ? "border-primary bg-primary/5"
                : "border-border"
            }`}
          >
            <p className="text-sm font-semibold text-foreground">
              전화번호 뒷 4자리
            </p>
            <p className="text-xs text-muted-foreground">
              숫자패드로 빠르게 입력
            </p>
          </button>
          <button
            onClick={() => changeCheckinMode("chosung")}
            disabled={modeSaving}
            className={`flex-1 rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${
              checkinMode === "chosung"
                ? "border-primary bg-primary/5"
                : "border-border"
            }`}
          >
            <p className="text-sm font-semibold text-foreground">
              이름 초성
            </p>
            <p className="text-xs text-muted-foreground">
              어린 원생이나 소규모 학원에 적합
            </p>
          </button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle className="text-sm">원생 명단</CardTitle>
            <CardDescription>
              오늘{" "}
              <span className="font-semibold text-foreground">
                {presentCount}
              </span>
              /{list.length}명 출석
            </CardDescription>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              onClick={() => setAddStudentOpen(true)}
              variant="outline"
              size="sm"
              className="gap-1.5"
            >
              <Plus className="size-3.5" />
              학생 추가
            </Button>
            <Button
              onClick={() => setUploadOpen(true)}
              variant="outline"
              size="sm"
              className="gap-1.5"
            >
              <UploadCloud className="size-3.5" />
              명단 업로드
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="이름으로 검색"
                className="pl-8"
              />
            </div>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant={attendanceFilter === "all" ? "secondary" : "ghost"}
                onClick={() => setAttendanceFilter("all")}
              >
                전체
              </Button>
              <Button
                size="sm"
                variant={attendanceFilter === "present" ? "secondary" : "ghost"}
                onClick={() => setAttendanceFilter("present")}
              >
                출석
              </Button>
              <Button
                size="sm"
                variant={attendanceFilter === "absent" ? "secondary" : "ghost"}
                onClick={() => setAttendanceFilter("absent")}
              >
                미출석
              </Button>
            </div>
          </div>

          <div className="max-h-[420px] overflow-y-auto overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card">
                <TableRow>
                  <TableHead>이름</TableHead>
                  <TableHead>전화번호</TableHead>
                  <TableHead>오늘</TableHead>
                  <TableHead className="w-16" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredList.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="py-8 text-center text-sm text-muted-foreground"
                    >
                      {query.trim()
                        ? "일치하는 원생이 없어요"
                        : attendanceFilter === "absent"
                          ? "전원 출석했어요"
                          : attendanceFilter === "present"
                            ? "아직 출석한 원생이 없어요"
                            : "등록된 원생이 없어요"}
                    </TableCell>
                  </TableRow>
                )}
                {filteredList.map((s) => (
                  <TableRow
                    key={s.id}
                    className="cursor-pointer"
                    onClick={() => openHistory(s)}
                  >
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      ···{s.phone_last4}
                    </TableCell>
                    <TableCell>
                      {checkedToday.has(s.id) ? (
                        <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                          출석
                        </Badge>
                      ) : (
                        <Badge variant="secondary">미출석</Badge>
                      )}
                    </TableCell>
                    <TableCell
                      onClick={(e) => e.stopPropagation()}
                      className="text-right"
                    >
                      <div className="flex items-center justify-end gap-0.5">
                        <AlertDialog>
                          <AlertDialogTrigger
                            render={
                              <Button variant="ghost" size="icon-sm">
                                <Trash2 className="size-3.5 text-muted-foreground" />
                              </Button>
                            }
                          />
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                {s.name} 원생을 삭제할까요?
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                삭제하면 명단에서 사라지고, 태블릿에서
                                체크인할 수 없게 돼요. 이전 체크인 기록은
                                유지됩니다.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>취소</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => removeStudent(s.id)}
                              >
                                삭제
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        <ChevronRight
                          onClick={() => openHistory(s)}
                          className="size-4 text-muted-foreground"
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">최근 체크인</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>이름</TableHead>
                  <TableHead className="text-right">시간</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {checkins.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={2}
                      className="py-8 text-center text-sm text-muted-foreground"
                    >
                      아직 체크인 기록이 없어요
                    </TableCell>
                  </TableRow>
                )}
                {checkins.map((c, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{c.studentName}</TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      {formatTime(c.checkedInAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Sheet
        open={addStudentOpen}
        onOpenChange={(open) => {
          setAddStudentOpen(open);
          if (!open) {
            setName("");
            setPhone("");
          }
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>학생 추가</SheetTitle>
            <SheetDescription>원생 한 명을 명단에 추가해요.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-3 px-4 pb-4">
            <div className="flex flex-col gap-1.5">
              <Label>이름</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="이름"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>전화번호</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="전화번호"
              />
            </div>
            <Button
              onClick={addStudent}
              disabled={!name.trim() || phone.replace(/\D/g, "").length < 4}
              className="mt-1 h-11 rounded-full"
            >
              <Plus className="size-4" />
              추가
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet
        open={activeStudent !== null}
        onOpenChange={(open) => !open && setActiveStudent(null)}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{activeStudent?.name}</SheetTitle>
            <SheetDescription>출결 이력</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            {activeStudent && !isEditing && (
              <div className="flex items-center justify-between rounded-xl border bg-muted/40 px-3 py-2.5">
                <span className="text-sm text-muted-foreground">
                  전화번호 ···{activeStudent.phone_last4}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={startEdit}
                  className="gap-1.5"
                >
                  <Pencil className="size-3.5" />
                  정보 수정
                </Button>
              </div>
            )}

            {activeStudent && isEditing && (
              <div className="flex flex-col gap-2 rounded-xl border p-3">
                <Input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="이름"
                />
                <Input
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="전화번호"
                />
                {editError && (
                  <p className="text-xs text-destructive">
                    이름과 전화번호(4자리 이상)를 확인해주세요
                  </p>
                )}
                <div className="flex justify-end gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsEditing(false)}
                    className="gap-1"
                  >
                    <X className="size-3.5" />
                    취소
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={saveEdit}
                    disabled={editSaving}
                    className="gap-1"
                  >
                    <Check className="size-3.5" />
                    저장
                  </Button>
                </div>
              </div>
            )}

            {activeStudent && historyLoading === activeStudent.id && (
              <p className="text-sm text-muted-foreground">불러오는 중...</p>
            )}
            {activeHistory && (
              <>
                <div className="rounded-xl border bg-muted/40 p-3">
                  <p className="text-2xl font-bold text-foreground">
                    {activeHistory.total}
                    <span className="ml-1 text-sm font-normal text-muted-foreground">
                      회 체크인
                    </span>
                  </p>
                </div>

                {activeHistory.monthly.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeHistory.monthly.map((m) => (
                      <Badge key={m.month} variant="secondary">
                        {formatMonth(m.month)} {m.count}회
                      </Badge>
                    ))}
                  </div>
                )}

                <Separator />

                <ScrollArea className="h-64 pr-3">
                  <div className="flex flex-col gap-1">
                    {activeHistory.checkedInAt.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        체크인 기록이 없어요
                      </p>
                    )}
                    {activeHistory.checkedInAt.map((t, i) => (
                      <p
                        key={i}
                        className="rounded-md px-2 py-1.5 text-sm text-muted-foreground odd:bg-muted/40"
                      >
                        {formatTime(t)}
                      </p>
                    ))}
                  </div>
                </ScrollArea>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet
        open={uploadOpen}
        onOpenChange={(open) => {
          setUploadOpen(open);
          if (!open) resetUploadState();
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>명단 업로드</SheetTitle>
            <SheetDescription>
              엑셀(.xlsx) 또는 CSV 파일을 올리면 기존 명단에 추가돼요.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            {!uploadFileName && (
              <label
                htmlFor="admin-roster-file"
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
                  id="admin-roster-file"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleUploadFile}
                  className="sr-only"
                />
              </label>
            )}

            {uploadFileName && (
              <>
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {uploadFileName}
                  </span>{" "}
                  · 어떤 컬럼이 이름이고 전화번호인지 확인해주세요.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label>이름 컬럼</Label>
                    <Select
                      value={String(uploadNameCol)}
                      onValueChange={(v) => setUploadNameCol(Number(v))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {uploadHeaders.map((h, i) => (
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
                      value={String(uploadPhoneCol)}
                      onValueChange={(v) => setUploadPhoneCol(Number(v))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {uploadHeaders.map((h, i) => (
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
                      {uploadRows.slice(0, 3).map((r, i) => (
                        <TableRow key={i}>
                          <TableCell>{r[uploadNameCol]}</TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {r[uploadPhoneCol]}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <p className="text-xs text-muted-foreground">
                  총 {uploadRows.length}명이 추가됩니다
                </p>

                <div className="flex gap-2">
                  <Button
                    onClick={resetUploadState}
                    disabled={uploading}
                    variant="outline"
                    className="h-11 rounded-full"
                  >
                    다시 올리기
                  </Button>
                  <Button
                    onClick={confirmBulkUpload}
                    disabled={uploading}
                    className="h-11 flex-1 rounded-full"
                  >
                    추가하기
                  </Button>
                </div>
              </>
            )}

            {uploadError && (
              <p className="text-xs text-destructive">{uploadError}</p>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
