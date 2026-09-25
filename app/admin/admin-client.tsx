"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ClipboardList,
  Copy,
  GripVertical,
  GraduationCap,
  Hash,
  LogOut,
  MessageCircle,
  Moon,
  MoreVertical,
  Palette,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Sun,
  Tablet,
  Trash2,
  UploadCloud,
  Zap,
  Users,
  X,
} from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { parseRosterFile } from "@/lib/parse-roster";
import { formatPhone } from "@/lib/phone";
import { canManageTeam, canUseAiFeedback } from "@/lib/entitlements";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";

type Student = {
  id: string;
  name: string;
  phone_last4: string;
  phone_full: string | null;
  status: string;
  classIds: string[];
  custom_fields: Record<string, string | boolean>;
  draft_template?: string | null;
  draft_keyword?: string | null;
  draft_message?: string | null;
};
type Checkin = { id: string; studentId: string; checkedInAt: string; studentName: string };
type StudentHistory = {
  total: number;
  monthly: { month: string; count: number }[];
  checkedInAt: string[];
};
type Teacher = { id: string; name: string };
type ClassItem = {
  id: string;
  name: string;
  sortOrder: number;
  teacherIds: string[];
  teacherNames: string[];
};
type FieldDef = {
  id: string;
  key: string;
  label: string;
  field_type: "text" | "select" | "checkbox";
  options: string[] | null;
};
type Insight = {
  studentId: string;
  studentName: string;
  insightType: "first_checkin" | "absence_streak";
  insightKey: string;
  daysSince?: number;
};
type TemplateType =
  | "first_checkin"
  | "absence_streak"
  | "special_day"
  | "regular_feedback";

const TEMPLATES: { key: TemplateType; label: string }[] = [
  { key: "first_checkin", label: "첫 수업 완료" },
  { key: "absence_streak", label: "결석 누적" },
  { key: "special_day", label: "특별한 날" },
  { key: "regular_feedback", label: "정기 피드백" },
];

const DAY_LABELS: Record<string, string> = {
  월: "월요일",
  화: "화요일",
  수: "수요일",
  목: "목요일",
  금: "금요일",
  토: "토요일",
  일: "일요일",
};

function expandClassRangeToken(token: string): string[] {
  const m = token.match(/^([월화수목금토일])\s*(\d+)\s*~\s*(?:[월화수목금토일])?\s*(\d+)$/);
  if (!m) return [token];
  const [, day, startStr, endStr] = m;
  const start = parseInt(startStr, 10);
  const end = parseInt(endStr, 10);
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || end - start > 30) {
    return [token];
  }
  const label = DAY_LABELS[day];
  const result: string[] = [];
  for (let n = start; n <= end; n++) result.push(`${label} ${n}시`);
  return result;
}

function parseClassToken(token: string): string {
  const t = token.trim();
  const m = t.match(/^([월화수목금토일])\s*(\d+)$/);
  if (m) return `${DAY_LABELS[m[1]]} ${m[2]}시`;
  return t;
}

const TRUTHY_VALUES = new Set(["o", "O", "예", "y", "Y", "true", "TRUE", "1", "v", "V", "있음"]);

function toTruthyBoolean(value: string): boolean {
  return TRUTHY_VALUES.has(value.trim());
}

function guessFieldType(values: string[]): "text" | "select" | "checkbox" {
  const nonEmpty = values.map((v) => v.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return "text";
  const distinct = [...new Set(nonEmpty)];
  const boolLike = distinct.every((v) => /^(o|x|예|아니오|y|n|true|false|1|0)$/i.test(v));
  if (boolLike && distinct.length <= 2) return "checkbox";
  if (distinct.length <= 15 && distinct.length < nonEmpty.length) return "select";
  return "text";
}

type TeamMember = {
  id: string;
  email: string;
  role: "owner" | "staff";
  invited_at: string;
  joined_at: string | null;
};

export default function AdminClient({
  academy,
  students,
  checkedInTodayIds,
  todayCheckins: initialTodayCheckins,
  insights,
  teamMembers,
  feedbackSentIds,
  todayWeekday,
  attendanceCounts,
}: {
  academy: {
    id: string;
    slug: string;
    name: string;
    checkin_mode: string;
    prompt_template: string | null;
    example_messages: string | null;
    role: "owner" | "staff";
    plan: string;
    notifications_enabled?: boolean | null;
  };
  students: Student[];
  checkedInTodayIds: string[];
  todayCheckins: Checkin[];
  insights: Insight[];
  teamMembers: TeamMember[];
  feedbackSentIds: string[];
  todayWeekday: number;
  attendanceCounts: Record<string, number>;
}) {
  const router = useRouter();
  const [list, setList] = useState(students);
  const [checkedToday, setCheckedToday] = useState(() => new Set(checkedInTodayIds));
  const [todayCheckins, setTodayCheckins] = useState(initialTodayCheckins);
  const [cancelingCheckinId, setCancelingCheckinId] = useState<string | null>(null);
  const [manualCheckinId, setManualCheckinId] = useState<string | null>(null);
  const [attendanceCountsState, setAttendanceCountsState] = useState(attendanceCounts);
  const [feedbackSent, setFeedbackSent] = useState(() => new Set(feedbackSentIds));
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState("");
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"home" | "roster" | "settings">("home");
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [rosterFilter, setRosterFilter] = useState<"all" | "active" | "paused">("all");
  const [editClassId, setEditClassId] = useState("");
  const [editLevel, setEditLevel] = useState("");
  const [checkinMode, setCheckinMode] = useState(academy.checkin_mode);
  const [modeSaving, setModeSaving] = useState(false);

  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFileName, setUploadFileName] = useState<string | null>(null);
  const [uploadHeaders, setUploadHeaders] = useState<string[]>([]);
  const [uploadRows, setUploadRows] = useState<string[][]>([]);
  const [uploadNameCol, setUploadNameCol] = useState(0);
  const [uploadPhoneCol, setUploadPhoneCol] = useState(1);
  const [uploadColumnTargets, setUploadColumnTargets] = useState<Record<number, string>>({});
  const [uploadResult, setUploadResult] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [activeStudent, setActiveStudent] = useState<Student | null>(null);
  const [history, setHistory] = useState<Record<string, StudentHistory>>({});
  const [editPhone, setEditPhone] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState(false);

  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [fieldDefs, setFieldDefs] = useState<FieldDef[]>([]);

  const [statusSaving, setStatusSaving] = useState(false);

  const [fieldManageOpen, setFieldManageOpen] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<"text" | "select" | "checkbox">("text");
  const [newFieldOptions, setNewFieldOptions] = useState("");
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [editingFieldOptions, setEditingFieldOptions] = useState("");
  const [fieldOptionsSaving, setFieldOptionsSaving] = useState(false);
  const [fieldSaving, setFieldSaving] = useState(false);
  const [fieldAssignOpenId, setFieldAssignOpenId] = useState<string | null>(null);
  const [assigningFieldKey, setAssigningFieldKey] = useState<string | null>(null);
  const [assigningValue, setAssigningValue] = useState<string | null>(null);
  const [assigningStudentIds, setAssigningStudentIds] = useState<string[]>([]);
  const [assignFieldSaving, setAssignFieldSaving] = useState(false);
  const [assignFieldQuery, setAssignFieldQuery] = useState("");
  const [draggingClassIndex, setDraggingClassIndex] = useState<number | null>(null);

  const [classManageOpen, setClassManageOpen] = useState(false);
  const [teamManageOpen, setTeamManageOpen] = useState(false);
  const [kioskManageOpen, setKioskManageOpen] = useState(false);
  const [newClassName, setNewClassName] = useState("");
  const [newClassTeacherIds, setNewClassTeacherIds] = useState<string[]>([]);
  const [newTeacherName, setNewTeacherName] = useState("");
  const [classFormSaving, setClassFormSaving] = useState(false);
  const [bulkClassOpen, setBulkClassOpen] = useState(false);
  const [bulkClassText, setBulkClassText] = useState("");
  const [bulkClassSaving, setBulkClassSaving] = useState(false);
  const [bulkClassResult, setBulkClassResult] = useState<string | null>(null);
  const [assigningTeacherId, setAssigningTeacherId] = useState<string | null>(null);
  const [assigningClassIds, setAssigningClassIds] = useState<string[]>([]);
  const [assignSaving, setAssignSaving] = useState(false);

  const [insightList, setInsightList] = useState(insights);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerStudent, setComposerStudent] = useState<Student | null>(null);
  const [composerInsight, setComposerInsight] = useState<Insight | null>(null);
  const [composerTemplate, setComposerTemplate] =
    useState<TemplateType>("regular_feedback");
  const [composerKeyword, setComposerKeyword] = useState("");
  const [composerDraft, setComposerDraft] = useState("");
  const [composerGenerating, setComposerGenerating] = useState(false);
  const [composerError, setComposerError] = useState<
    "validation" | "server" | null
  >(null);
  const [composerCopied, setComposerCopied] = useState(false);

  const [draftsByStudentId, setDraftsByStudentId] = useState<
    Record<string, { template: TemplateType; keyword: string; message: string }>
  >(() => {
    const initial: Record<
      string,
      { template: TemplateType; keyword: string; message: string }
    > = {};
    for (const s of students) {
      if (s.draft_keyword || s.draft_message) {
        initial[s.id] = {
          template: (s.draft_template as TemplateType) || "regular_feedback",
          keyword: s.draft_keyword ?? "",
          message: s.draft_message ?? "",
        };
      }
    }
    return initial;
  });
  const draftSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [academyPromptTemplate, setAcademyPromptTemplate] = useState(
    academy.prompt_template
  );
  const [academyExampleMessages, setAcademyExampleMessages] = useState(
    academy.example_messages
  );
  const [styleSheetOpen, setStyleSheetOpen] = useState(false);
  const [styleEditing, setStyleEditing] = useState(false);
  const [styleExamplesInput, setStyleExamplesInput] = useState("");
  const [styleGenerating, setStyleGenerating] = useState(false);
  const [styleError, setStyleError] = useState(false);
  const [manualPromptEditing, setManualPromptEditing] = useState(false);
  const [manualPromptDraft, setManualPromptDraft] = useState("");
  const [savingManualPrompt, setSavingManualPrompt] = useState(false);

  const [members, setMembers] = useState(teamMembers);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState(false);
  const [styleResetting, setStyleResetting] = useState(false);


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
            status: "active",
            classIds: [],
            custom_fields: {},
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
    setUploadColumnTargets({});
    setUploadResult(null);
    setUploadError(null);
  }

  function columnTargetLabel(target: string) {
    if (target === "status") return "재원 상태 (재원/휴원)";
    if (target === "class") return "반 배정";
    if (target === "__new__") return "새 커스텀 필드로 추가";
    const def = fieldDefs.find((f) => f.key === target);
    if (def) return `${def.label} (기존 필드)`;
    return "사용 안 함";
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
    setUploadResult(null);
    try {
      const otherCols = uploadHeaders
        .map((_, i) => i)
        .filter((i) => i !== uploadNameCol && i !== uploadPhoneCol);

      // 1. "새 필드로 추가"로 지정된 컬럼은 먼저 필드 정의를 만든다
      const newFieldByCol: Record<number, { key: string; fieldType: string }> = {};
      for (const i of otherCols) {
        if (uploadColumnTargets[i] !== "__new__") continue;
        const label = uploadHeaders[i];
        const values = uploadRows.map((r) => r[i]?.toString() ?? "");
        const fieldType = guessFieldType(values);
        const options =
          fieldType === "select"
            ? [...new Set(values.map((v) => v.trim()).filter(Boolean))]
            : undefined;
        const res = await fetch("/api/admin/field-defs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ label, fieldType, options }),
        });
        const data = await res.json();
        if (data.status === "ok") {
          setFieldDefs((prev) => [...prev, data.field]);
          newFieldByCol[i] = { key: data.field.key, fieldType };
        }
      }

      const classCol = otherCols.find((i) => uploadColumnTargets[i] === "class");
      const statusCol = otherCols.find((i) => uploadColumnTargets[i] === "status");
      const classByName = new Map(classes.map((c) => [c.name.toLowerCase(), c] as const));
      const unmatchedClassTokens = new Set<string>();

      const fieldCols = otherCols
        .map((i) => {
          if (newFieldByCol[i]) return { colIndex: i, ...newFieldByCol[i] };
          const target = uploadColumnTargets[i];
          const def = fieldDefs.find((f) => f.key === target);
          return def ? { colIndex: i, key: def.key, fieldType: def.field_type } : null;
        })
        .filter((v): v is { colIndex: number; key: string; fieldType: string } => v !== null);

      const payload = uploadRows
        .map((r) => {
          const name = r[uploadNameCol]?.toString().trim() ?? "";
          const phone = r[uploadPhoneCol]?.toString().trim() ?? "";
          let status: "active" | "paused" = "active";
          if (statusCol !== undefined && (r[statusCol]?.toString() ?? "").includes("휴원")) {
            status = "paused";
          }
          const classIds: string[] = [];
          if (classCol !== undefined) {
            const raw = (r[classCol]?.toString() ?? "").trim();
            for (const token of raw.split(/[\s,/·]+/).filter(Boolean)) {
              const resolved = parseClassToken(token);
              const found = classByName.get(resolved.toLowerCase());
              if (found) classIds.push(found.id);
              else unmatchedClassTokens.add(token);
            }
          }
          const customFields: Record<string, string | boolean> = {};
          for (const { colIndex, key, fieldType } of fieldCols) {
            const raw = (r[colIndex]?.toString() ?? "").trim();
            if (!raw) continue;
            customFields[key] = fieldType === "checkbox" ? toTruthyBoolean(raw) : raw;
          }
          return { name, phone, status, classIds, customFields };
        })
        .filter((s) => s.name && s.phone.replace(/\D/g, "").length >= 4);

      const res = await fetch("/api/admin/students/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ students: payload }),
      });
      const data = await res.json();
      if (data.status !== "ok") {
        setUploadError("업로드에 실패했어요. 다시 시도해주세요");
        return;
      }
      setList((prev) =>
        [
          ...prev,
          ...payload.map((s) => {
            const digits = s.phone.replace(/\D/g, "");
            return {
              id: crypto.randomUUID(),
              name: s.name,
              phone_last4: digits.slice(-4),
              phone_full: digits,
              status: s.status,
              classIds: s.classIds,
              custom_fields: s.customFields,
            };
          }),
        ].sort((a, b) => a.name.localeCompare(b.name))
      );
      setUploadResult(
        `${payload.length}명을 추가했어요.` +
          (unmatchedClassTokens.size > 0
            ? ` 매칭 안 된 반: ${[...unmatchedClassTokens].join(", ")}`
            : "")
      );
      router.refresh();
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    fetch("/api/admin/teachers")
      .then((r) => r.json())
      .then((d) => d.status === "ok" && setTeachers(d.teachers));
    fetch("/api/admin/classes")
      .then((r) => r.json())
      .then((d) => d.status === "ok" && setClasses(d.classes));
    fetch("/api/admin/field-defs")
      .then((r) => r.json())
      .then((d) => d.status === "ok" && setFieldDefs(d.fields));
  }, []);

  useEffect(() => {
    const stored = window.localStorage.getItem("matchcheck-theme");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored === "light" || stored === "dark") setTheme(stored);
  }, []);

  const [nowTick, setNowTick] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNowTick(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  function changeTheme(next: "light" | "dark") {
    setTheme(next);
    window.localStorage.setItem("matchcheck-theme", next);
  }

  const isDark = theme === "dark";

  function startEditStudent(student: Student) {
    setActiveStudent(student);
    setEditPhone(formatPhone(student.phone_full ?? ""));
    setEditClassId(student.classIds[0] ?? "");
    const level = student.custom_fields?.["급수"];
    setEditLevel(typeof level === "string" ? level : "");
    setEditError(false);
  }

  async function cancelCheckin(checkin: Checkin) {
    setCancelingCheckinId(checkin.id);
    try {
      await fetch(`/api/admin/checkins/${checkin.id}`, { method: "DELETE" });
      setTodayCheckins((prev) => {
        const remaining = prev.filter((c) => c.id !== checkin.id);
        const stillPresent = remaining.some((c) => c.studentId === checkin.studentId);
        if (!stillPresent) {
          setCheckedToday((prevSet) => {
            const next = new Set(prevSet);
            next.delete(checkin.studentId);
            return next;
          });
        }
        return remaining;
      });
      setHistory((prev) => {
        const h = prev[checkin.studentId];
        if (!h) return prev;
        const month = checkin.checkedInAt.slice(0, 7);
        return {
          ...prev,
          [checkin.studentId]: {
            total: Math.max(0, h.total - 1),
            checkedInAt: h.checkedInAt.filter((t) => t !== checkin.checkedInAt),
            monthly: h.monthly
              .map((m) => (m.month === month ? { ...m, count: m.count - 1 } : m))
              .filter((m) => m.count > 0),
          },
        };
      });
      setAttendanceCountsState((prev) => ({
        ...prev,
        [checkin.studentId]: Math.max(0, (prev[checkin.studentId] ?? 0) - 1),
      }));
    } finally {
      setCancelingCheckinId(null);
    }
  }

  async function manualCheckin(student: Student) {
    if (checkedToday.has(student.id) || manualCheckinId) return;
    setManualCheckinId(student.id);
    try {
      const res = await fetch(`/api/admin/students/${student.id}/checkins`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.status === "single" && data.checkinId && data.checkedInAt) {
        setCheckedToday((prev) => new Set(prev).add(student.id));
        setTodayCheckins((prev) => [
          {
            id: data.checkinId,
            studentId: student.id,
            checkedInAt: data.checkedInAt,
            studentName: student.name,
          },
          ...prev,
        ]);
        setHistory((prev) => {
          const h = prev[student.id];
          if (!h) return prev;
          const month = data.checkedInAt.slice(0, 7);
          const hasMonth = h.monthly.some((m) => m.month === month);
          return {
            ...prev,
            [student.id]: {
              total: h.total + 1,
              checkedInAt: [data.checkedInAt, ...h.checkedInAt],
              monthly: hasMonth
                ? h.monthly.map((m) =>
                    m.month === month ? { ...m, count: m.count + 1 } : m
                  )
                : [{ month, count: 1 }, ...h.monthly],
            },
          };
        });
        setAttendanceCountsState((prev) => ({
          ...prev,
          [student.id]: (prev[student.id] ?? 0) + 1,
        }));
      }
    } finally {
      setManualCheckinId(null);
    }
  }

  async function withdrawStudent() {
    if (!activeStudent) return;
    setStatusSaving(true);
    try {
      const res = await fetch(`/api/admin/students/${activeStudent.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.status !== "ok") return;
      setList((prev) => prev.filter((s) => s.id !== activeStudent.id));
      setActiveStudent(null);
    } finally {
      setStatusSaving(false);
    }
  }

  async function addFieldDef() {
    if (!newFieldLabel.trim()) return;
    setFieldSaving(true);
    try {
      const options =
        newFieldType === "select"
          ? newFieldOptions
              .split(",")
              .map((o) => o.trim())
              .filter(Boolean)
          : undefined;
      if (newFieldType === "select" && (!options || options.length === 0)) return;
      const res = await fetch("/api/admin/field-defs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newFieldLabel, fieldType: newFieldType, options }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setFieldDefs((prev) => [...prev, data.field]);
        setNewFieldLabel("");
        setNewFieldOptions("");
        setNewFieldType("text");
      }
    } finally {
      setFieldSaving(false);
    }
  }

  async function deleteFieldDef(id: string) {
    setFieldDefs((prev) => prev.filter((f) => f.id !== id));
    await fetch(`/api/admin/field-defs/${id}`, { method: "DELETE" });
  }

  function startEditFieldOptions(f: FieldDef) {
    setEditingFieldId(f.id);
    setEditingFieldOptions((f.options ?? []).join(", "));
  }

  async function saveFieldOptions(id: string) {
    const options = editingFieldOptions
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean);
    if (options.length === 0) return;
    setFieldOptionsSaving(true);
    try {
      const res = await fetch(`/api/admin/field-defs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ options }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setFieldDefs((prev) => prev.map((f) => (f.id === id ? data.field : f)));
        setEditingFieldId(null);
      }
    } finally {
      setFieldOptionsSaving(false);
    }
  }

  function openValueAssign(fieldKey: string, value: string) {
    if (assigningFieldKey === fieldKey && assigningValue === value) {
      setAssigningFieldKey(null);
      setAssigningValue(null);
      return;
    }
    setAssigningFieldKey(fieldKey);
    setAssigningValue(value);
    setAssignFieldQuery("");
    setAssigningStudentIds(
      list.filter((s) => s.custom_fields?.[fieldKey] === value).map((s) => s.id)
    );
  }

  function toggleAssigningStudent(studentId: string) {
    setAssigningStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  }

  async function saveValueAssign() {
    const fieldKey = assigningFieldKey;
    const value = assigningValue;
    if (!fieldKey || value === null) return;
    const toUpdate = list.filter(
      (s) => (s.custom_fields?.[fieldKey] === value) !== assigningStudentIds.includes(s.id)
    );
    setAssignFieldSaving(true);
    try {
      for (const s of toUpdate) {
        const shouldHave = assigningStudentIds.includes(s.id);
        const newCustomFields = { ...s.custom_fields };
        if (shouldHave) {
          newCustomFields[fieldKey] = value;
        } else if (newCustomFields[fieldKey] === value) {
          delete newCustomFields[fieldKey];
        }
        await fetch(`/api/admin/students/${s.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: s.name,
            phone: s.phone_full ?? "",
            customFields: newCustomFields,
          }),
        });
      }
      setList((prev) =>
        prev.map((s) => {
          const shouldHave = assigningStudentIds.includes(s.id);
          const has = s.custom_fields?.[fieldKey] === value;
          if (has === shouldHave) return s;
          const newCustomFields = { ...s.custom_fields };
          if (shouldHave) {
            newCustomFields[fieldKey] = value;
          } else if (newCustomFields[fieldKey] === value) {
            delete newCustomFields[fieldKey];
          }
          return { ...s, custom_fields: newCustomFields };
        })
      );
      if (activeStudent && toUpdate.some((s) => s.id === activeStudent.id)) {
        const shouldHave = assigningStudentIds.includes(activeStudent.id);
        const newCustomFields = { ...activeStudent.custom_fields };
        if (shouldHave) {
          newCustomFields[fieldKey] = value;
        } else if (newCustomFields[fieldKey] === value) {
          delete newCustomFields[fieldKey];
        }
        setActiveStudent({ ...activeStudent, custom_fields: newCustomFields });
      }
      setAssigningFieldKey(null);
      setAssigningValue(null);
    } finally {
      setAssignFieldSaving(false);
    }
  }

  function toggleNewClassTeacher(id: string) {
    setNewClassTeacherIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  }

  async function addClass() {
    if (!newClassName.trim()) return;
    setClassFormSaving(true);
    try {
      const res = await fetch("/api/admin/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newClassName,
          teacherIds: newClassTeacherIds,
        }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        const names = newClassTeacherIds
          .map((id) => teachers.find((t) => t.id === id)?.name)
          .filter((n): n is string => Boolean(n));
        setClasses((prev) => [
          ...prev,
          {
            id: data.class.id,
            name: data.class.name,
            sortOrder: data.class.sortOrder,
            teacherIds: newClassTeacherIds,
            teacherNames: names,
          },
        ]);
        setNewClassName("");
        setNewClassTeacherIds([]);
      }
    } finally {
      setClassFormSaving(false);
    }
  }

  async function addClassesBulk() {
    const lines = bulkClassText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const teacherByName = new Map(
      teachers.map((t) => [t.name.trim().toLowerCase(), t] as const)
    );

    setBulkClassSaving(true);
    setBulkClassResult(null);
    try {
      let created = 0;
      const unmatched = new Set<string>();
      for (const line of lines) {
        const parts = line
          .split(/\t|,/)
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length === 0) continue;
        const [nameToken, ...teacherNames] = parts;
        const matchedTeachers = teacherNames
          .map((n) => {
            const t = teacherByName.get(n.toLowerCase());
            if (!t) unmatched.add(n);
            return t;
          })
          .filter((t): t is Teacher => Boolean(t));
        const names = expandClassRangeToken(nameToken);

        for (const name of names) {
          const res = await fetch("/api/admin/classes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name,
              teacherIds: matchedTeachers.map((t) => t.id),
            }),
          });
          const data = await res.json();
          if (data.status === "ok") {
            created += 1;
            setClasses((prev) => [
              ...prev,
              {
                id: data.class.id,
                name: data.class.name,
                sortOrder: data.class.sortOrder,
                teacherIds: matchedTeachers.map((t) => t.id),
                teacherNames: matchedTeachers.map((t) => t.name),
              },
            ]);
          }
        }
      }
      setBulkClassResult(
        `${created}개 반을 추가했어요.` +
          (unmatched.size > 0
            ? ` 강사 이름을 찾지 못해 건너뛴 항목: ${[...unmatched].join(", ")}`
            : "")
      );
      setBulkClassText("");
    } finally {
      setBulkClassSaving(false);
    }
  }

  async function deleteClass(id: string) {
    setClasses((prev) => prev.filter((c) => c.id !== id));
    await fetch(`/api/admin/classes/${id}`, { method: "DELETE" });
  }

  async function reorderClasses(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex) return;
    const reordered = [...classes];
    const [moved] = reordered.splice(fromIndex, 1);
    reordered.splice(toIndex, 0, moved);
    const updated = reordered.map((c, i) => ({ ...c, sortOrder: i }));
    setClasses(updated);
    await Promise.all(
      updated.map((c) =>
        fetch(`/api/admin/classes/${c.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: c.name, sortOrder: c.sortOrder }),
        })
      )
    );
  }

  function openTeacherAssign(teacherId: string) {
    if (assigningTeacherId === teacherId) {
      setAssigningTeacherId(null);
      return;
    }
    setAssigningTeacherId(teacherId);
    setAssigningClassIds(
      classes.filter((c) => c.teacherIds.includes(teacherId)).map((c) => c.id)
    );
  }

  function toggleAssigningClass(classId: string) {
    setAssigningClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  }

  async function saveTeacherAssign() {
    const teacherId = assigningTeacherId;
    if (!teacherId) return;
    const teacherName = teachers.find((t) => t.id === teacherId)?.name ?? "";
    const toUpdate = classes.filter(
      (c) => c.teacherIds.includes(teacherId) !== assigningClassIds.includes(c.id)
    );
    setAssignSaving(true);
    try {
      for (const c of toUpdate) {
        const shouldHave = assigningClassIds.includes(c.id);
        const newTeacherIds = shouldHave
          ? [...c.teacherIds, teacherId]
          : c.teacherIds.filter((id) => id !== teacherId);
        await fetch(`/api/admin/classes/${c.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: c.name, teacherIds: newTeacherIds }),
        });
      }
      setClasses((prev) =>
        prev.map((c) => {
          const shouldHave = assigningClassIds.includes(c.id);
          const has = c.teacherIds.includes(teacherId);
          if (has === shouldHave) return c;
          return {
            ...c,
            teacherIds: shouldHave
              ? [...c.teacherIds, teacherId]
              : c.teacherIds.filter((id) => id !== teacherId),
            teacherNames: shouldHave
              ? [...c.teacherNames, teacherName]
              : c.teacherNames.filter((n) => n !== teacherName),
          };
        })
      );
      setAssigningTeacherId(null);
    } finally {
      setAssignSaving(false);
    }
  }

  async function addTeacher() {
    if (!newTeacherName.trim()) return;
    setClassFormSaving(true);
    try {
      const res = await fetch("/api/admin/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newTeacherName }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setTeachers((prev) => [...prev, data.teacher]);
        setNewTeacherName("");
      }
    } finally {
      setClassFormSaving(false);
    }
  }

  async function deleteTeacher(id: string) {
    setTeachers((prev) => prev.filter((t) => t.id !== id));
    setClasses((prev) =>
      prev.map((c) =>
        c.teacherIds.includes(id)
          ? {
              ...c,
              teacherIds: c.teacherIds.filter((t) => t !== id),
              teacherNames: c.teacherNames.filter((_, idx) => c.teacherIds[idx] !== id),
            }
          : c
      )
    );
    setNewClassTeacherIds((prev) => prev.filter((t) => t !== id));
    await fetch(`/api/admin/teachers/${id}`, { method: "DELETE" });
  }


  async function saveStudentEdit() {
    if (!activeStudent) return;
    if (editPhone.replace(/\D/g, "").length < 4) {
      setEditError(true);
      return;
    }
    setEditSaving(true);
    try {
      const oldPrimaryClassId = activeStudent.classIds[0];
      const otherClassIds = activeStudent.classIds.filter((id) => id !== oldPrimaryClassId);
      const newClassIds = editClassId ? [editClassId, ...otherClassIds] : otherClassIds;
      const newCustomFields = { ...activeStudent.custom_fields, 급수: editLevel };
      const res = await fetch(`/api/admin/students/${activeStudent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: activeStudent.name,
          phone: editPhone,
          classIds: newClassIds,
          customFields: newCustomFields,
        }),
      });
      const data = await res.json();
      if (data.status !== "ok") {
        setEditError(true);
        return;
      }
      const digits = editPhone.replace(/\D/g, "");
      const updated: Student = {
        ...activeStudent,
        phone_last4: digits.slice(-4),
        phone_full: digits,
        classIds: newClassIds,
        custom_fields: newCustomFields,
      };
      setList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setActiveStudent(null);
    } finally {
      setEditSaving(false);
    }
  }

  function openComposer(
    student: Student,
    template: TemplateType,
    insight: Insight | null = null
  ) {
    const draft = draftsByStudentId[student.id];
    setComposerStudent(student);
    setComposerInsight(insight);
    setComposerTemplate(draft?.template ?? template);
    setComposerKeyword(draft?.keyword ?? "");
    setComposerDraft(draft?.message ?? "");
    setComposerError(null);
    setComposerOpen(true);
  }

  function scheduleDraftSave(
    studentId: string,
    patch: { template?: TemplateType; keyword?: string; message?: string }
  ) {
    setDraftsByStudentId((prev) => ({
      ...prev,
      [studentId]: {
        template: patch.template ?? prev[studentId]?.template ?? "regular_feedback",
        keyword: patch.keyword ?? prev[studentId]?.keyword ?? "",
        message: patch.message ?? prev[studentId]?.message ?? "",
      },
    }));

    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    draftSaveTimerRef.current = setTimeout(() => {
      fetch(`/api/admin/students/${studentId}/draft`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
    }, 600);
  }

  function resetDraft() {
    if (!composerStudent) return;
    const studentId = composerStudent.id;
    setComposerKeyword("");
    setComposerDraft("");
    setDraftsByStudentId((prev) => {
      const next = { ...prev };
      delete next[studentId];
      return next;
    });
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    fetch(`/api/admin/students/${studentId}/draft`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template: null, keyword: null, message: null }),
    });
  }

  async function generateDraft() {
    if (!composerStudent) return;
    const needsKeyword =
      composerTemplate === "special_day" || composerTemplate === "regular_feedback";
    if (needsKeyword && !composerKeyword.trim()) {
      setComposerError("validation");
      return;
    }
    setComposerError(null);
    setComposerGenerating(true);
    try {
      const res = await fetch("/api/admin/insights/generate-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: composerStudent.id,
          templateType: composerTemplate,
          keyword: composerKeyword,
          daysSince: composerInsight?.daysSince,
        }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setComposerDraft(data.draft);
        scheduleDraftSave(composerStudent.id, { message: data.draft });
      } else {
        setComposerError("server");
      }
    } catch {
      setComposerError("server");
    } finally {
      setComposerGenerating(false);
    }
  }

  function markSent() {
    if (!composerStudent) return;
    setFeedbackSent((prev) => new Set(prev).add(composerStudent.id));
    const insightKey =
      composerInsight?.insightKey ?? `manual:${new Date().toISOString().slice(0, 10)}`;
    const insightType = composerInsight?.insightType ?? composerTemplate;
    fetch("/api/admin/insights/mark-sent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: composerStudent.id,
        insightType,
        insightKey,
        message: composerDraft,
        keyword: composerKeyword,
      }),
    });
    if (composerInsight) {
      const insight = composerInsight;
      setInsightList((prev) =>
        prev.filter(
          (i) =>
            !(i.studentId === insight.studentId && i.insightKey === insight.insightKey)
        )
      );
    }
  }

  async function copyDraft() {
    await navigator.clipboard.writeText(composerDraft);
    setComposerCopied(true);
    setTimeout(() => setComposerCopied(false), 1500);
  }

  async function learnStyle() {
    const examples = styleExamplesInput
      .split(/\n\s*\n/)
      .map((e) => e.trim())
      .filter((e) => e.length > 0);

    if (examples.length < 2) {
      setStyleError(true);
      return;
    }
    setStyleError(false);
    setStyleGenerating(true);
    try {
      const res = await fetch("/api/admin/academy/prompt-template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examples }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setAcademyPromptTemplate(data.promptTemplate);
        setAcademyExampleMessages(examples.join("\n---\n"));
        setStyleEditing(false);
      } else {
        setStyleError(true);
      }
    } catch {
      setStyleError(true);
    } finally {
      setStyleGenerating(false);
    }
  }

  async function resetStyle() {
    setStyleResetting(true);
    try {
      await fetch("/api/admin/academy/prompt-template", { method: "DELETE" });
      setAcademyPromptTemplate(null);
      setAcademyExampleMessages(null);
      setStyleEditing(true);
      setStyleExamplesInput("");
    } finally {
      setStyleResetting(false);
    }
  }

  async function saveManualPrompt() {
    if (!manualPromptDraft.trim()) return;
    setSavingManualPrompt(true);
    try {
      const res = await fetch("/api/admin/academy/prompt-template", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promptTemplate: manualPromptDraft.trim() }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setAcademyPromptTemplate(manualPromptDraft.trim());
        setAcademyExampleMessages(null);
        setManualPromptEditing(false);
      }
    } finally {
      setSavingManualPrompt(false);
    }
  }

  async function inviteMember() {
    const email = inviteEmail.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setInviteError(true);
      return;
    }
    setInviteError(false);
    setInviting(true);
    try {
      const res = await fetch("/api/admin/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setMembers((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            email: email.toLowerCase(),
            role: "staff",
            invited_at: new Date().toISOString(),
            joined_at: null,
          },
        ]);
        setInviteEmail("");
      } else {
        setInviteError(true);
      }
    } catch {
      setInviteError(true);
    } finally {
      setInviting(false);
    }
  }

  async function removeMember(memberId: string) {
    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    await fetch("/api/admin/team", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId }),
    });
  }

  const checkinTimeByStudent = new Map(
    todayCheckins.map((c) => [c.studentId, c.checkedInAt])
  );

  const homePresent = list
    .filter((s) => checkedToday.has(s.id))
    .map((s) => ({ student: s, checkedInAt: checkinTimeByStudent.get(s.id) ?? null }))
    .sort((a, b) => {
      const ta = a.checkedInAt ? new Date(a.checkedInAt).getTime() : 0;
      const tb = b.checkedInAt ? new Date(b.checkedInAt).getTime() : 0;
      return tb - ta;
    });
  const homeWaiting = [...list]
    .filter((s) => !checkedToday.has(s.id))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));

  const homeSearch = query.trim().toLowerCase();
  const matchesHomeSearch = (s: Student) =>
    !homeSearch || s.name.toLowerCase().includes(homeSearch) || s.phone_last4.includes(homeSearch);
  const searchMatches = homeSearch ? homeWaiting.filter((s) => matchesHomeSearch(s)) : [];

  const WEEKDAY_SHORT = ["일", "월", "화", "수", "목", "금", "토"];
  const dateTimeLabel = `${nowTick.getMonth() + 1}월 ${nowTick.getDate()}일 (${WEEKDAY_SHORT[nowTick.getDay()]}) ${String(nowTick.getHours()).padStart(2, "0")}:${String(nowTick.getMinutes()).padStart(2, "0")}`;

  const rosterRows = [...list]
    .filter((s) => rosterFilter === "all" || s.status === rosterFilter)
    .filter((s) => matchesHomeSearch(s))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));

  return (
    <div className={`min-h-screen overflow-x-hidden ${isDark ? "dark bg-[#0f131c]" : "bg-slate-50"}`}>
      <header
        className={`fixed inset-x-0 top-0 z-30 pt-safe backdrop-blur-md ${
          isDark
            ? "border-b border-white/[0.06] bg-[#0b0f17]/90"
            : "border-b border-slate-200/80 bg-white/90"
        }`}
      >
        <div className="flex h-14 items-center justify-between px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Image
              src="/logo.jpg"
              alt="매치체크"
              width={28}
              height={28}
              className="size-7 shrink-0 rounded-lg object-cover"
            />
            <span
              className={`truncate text-[17px] font-bold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}
            >
              매치체크
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium ${
                isDark ? "bg-emerald-500/10 text-emerald-400" : "border border-emerald-200/80 bg-emerald-50 text-emerald-700"
              }`}
            >
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
              실시간
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                      isDark ? "bg-[#1e2433] text-white hover:bg-[#283042]" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {academy.name.slice(0, 1)}
                  </button>
                }
              />
              <DropdownMenuContent align="end" className="w-52">
                <div className="px-1.5 py-1">
                  <span className="block truncate text-sm font-semibold text-foreground">
                    {academy.name}
                  </span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {academy.role === "owner" ? "원장" : "스태프"}
                  </span>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} variant="destructive">
                  <LogOut className="size-4" />
                  로그아웃
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pt-14 pb-24">
      {activeTab === "home" && (
      <>
      <div className="flex flex-col gap-3 pt-2 pb-1">
        <div className="flex items-end justify-between">
          <div className="flex flex-col">
            <span
              className={`text-[11px] font-semibold tracking-wider uppercase ${isDark ? "text-gray-500" : "text-slate-500"}`}
            >
              {dateTimeLabel}
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className={`text-2xl font-bold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}>
                오늘 출석
              </span>
              <div className="flex items-baseline gap-1">
                <span
                  className={`font-mono text-4xl font-black tracking-tight ${isDark ? "text-[#b7c4ff]" : "text-blue-600"}`}
                >
                  {checkedToday.size}
                </span>
                <span className={`text-sm font-medium ${isDark ? "text-gray-400" : "text-slate-500"}`}>명</span>
              </div>
            </div>
          </div>
        </div>

        <div className="relative w-full">
          <div
            className={`flex h-12 w-full items-center rounded-xl px-3.5 shadow-sm transition-all ${
              isDark
                ? "bg-[#181b25] focus-within:bg-[#1c1f29] focus-within:shadow-[0_0_0_2px_#0052ff]"
                : "border border-slate-200 bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100"
            }`}
          >
            <Search className={`mr-2.5 size-5 shrink-0 ${isDark ? "text-gray-500" : "text-slate-400"}`} />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="원생 이름 또는 뒷번호 4자리 초고속 검색"
              className={`w-full bg-transparent text-sm outline-none ${
                isDark ? "text-white placeholder:text-gray-500" : "text-slate-900 placeholder:text-slate-400"
              }`}
            />
            {query.trim() && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className={`ml-1 flex size-6 shrink-0 items-center justify-center rounded-full ${
                  isDark ? "bg-[#31353f] text-gray-300" : "bg-slate-100 text-slate-500 hover:text-slate-800"
                }`}
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          {homeSearch && (
            <div
              className={`absolute top-14 left-0 z-40 flex max-h-56 w-full flex-col gap-1 overflow-y-auto rounded-xl p-2 shadow-2xl ${
                isDark ? "bg-[#262a34]" : "border border-slate-200 bg-white"
              }`}
            >
              <div
                className={`px-2 py-1 text-xs font-semibold uppercase ${isDark ? "text-gray-400" : "text-slate-400"}`}
              >
                빠른 출결 가능 원생
              </div>
              {searchMatches.length === 0 ? (
                <p className={`px-2 py-3 text-sm ${isDark ? "text-gray-500" : "text-slate-400"}`}>
                  일치하는 미출석 원생이 없어요
                </p>
              ) : (
                searchMatches.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between rounded-lg p-2 transition-colors ${
                      isDark ? "hover:bg-[#31353f]" : "border border-transparent hover:border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-semibold ${isDark ? "text-white" : "text-slate-800"}`}>
                        {s.name}
                      </span>
                      <span className={`font-mono text-xs ${isDark ? "text-gray-400" : "text-slate-400"}`}>
                        {s.phone_last4}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={manualCheckinId === s.id}
                      onClick={() => {
                        manualCheckin(s);
                        setQuery("");
                      }}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold shadow-sm transition-all active:scale-95 disabled:opacity-50 ${
                        isDark ? "bg-[#0052ff] text-white" : "bg-blue-600 text-white hover:bg-blue-700"
                      }`}
                    >
                      즉시 출석
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex size-2">
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                isDark ? "bg-[#b7c4ff]" : "bg-blue-400"
              }`}
            />
            <span className={`relative inline-flex size-2 rounded-full ${isDark ? "bg-[#0052ff]" : "bg-blue-600"}`} />
          </span>
          <h2 className={`text-base font-bold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}>
            실시간 출결 피드
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`font-mono text-xs ${isDark ? "text-gray-500" : "text-slate-400"}`}>방금 갱신됨</span>
          <RotateCcw
            className={`size-4 animate-spin ${isDark ? "text-gray-500" : "text-slate-400"}`}
            style={{ animationDuration: "6s" }}
          />
        </div>
      </div>

      <div className="mt-1 flex flex-col gap-1 pb-6">
        {homePresent.length === 0 ? (
          <div
            className={`my-2 flex flex-col items-center justify-center rounded-2xl p-8 text-center ${
              isDark ? "bg-[#0a0e17]" : "border border-slate-200 bg-white"
            }`}
          >
            <div
              className={`relative mb-3 flex size-16 items-center justify-center rounded-full ${
                isDark ? "bg-[#1c1f29]" : "bg-slate-100"
              }`}
            >
              <div
                className={`absolute inset-0 animate-ping rounded-full ${isDark ? "bg-[#0052ff]/20" : "bg-blue-400/20"}`}
              />
              <Zap className={`size-7 ${isDark ? "text-[#b7c4ff]" : "text-blue-600"}`} />
            </div>
            <h3 className={`text-base font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
              아직 출석한 원생이 없습니다
            </h3>
            <p className={`mt-1 max-w-xs text-sm ${isDark ? "text-gray-400" : "text-slate-500"}`}>
              입구 키오스크에서 원생이 뒷번호를 누르면 실시간 출결 피드가 이곳에 순서대로 나타납니다.
            </p>
            <div
              className={`mb-5 mt-3 flex items-center gap-2 rounded-full px-3 py-1.5 ${
                isDark ? "bg-[#1c1f29]" : "bg-blue-50"
              }`}
            >
              <span className={`size-2 animate-pulse rounded-full ${isDark ? "bg-[#b7c4ff]" : "bg-blue-600"}`} />
              <span className={`text-xs font-medium ${isDark ? "text-[#b7c4ff]" : "text-blue-600"}`}>
                실시간 키오스크 대기 중
              </span>
            </div>
            <div className="flex w-full max-w-xs flex-col gap-2.5">
              <button
                type="button"
                onClick={() => searchInputRef.current?.focus()}
                className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold shadow-md transition-transform active:scale-[0.98] ${
                  isDark ? "bg-[#0052ff] text-white" : "bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                <Search className="size-[18px]" />
                원생 직접 출석 체크
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("roster")}
                className={`flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors active:scale-[0.98] ${
                  isDark ? "bg-[#1c1f29] text-white hover:bg-[#262a34]" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <ClipboardList className="size-[18px]" />
                전체 원생 명단 보기
              </button>
            </div>
          </div>
        ) : (
          homePresent.map(({ student: s, checkedInAt }, i) => {
            const isExpanded = expandedStudentId === s.id;
            const checkin = todayCheckins.find((c) => c.studentId === s.id);
            const isFirst = i === 0;
            return (
              <div key={s.id} className="flex flex-col">
                <div
                  className={`group relative flex items-center justify-between rounded-xl px-3.5 py-2.5 transition-all ${
                    isFirst
                      ? isDark
                        ? "bg-[#181b25] shadow-sm"
                        : "border border-blue-200/90 bg-white shadow-[0_1px_3px_rgba(37,99,235,0.06)]"
                      : isDark
                        ? "bg-[#181b25] hover:bg-[#1c1f29]"
                        : "border border-slate-200/80 bg-white hover:border-slate-300"
                  }`}
                >
                  {isFirst && (
                    <div
                      className={`absolute top-2 bottom-2 left-0 w-1 rounded-r-full ${
                        isDark ? "bg-[#0052ff]" : "bg-blue-600"
                      }`}
                    />
                  )}
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`font-mono text-xs font-bold ${
                        isFirst ? (isDark ? "text-[#b7c4ff]" : "text-blue-600") : isDark ? "text-gray-500" : "text-slate-400"
                      }`}
                    >
                      {checkedInAt
                        ? new Date(checkedInAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })
                        : ""}
                    </span>
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className={`truncate text-sm font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
                        {s.name}
                      </span>
                      <span className={`font-mono text-xs ${isDark ? "text-gray-500" : "text-slate-400"}`}>
                        {s.phone_last4}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                        isDark ? "bg-emerald-950/80 text-emerald-400" : "border border-emerald-200/80 bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      출석 완료
                    </span>
                    <button
                      type="button"
                      title="출결 취소"
                      onClick={() => setExpandedStudentId(isExpanded ? null : s.id)}
                      className={`flex items-center justify-center p-1 transition-colors ${
                        isDark ? "text-[#434656] hover:text-rose-400" : "text-slate-300 hover:text-rose-500"
                      }`}
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>
                {isExpanded && (
                  <div
                    className={`mb-1 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-xs ${
                      isDark ? "bg-[#131926]" : "border border-slate-200 bg-slate-50"
                    }`}
                  >
                    <span className={isDark ? "text-gray-400" : "text-slate-500"}>
                      전화번호 {s.phone_full ? formatPhone(s.phone_full) : `···${s.phone_last4}`} · 재원상태{" "}
                      <span className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>
                        {s.status === "paused" ? "휴원" : "재원"}
                      </span>
                    </span>
                    <AlertDialog>
                      <AlertDialogTrigger
                        render={
                          <button
                            disabled={!checkin || cancelingCheckinId === checkin.id}
                            className="font-semibold text-rose-500 hover:underline disabled:opacity-50"
                          >
                            체크인 취소
                          </button>
                        }
                      />
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{s.name} 학생의 체크인을 취소할까요?</AlertDialogTitle>
                          <AlertDialogDescription>
                            오늘 기록된 출석이 삭제돼요. 잘못 눌렸거나 실수로 체크인된 경우에만 취소해주세요.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>닫기</AlertDialogCancel>
                          <AlertDialogAction onClick={() => checkin && cancelCheckin(checkin)}>
                            체크인 취소
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      </>
      )}

      {activeTab === "roster" && (
      <>
      <div className="flex items-center justify-between gap-2 pt-4 pb-2">
        <div className="flex items-baseline gap-1.5">
          <span className={`text-2xl font-extrabold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}>
            전체
          </span>
          <span className={`text-2xl font-extrabold ${isDark ? "text-blue-400" : "text-blue-600"}`}>
            {list.length}
          </span>
          <span className={`text-xs font-medium ${isDark ? "text-gray-400" : "text-slate-500"}`}>명</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className={`flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-bold transition-colors ${
              isDark ? "bg-[#181b25] text-[#c3c5d9] hover:text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <UploadCloud className="size-4" />
            엑셀 등록
          </button>
          <button
            type="button"
            onClick={() => setAddStudentOpen(true)}
            className={`flex h-9 items-center gap-1 rounded-lg px-3.5 text-xs font-bold text-white shadow-md transition-transform active:scale-95 ${
              isDark ? "bg-[#0052ff]" : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            <Plus className="size-[18px]" />
            원생 등록
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div
          className={`relative flex h-10 w-full items-center rounded-lg px-3 shadow-inner ${
            isDark ? "bg-[#181b25]" : "border border-slate-200 bg-white shadow-none"
          }`}
        >
          <Search className={`mr-2 size-[18px] shrink-0 ${isDark ? "text-gray-400" : "text-slate-400"}`} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름 또는 학부모 번호 4자리 검색"
            className={`w-full bg-transparent text-sm outline-none ${
              isDark ? "text-white placeholder:text-gray-500" : "text-slate-900 placeholder:text-slate-400"
            }`}
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
          {(
            [
              { key: "all" as const, label: "전체", count: list.length },
              { key: "active" as const, label: "재원", count: list.filter((s) => s.status === "active").length },
              { key: "paused" as const, label: "휴원", count: list.filter((s) => s.status === "paused").length },
            ]
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setRosterFilter(f.key)}
              className={`h-7 shrink-0 rounded-full px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                rosterFilter === f.key
                  ? isDark
                    ? "bg-[#0052ff] text-white shadow-sm"
                    : "bg-blue-600 text-white shadow-sm"
                  : isDark
                    ? "bg-[#1c1f29] text-[#c3c5d9]"
                    : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              {f.label} {f.count}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`mt-2 flex items-center justify-between px-3 py-1 text-[10px] font-bold tracking-wide uppercase ${
          isDark ? "text-[#8d90a2]" : "text-slate-400"
        }`}
      >
        <span className="w-16">원생명</span>
        <div className="flex flex-1 items-center justify-between px-2">
          <span>급수 / 분반</span>
          <span>학부모 번호</span>
        </div>
        <span className="w-8 text-right">관리</span>
      </div>

      <div className="flex flex-col gap-1 pb-6">
        {rosterRows.length === 0 ? (
          <p className={`py-10 text-center text-sm ${isDark ? "text-gray-500" : "text-slate-400"}`}>
            {query.trim() ? "일치하는 원생이 없어요" : "등록된 원생이 없어요"}
          </p>
        ) : (
          rosterRows.map((s) => {
            const level =
              typeof s.custom_fields?.["급수"] === "string" ? (s.custom_fields["급수"] as string) : null;
            const studentClassName = classes.find((c) => s.classIds.includes(c.id))?.name ?? null;
            return (
              <div
                key={s.id}
                className={`flex h-11 items-center justify-between rounded-lg px-3 transition-colors ${
                  isDark ? "bg-[#181b25] active:bg-[#262a34]" : "border border-slate-200/80 bg-white active:bg-slate-50"
                }`}
              >
                <div className="w-16 shrink-0">
                  <span className={`truncate text-sm font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
                    {s.name}
                  </span>
                </div>
                <div className="flex min-w-0 flex-1 items-center justify-between px-2">
                  <div className="flex items-center gap-1.5 truncate">
                    {level && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${
                          isDark ? "bg-[#31353f] text-[#b7c4ff]" : "bg-blue-50 text-blue-600"
                        }`}
                      >
                        {level}
                      </span>
                    )}
                    <span className={`truncate text-xs ${isDark ? "text-[#c3c5d9]" : "text-slate-500"}`}>
                      {studentClassName ?? "반 미배정"}
                    </span>
                    {s.status === "paused" && (
                      <Badge variant="secondary" className="h-4.5 shrink-0 px-1.5 text-[10px]">
                        휴원
                      </Badge>
                    )}
                  </div>
                  <div
                    className={`flex items-center gap-1 font-mono text-xs ${isDark ? "text-[#c3c5d9]" : "text-slate-500"}`}
                  >
                    <Phone className={`size-3 ${isDark ? "text-[#8d90a2]" : "text-slate-400"}`} />
                    {s.phone_last4}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startEditStudent(s)}
                  className={`flex size-8 shrink-0 items-center justify-end transition-colors ${
                    isDark ? "text-[#8d90a2] hover:text-[#b7c4ff]" : "text-slate-400 hover:text-blue-600"
                  }`}
                >
                  <MoreVertical className="size-[18px]" />
                </button>
              </div>
            );
          })
        )}
      </div>
      </>
      )}

      {activeTab === "settings" && (
      <>
      <div className="flex flex-col gap-4 pt-4 pb-8">
        <div
          className={`flex flex-col gap-3 rounded-xl p-4 shadow-sm ${
            isDark ? "border border-white/[0.06] bg-[#1c1f29]" : "border border-slate-200 bg-white"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Palette className={`size-5 ${isDark ? "text-[#b7c4ff]" : "text-blue-600"}`} />
              <h3 className={`text-[16px] font-bold ${isDark ? "text-white" : "text-slate-900"}`}>화면 모드</h3>
            </div>
            <span className={`text-xs ${isDark ? "text-gray-500" : "text-slate-400"}`}>
              현재 {isDark ? "다크" : "라이트"} 모드
            </span>
          </div>
          <div
            className={`grid grid-cols-2 gap-1 rounded-xl border p-1 ${
              isDark ? "border-white/[0.06] bg-[#0a0e17]" : "border-slate-200 bg-slate-50"
            }`}
          >
            <button
              type="button"
              onClick={() => changeTheme("light")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-all ${
                !isDark
                  ? "bg-blue-600 font-bold text-white shadow-sm"
                  : isDark
                    ? "text-gray-400 hover:text-white"
                    : "text-slate-500"
              }`}
            >
              <Sun className="size-[18px]" />
              라이트 모드
            </button>
            <button
              type="button"
              onClick={() => changeTheme("dark")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-all ${
                isDark ? "bg-[#0052ff] font-bold text-white shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Moon className="size-[18px]" />
              다크 모드
            </button>
          </div>
        </div>

        <div
          className={`flex flex-col gap-3 rounded-xl p-4 shadow-sm ${
            isDark ? "border border-white/[0.06] bg-[#1c1f29]" : "border border-slate-200 bg-white"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Tablet className={`size-5 ${isDark ? "text-[#b7c4ff]" : "text-blue-600"}`} />
              <h3 className={`text-[16px] font-bold ${isDark ? "text-white" : "text-slate-900"}`}>키오스크 출결</h3>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                isDark ? "border border-white/[0.06] bg-[#262a34] text-[#b7c4ff]" : "border border-slate-200 bg-slate-100 text-blue-600"
              }`}
            >
              {checkinMode === "phone_last4" ? "4자리 번호 고정" : "이름 초성 검색"}
            </span>
          </div>
          <p className={`text-sm leading-relaxed ${isDark ? "text-gray-400" : "text-slate-500"}`}>
            태블릿 브라우저에 띄워둘 전용 출결 화면 링크입니다. 뒷자리 4자리로 즉시 체크됩니다.
          </p>
          <button
            type="button"
            onClick={copyLink}
            className={`flex h-11 w-full items-center justify-center gap-2 rounded-lg text-sm font-bold shadow-sm transition-all active:scale-[0.98] ${
              isDark ? "bg-[#0052ff] text-white" : "bg-blue-600 text-white hover:bg-blue-700"
            }`}
          >
            <Copy className="size-[18px]" />
            {copied ? "복사 완료!" : "키오스크 링크 복사"}
          </button>
        </div>

        <div
          className={`flex flex-col gap-2.5 rounded-xl p-4 shadow-sm ${
            isDark ? "border border-white/[0.06] bg-[#1c1f29]" : "border border-slate-200 bg-white"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle className={`size-5 ${isDark ? "text-amber-300" : "text-amber-500"}`} />
              <h3 className={`text-[16px] font-bold ${isDark ? "text-white" : "text-slate-900"}`}>학부모 알림톡</h3>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                isDark
                  ? "border border-emerald-500/30 bg-emerald-950/70 text-emerald-300"
                  : "border border-emerald-200/80 bg-emerald-50 text-emerald-700"
              }`}
            >
              {academy.notifications_enabled ? "연동 중" : "오픈 준비 중"}
            </span>
          </div>
          <div
            className={`flex items-center gap-2.5 rounded-lg p-3 ${
              isDark ? "border border-white/[0.04] bg-[#131926]" : "border border-slate-100 bg-slate-50"
            }`}
          >
            <Zap className={`size-[18px] shrink-0 ${isDark ? "text-amber-300" : "text-amber-500"}`} />
            <span className={`text-sm leading-snug ${isDark ? "text-white" : "text-slate-800"}`}>
              {academy.notifications_enabled
                ? "아이 등·하원 터치 시 1초 만에 학부모 카카오톡 알림이 자동으로 전송돼요"
                : "아이 등·하원 터치 시 1초 만에 학부모 카카오톡 알림 전송 (오픈 준비 중)"}
            </span>
          </div>
        </div>

        <div
          className={`flex flex-col gap-1 rounded-xl p-2 shadow-sm ${
            isDark ? "border border-white/[0.06] bg-[#1c1f29]" : "border border-slate-200 bg-white"
          }`}
        >
          <h3 className={`px-2 pt-1.5 pb-1 text-[13px] font-bold tracking-wide uppercase ${isDark ? "text-gray-500" : "text-slate-400"}`}>
            학원 관리
          </h3>
          {(
            [
              { label: "시간표 관리", icon: GraduationCap, onClick: () => setClassManageOpen(true) },
              { label: "원생 커스텀 필드", icon: Settings2, onClick: () => setFieldManageOpen(true) },
              { label: "키오스크 제어", icon: Tablet, onClick: () => setKioskManageOpen(true) },
              ...(academy.role === "owner" && canManageTeam(academy)
                ? [{ label: "팀원 관리", icon: Users, onClick: () => setTeamManageOpen(true) }]
                : []),
            ]
          ).map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.label}
                type="button"
                onClick={row.onClick}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  isDark ? "text-gray-300 hover:bg-[#262a34] hover:text-white" : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Icon className={`size-[18px] ${isDark ? "text-gray-500" : "text-slate-400"}`} />
                {row.label}
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex flex-col items-center gap-2.5 pt-1 text-center">
          <div className={`flex items-center gap-2 text-sm font-medium ${isDark ? "text-gray-300" : "text-slate-600"}`}>
            <span className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>{academy.name}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={logout}
              className={`text-xs transition-colors ${isDark ? "text-gray-500 hover:text-rose-400" : "text-slate-400 hover:text-rose-500"}`}
            >
              로그아웃
            </button>
            <span className={isDark ? "text-gray-700" : "text-slate-300"}>|</span>
            <a
              href="https://open.kakao.com/o/s3nS4ayg"
              target="_blank"
              rel="noopener noreferrer"
              className={`text-xs underline underline-offset-4 transition-colors ${
                isDark ? "text-gray-500 hover:text-white" : "text-slate-400 hover:text-slate-800"
              }`}
            >
              문의하기
            </a>
          </div>
        </div>
      </div>
      </>
      )}

      <Sheet open={!!activeStudent} onOpenChange={(open) => !open && setActiveStudent(null)}>
        <SheetContent
          side="bottom"
          className={`mx-auto max-w-lg rounded-t-2xl ${
            isDark ? "border-[#293244] bg-[#131823] text-white" : "border-slate-200 bg-white text-slate-900"
          }`}
        >
          <SheetHeader className="text-left">
            <SheetTitle className={`text-xl font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
              원생 정보 수정
            </SheetTitle>
            {activeStudent && (
              <span
                className={`inline-flex w-fit items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-sm font-semibold ${
                  isDark ? "border-blue-500/20 bg-blue-500/10 text-blue-400" : "border-blue-100 bg-blue-50 text-blue-700"
                }`}
              >
                {activeStudent.name}
                {(editClassId || editLevel) &&
                  ` (${[classes.find((c) => c.id === editClassId)?.name, editLevel].filter(Boolean).join(" · ")})`}
              </span>
            )}
          </SheetHeader>
          {activeStudent && (
            <div className="flex flex-col gap-4 px-4 pb-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label className={`text-sm font-medium ${isDark ? "text-[#c3c5d9]" : "text-slate-700"}`}>
                    학부모 전화번호
                  </Label>
                  <span className={`text-xs font-medium ${isDark ? "text-blue-400" : "text-blue-600"}`}>
                    키오스크 번호 자동 연동
                  </span>
                </div>
                <Input
                  value={editPhone}
                  onChange={(e) => setEditPhone(formatPhone(e.target.value))}
                  placeholder="010-0000-0000"
                  className={
                    isDark
                      ? "border-[#333b4e] bg-[#0d111a] text-white placeholder:text-[#8d90a2]"
                      : "border-slate-200 bg-slate-100 text-slate-900 placeholder:text-slate-400"
                  }
                />
                {editError && (
                  <p className="text-xs text-rose-500">전화번호(4자리 이상)를 확인해주세요</p>
                )}
                <p className={`pl-0.5 text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-400"}`}>
                  뒷 4자리가 키오스크 출석 번호로 자동 연동됩니다.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label className={`text-sm font-medium ${isDark ? "text-[#c3c5d9]" : "text-slate-700"}`}>
                    반 / 클래스
                  </Label>
                  <Select
                    value={editClassId || "none"}
                    onValueChange={(v) => setEditClassId(v === "none" ? "" : (v as string))}
                  >
                    <SelectTrigger
                      className={`w-full ${
                        isDark ? "border-[#333b4e] bg-[#0d111a] text-white" : "border-slate-200 bg-slate-100 text-slate-900"
                      }`}
                    >
                      <SelectValue placeholder="미배정">
                        {editClassId ? classes.find((c) => c.id === editClassId)?.name : "미배정"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">미배정</SelectItem>
                      {classes.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label className={`text-sm font-medium ${isDark ? "text-[#c3c5d9]" : "text-slate-700"}`}>
                    레벨 / 급수
                  </Label>
                  <Select
                    value={editLevel || "none"}
                    onValueChange={(v) => setEditLevel(v === "none" ? "" : (v as string))}
                  >
                    <SelectTrigger
                      className={`w-full ${
                        isDark ? "border-[#333b4e] bg-[#0d111a] text-white" : "border-slate-200 bg-slate-100 text-slate-900"
                      }`}
                    >
                      <SelectValue placeholder="미지정">{editLevel || "미지정"}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">미지정</SelectItem>
                      {(fieldDefs.find((f) => f.key === "급수")?.options ?? []).map((o) => (
                        <SelectItem key={o} value={o}>
                          {o}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {canUseAiFeedback(academy) && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => activeStudent && openComposer(activeStudent, "regular_feedback")}
                  className={
                    isDark
                      ? "justify-start gap-1.5 text-[#b7c4ff] hover:bg-[#1c2333] hover:text-white"
                      : "justify-start gap-1.5 text-blue-600 hover:bg-blue-50"
                  }
                >
                  <Sparkles className="size-4" />
                  메시지 작성
                </Button>
              )}

              <Button
                onClick={saveStudentEdit}
                disabled={editSaving}
                className={`h-12 rounded-xl text-base font-bold text-white shadow-lg ${
                  isDark ? "bg-[#0052ff] shadow-blue-600/30 hover:bg-blue-600" : "bg-blue-600 shadow-blue-600/20 hover:bg-blue-700"
                }`}
              >
                <Check className="size-5" />
                수정 완료
              </Button>

              <AlertDialog>
                <AlertDialogTrigger
                  render={
                    <button
                      type="button"
                      className="flex flex-col items-center justify-center gap-1 py-1 text-center"
                    >
                      <span className="flex items-center gap-1.5 text-sm font-medium text-rose-500 hover:text-rose-400">
                        <Trash2 className="size-4" />
                        원생 퇴원 처리
                      </span>
                      <span className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-400"}`}>
                        퇴원 시 출석 명단 및 키오스크에서 제외됩니다.
                      </span>
                    </button>
                  }
                />
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{activeStudent.name} 원생을 퇴원 처리할까요?</AlertDialogTitle>
                    <AlertDialogDescription>
                      명단에서 사라지고 태블릿에서 체크인할 수 없게 돼요. 출결 기록은 그대로 보관돼요.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>취소</AlertDialogCancel>
                    <AlertDialogAction onClick={withdrawStudent} disabled={statusSaving}>
                      퇴원 처리
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}
        </SheetContent>
      </Sheet>


      <Sheet open={teamManageOpen} onOpenChange={setTeamManageOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>팀원 관리</SheetTitle>
            <SheetDescription>
              구글 계정을 등록해두면 그 계정으로 로그인했을 때 자동으로 연결돼요
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-3 px-4 pb-4">
            <div className="flex gap-2">
              <Input
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="부원장님 구글 이메일"
                className="flex-1"
              />
              <Button
                onClick={inviteMember}
                disabled={inviting}
                className="shrink-0 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                초대하기
              </Button>
            </div>
            {inviteError && (
              <p className="text-xs text-destructive">
                올바른 이메일을 입력해주세요 (이미 등록된 이메일일 수도 있어요)
              </p>
            )}
            <div className="flex flex-col divide-y divide-border/60 rounded-2xl bg-muted/30">
              {members.map((m) => (
                <div key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {m.email}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {m.role === "owner"
                        ? "원장"
                        : m.joined_at
                          ? "스태프"
                          : "초대됨 (로그인 대기중)"}
                    </p>
                  </div>
                  {m.role === "staff" && (
                    <AlertDialog>
                      <AlertDialogTrigger
                        render={
                          <Button variant="ghost" size="icon-sm">
                            <X className="size-3.5 text-muted-foreground" />
                          </Button>
                        }
                      />
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{m.email}님을 삭제할까요?</AlertDialogTitle>
                          <AlertDialogDescription>
                            더 이상 관리자 페이지에 접근할 수 없게 돼요.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>취소</AlertDialogCancel>
                          <AlertDialogAction onClick={() => removeMember(m.id)}>
                            삭제
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              ))}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={kioskManageOpen} onOpenChange={setKioskManageOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>키오스크 제어</SheetTitle>
            <SheetDescription>태블릿 브라우저에 이 주소를 띄워두세요</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-3 px-4 pb-4">
            <div className="flex items-center gap-2 rounded-xl bg-muted p-2 pl-3">
              <a
                href={kioskUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 truncate font-mono text-xs text-foreground hover:underline"
              >
                {kioskUrl}
              </a>
              <Button onClick={copyLink} size="icon-sm" variant="secondary" className="shrink-0">
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              </Button>
            </div>
            <div className="flex flex-col gap-2 rounded-xl bg-muted p-2">
              <div className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
                <Hash className="size-3.5 text-primary" />
                체크인 인증 방식
              </div>
              <div className="flex gap-1.5">
                {(
                  [
                    { mode: "phone_last4" as const, title: "전화번호 뒷 4자리" },
                    { mode: "chosung" as const, title: "이름 초성" },
                  ]
                ).map((opt) => {
                  const selected = checkinMode === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      onClick={() => changeCheckinMode(opt.mode)}
                      disabled={modeSaving}
                      className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
                        selected
                          ? "bg-card text-primary shadow-sm ring-1 ring-border/50"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.title}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={fieldManageOpen} onOpenChange={setFieldManageOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>추가 정보 필드 관리</SheetTitle>
            <SheetDescription>
              학원에 필요한 항목(급수, 픽업여부 등)을 직접 만들어 쓰세요.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            <div className="flex flex-col divide-y divide-border/60 rounded-2xl bg-muted/30">
              {fieldDefs.length === 0 && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  아직 만든 필드가 없어요
                </p>
              )}
              {fieldDefs.map((f) => (
                <div key={f.id} className="flex flex-col gap-2 px-3 py-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-foreground">{f.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {f.field_type === "text"
                          ? "텍스트"
                          : f.field_type === "select"
                            ? `선택목록 (${(f.options ?? []).join(", ")})`
                            : "체크박스"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {f.field_type === "select" && editingFieldId !== f.id && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => {
                              setFieldAssignOpenId((prev) => (prev === f.id ? null : f.id));
                              setAssigningFieldKey(null);
                              setAssigningValue(null);
                            }}
                          >
                            <Users className="size-3.5 text-muted-foreground" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => startEditFieldOptions(f)}
                          >
                            <Pencil className="size-3.5 text-muted-foreground" />
                          </Button>
                        </>
                      )}
                      <Button variant="ghost" size="icon-sm" onClick={() => deleteFieldDef(f.id)}>
                        <Trash2 className="size-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                  {editingFieldId === f.id && (
                    <div className="flex flex-col gap-1.5">
                      <Input
                        value={editingFieldOptions}
                        onChange={(e) => setEditingFieldOptions(e.target.value)}
                        placeholder="선택지를 쉼표로 구분 (예: 초급,중급,고급)"
                      />
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditingFieldId(null)}
                        >
                          취소
                        </Button>
                        <Button
                          size="sm"
                          disabled={fieldOptionsSaving || !editingFieldOptions.trim()}
                          onClick={() => saveFieldOptions(f.id)}
                        >
                          저장
                        </Button>
                      </div>
                    </div>
                  )}
                  {fieldAssignOpenId === f.id && (
                    <div className="flex flex-col gap-2 rounded-xl bg-background p-2.5">
                      <p className="text-xs text-muted-foreground">
                        값을 고르면 그 값을 가질 학생을 다중 선택할 수 있어요
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(f.options ?? []).map((opt) => {
                          const active = assigningFieldKey === f.key && assigningValue === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => openValueAssign(f.key, opt)}
                              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                                active
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-muted text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {assigningFieldKey === f.key && assigningValue && (
                        <div className="flex flex-col gap-2 rounded-xl border border-border/60 p-2">
                          <p className="text-xs font-semibold text-foreground">
                            &ldquo;{assigningValue}&rdquo; 학생 선택 ({assigningStudentIds.length}명)
                          </p>
                          <Input
                            value={assignFieldQuery}
                            onChange={(e) => setAssignFieldQuery(e.target.value)}
                            placeholder="이름으로 검색"
                            className="h-8 text-xs"
                          />
                          <ScrollArea className="h-48 pr-2">
                            <div className="flex flex-col gap-0.5">
                              {list
                                .filter((s) => s.name.includes(assignFieldQuery))
                                .map((s) => {
                                  const currentValue = s.custom_fields?.[f.key];
                                  return (
                                    <label
                                      key={s.id}
                                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-muted/60"
                                    >
                                      <Checkbox
                                        checked={assigningStudentIds.includes(s.id)}
                                        onCheckedChange={() => toggleAssigningStudent(s.id)}
                                      />
                                      <span className="flex-1 truncate text-foreground">
                                        {s.name}
                                      </span>
                                      {currentValue !== undefined &&
                                        currentValue !== assigningValue &&
                                        currentValue !== "" && (
                                          <span className="shrink-0 text-[10px] text-muted-foreground">
                                            현재: {String(currentValue)}
                                          </span>
                                        )}
                                    </label>
                                  );
                                })}
                            </div>
                          </ScrollArea>
                          <Button
                            size="sm"
                            onClick={saveValueAssign}
                            disabled={assignFieldSaving}
                            className="self-end"
                          >
                            저장
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <Separator />

            <div className="flex flex-col gap-2">
              <Label>새 필드 추가</Label>
              <Input
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                placeholder="필드명 (예: 급수)"
              />
              <div className="flex items-center gap-0.5 self-start rounded-full bg-muted/60 p-1">
                {(
                  [
                    { key: "text" as const, label: "텍스트" },
                    { key: "select" as const, label: "선택목록" },
                    { key: "checkbox" as const, label: "체크박스" },
                  ]
                ).map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setNewFieldType(t.key)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                      newFieldType === t.key
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {newFieldType === "select" && (
                <Input
                  value={newFieldOptions}
                  onChange={(e) => setNewFieldOptions(e.target.value)}
                  placeholder="선택지를 쉼표로 구분 (예: 초급,중급,고급)"
                />
              )}
              <Button
                onClick={addFieldDef}
                disabled={fieldSaving || !newFieldLabel.trim()}
                className="self-end"
              >
                추가
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={classManageOpen} onOpenChange={setClassManageOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>반 · 강사 관리</SheetTitle>
            <SheetDescription>반을 만들고 담당 강사를 배정하세요.</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            <div className="flex flex-col gap-2">
              <Label>강사</Label>
              <div className="flex flex-col divide-y divide-border/60 rounded-2xl bg-muted/30">
                {teachers.length === 0 && (
                  <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                    등록된 강사가 없어요
                  </p>
                )}
                {teachers.map((t) => {
                  const count = classes.filter((c) => c.teacherIds.includes(t.id)).length;
                  return (
                    <div key={t.id} className="flex flex-col">
                      <div className="flex items-center justify-between px-3 py-2">
                        <button
                          type="button"
                          onClick={() => openTeacherAssign(t.id)}
                          className="flex flex-1 items-center gap-2 text-left"
                        >
                          <span className="text-sm text-foreground">{t.name}</span>
                          <span className="text-xs text-muted-foreground">
                            담당 {count}개 반
                          </span>
                        </button>
                        <Button variant="ghost" size="icon-sm" onClick={() => deleteTeacher(t.id)}>
                          <X className="size-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                      {assigningTeacherId === t.id && (
                        <div className="flex flex-col gap-2 bg-muted/50 px-3 py-3">
                          <p className="text-xs text-muted-foreground">
                            {t.name} 강사가 담당할 반을 선택하세요
                          </p>
                          {classes.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              먼저 아래에서 반을 추가해주세요
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {classes.map((c) => {
                                const selected = assigningClassIds.includes(c.id);
                                return (
                                  <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => toggleAssigningClass(c.id)}
                                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                                      selected
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-background text-muted-foreground hover:text-foreground"
                                    }`}
                                  >
                                    {c.name}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <Button
                            size="sm"
                            onClick={saveTeacherAssign}
                            disabled={assignSaving}
                            className="self-end"
                          >
                            저장
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Input
                  value={newTeacherName}
                  onChange={(e) => setNewTeacherName(e.target.value)}
                  placeholder="강사 이름"
                  className="flex-1"
                />
                <Button
                  onClick={addTeacher}
                  disabled={classFormSaving || !newTeacherName.trim()}
                >
                  추가
                </Button>
              </div>
            </div>

            <Separator />

            <div className="flex flex-col gap-2">
              <Label>반</Label>
              {classes.length > 1 && (
                <p className="text-xs text-muted-foreground">
                  왼쪽의 ⠿ 아이콘을 드래그하면 순서를 바꿀 수 있어요
                </p>
              )}
              <div className="flex flex-col divide-y divide-border/60 rounded-2xl bg-muted/30">
                {classes.length === 0 && (
                  <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                    등록된 반이 없어요
                  </p>
                )}
                {classes.map((c, i) => (
                  <div
                    key={c.id}
                    draggable
                    onDragStart={() => setDraggingClassIndex(i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggingClassIndex !== null) reorderClasses(draggingClassIndex, i);
                      setDraggingClassIndex(null);
                    }}
                    onDragEnd={() => setDraggingClassIndex(null)}
                    className={`flex items-center justify-between px-3 py-2 transition-opacity ${
                      draggingClassIndex === i ? "opacity-40" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="size-4 shrink-0 cursor-grab text-muted-foreground/50 active:cursor-grabbing" />
                      <div>
                        <p className="text-sm text-foreground">{c.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.teacherNames.length > 0
                            ? c.teacherNames.join(", ")
                            : "담당 강사 미배정"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <Button variant="ghost" size="icon-sm" onClick={() => deleteClass(c.id)}>
                        <X className="size-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <Input
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="반 이름 (예: 중등부 A반)"
              />
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs text-muted-foreground">
                  담당 강사 (여러 명 선택 가능)
                </Label>
                {teachers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    먼저 위에서 강사를 등록해주세요
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {teachers.map((t) => {
                      const selected = newClassTeacherIds.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleNewClassTeacher(t.id)}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                            selected
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <Button
                onClick={addClass}
                disabled={classFormSaving || !newClassName.trim()}
                className="self-end"
              >
                추가
              </Button>

              <button
                type="button"
                onClick={() => setBulkClassOpen((v) => !v)}
                className="self-start text-xs font-semibold text-primary hover:underline"
              >
                {bulkClassOpen ? "여러 개 한번에 추가 닫기" : "반이 많나요? 여러 개 한번에 추가하기"}
              </button>

              {bulkClassOpen && (
                <div className="flex flex-col gap-2 rounded-2xl bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">
                    한 줄에 반 하나씩, 반이름과 담당 강사를 쉼표로 구분해서
                    적어주세요 (엑셀에서 복사해온 경우 탭으로 구분돼 있어도 돼요).
                    쉼표 앞뒤에 띄어쓰기가 있어도 없어도 상관없어요. 강사 이름은
                    위에 등록된 이름과 똑같아야 매칭돼요.
                    <br />
                    같은 요일에 시간대별로 반이 이어질 땐 <b>월2~월6</b> 처럼 쓰면
                    월요일 2시~6시 반이 한 번에 만들어져요.
                  </p>
                  <textarea
                    value={bulkClassText}
                    onChange={(e) => setBulkClassText(e.target.value)}
                    placeholder={"월2~월6, 홍길동, 김민수\n중등부 A반, 이영희"}
                    rows={5}
                    className="rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring"
                  />
                  {bulkClassResult && (
                    <p className="text-xs text-muted-foreground">{bulkClassResult}</p>
                  )}
                  <Button
                    size="sm"
                    onClick={addClassesBulk}
                    disabled={bulkClassSaving || !bulkClassText.trim()}
                    className="self-end"
                  >
                    {bulkClassSaving ? "추가 중..." : "일괄 추가"}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </SheetContent>
      </Sheet>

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
                onChange={(e) => setPhone(formatPhone(e.target.value))}
                placeholder="전화번호"
              />
            </div>
            <Button
              onClick={addStudent}
              disabled={!name.trim() || phone.replace(/\D/g, "").length < 4}
              className="mt-1 h-11 rounded-full bg-blue-600 text-white hover:bg-blue-600/90"
            >
              <Plus className="size-4" />
              추가
            </Button>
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

            {uploadFileName && uploadResult && (
              <>
                <p className="text-sm text-foreground">{uploadResult}</p>
                <Button
                  onClick={() => {
                    setUploadOpen(false);
                    resetUploadState();
                  }}
                  className="h-11 rounded-full"
                >
                  닫기
                </Button>
              </>
            )}

            {uploadFileName && !uploadResult && (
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
                        <SelectValue>{uploadHeaders[uploadNameCol]}</SelectValue>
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
                        <SelectValue>{uploadHeaders[uploadPhoneCol]}</SelectValue>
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

                {uploadHeaders.length > 2 && (
                  <div className="flex flex-col gap-2">
                    <Label className="text-xs text-muted-foreground">
                      나머지 컬럼도 매칭할 수 있어요 (급수·픽업여부·반 배정 등)
                    </Label>
                    <div className="flex flex-col gap-1.5">
                      {uploadHeaders.map((h, i) => {
                        if (i === uploadNameCol || i === uploadPhoneCol) return null;
                        return (
                          <div key={i} className="flex items-center gap-2">
                            <span className="w-24 shrink-0 truncate text-xs text-muted-foreground">
                              {h}
                            </span>
                            <Select
                              value={uploadColumnTargets[i] ?? "skip"}
                              onValueChange={(v) =>
                                setUploadColumnTargets((prev) => ({ ...prev, [i]: v ?? "skip" }))
                              }
                            >
                              <SelectTrigger className="h-8 flex-1 text-xs">
                                <SelectValue>
                                  {columnTargetLabel(uploadColumnTargets[i] ?? "skip")}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="skip" label="사용 안 함">
                                  사용 안 함
                                </SelectItem>
                                <SelectItem value="status" label="재원 상태 (재원/휴원)">
                                  재원 상태 (재원/휴원)
                                </SelectItem>
                                <SelectItem value="class" label="반 배정">
                                  반 배정
                                </SelectItem>
                                {fieldDefs.map((f) => (
                                  <SelectItem key={f.id} value={f.key} label={`${f.label} (기존 필드)`}>
                                    {f.label} (기존 필드)
                                  </SelectItem>
                                ))}
                                <SelectItem value="__new__" label={`새 커스텀 필드로 추가 ("${h}")`}>
                                  새 커스텀 필드로 추가 (&ldquo;{h}&rdquo;)
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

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
                    className="h-11 flex-1 rounded-full bg-blue-600 text-white hover:bg-blue-600/90"
                  >
                    {uploading ? "추가하는 중..." : "추가하기"}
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

      <Sheet
        open={composerOpen}
        onOpenChange={(open) => {
          setComposerOpen(open);
          if (!open) {
            setComposerStudent(null);
            setComposerInsight(null);
            setComposerDraft("");
            setComposerKeyword("");
            setComposerError(null);
          }
        }}
      >
        <SheetContent>
          <SheetHeader className="pr-10">
            <SheetTitle>{composerStudent?.name} 학부모님께 메시지</SheetTitle>
            <SheetDescription>
              AI가 초안을 만들어드려요. 보내기 전에 자유롭게 수정하세요.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-3 px-4 pb-4">
            <Button
              type="button"
              onClick={resetDraft}
              variant="outline"
              size="sm"
              className="w-fit gap-1.5"
            >
              <RotateCcw className="size-3.5" />
              메모·초안 초기화
            </Button>

            <div className="flex flex-col gap-1.5">
              <Label>템플릿</Label>
              <div className="grid grid-cols-2 gap-2">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => {
                      setComposerTemplate(t.key);
                      setComposerDraft("");
                      if (composerStudent) {
                        scheduleDraftSave(composerStudent.id, {
                          template: t.key,
                          message: "",
                        });
                      }
                    }}
                    className={`rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                      composerTemplate === t.key
                        ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:ring-blue-900"
                        : "bg-muted/50 text-foreground hover:bg-muted"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>
                {composerTemplate === "special_day"
                  ? "무슨 특별한 날인가요?"
                  : composerTemplate === "regular_feedback"
                    ? "최근 학생 근황 메모"
                    : "메모 (선택)"}
              </Label>
              <textarea
                value={composerKeyword}
                onChange={(e) => {
                  setComposerKeyword(e.target.value);
                  if (composerStudent) {
                    scheduleDraftSave(composerStudent.id, { keyword: e.target.value });
                  }
                }}
                placeholder={
                  composerTemplate === "special_day"
                    ? "예: 생일, 대회 출전"
                    : composerTemplate === "regular_feedback"
                      ? "예: 이단줄넘기 기술을 연습 중이에요"
                      : "짧게 메모를 남겨보세요"
                }
                rows={2}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
              {composerError && (
                <p className="text-xs text-destructive">
                  {composerError === "validation"
                    ? "메모를 입력해주세요"
                    : "일시적인 오류예요. 잠시 후 다시 시도해주세요"}
                </p>
              )}
            </div>

            <Button
              onClick={generateDraft}
              disabled={composerGenerating}
              variant="outline"
              className="gap-1.5"
            >
              <Sparkles className="size-3.5" />
              {composerGenerating
                ? "만드는 중..."
                : composerDraft
                  ? "다시 만들기"
                  : "AI로 초안 만들기"}
            </Button>

            {composerDraft && (
              <div className="flex flex-col gap-2">
                <Label>메시지 초안</Label>
                <textarea
                  value={composerDraft}
                  onChange={(e) => {
                    setComposerDraft(e.target.value);
                    if (composerStudent) {
                      scheduleDraftSave(composerStudent.id, { message: e.target.value });
                    }
                  }}
                  rows={5}
                  className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
                <div className="flex gap-2">
                  <Button
                    onClick={copyDraft}
                    variant="outline"
                    className="h-11 flex-1 gap-1.5 rounded-full"
                  >
                    {composerCopied ? (
                      <Check className="size-4" />
                    ) : (
                      <Copy className="size-4" />
                    )}
                    복사하기
                  </Button>
                  <a
                    href={
                      composerStudent?.phone_full
                        ? `sms:${composerStudent.phone_full}?body=${encodeURIComponent(composerDraft)}`
                        : undefined
                    }
                    onClick={() => composerStudent?.phone_full && markSent()}
                    className={buttonVariants({
                      className: `h-11 flex-1 gap-1.5 rounded-full bg-blue-600 text-white hover:bg-blue-600/90 ${
                        composerStudent?.phone_full ? "" : "pointer-events-none opacity-50"
                      }`,
                    })}
                  >
                    문자 보내기
                  </a>
                </div>
                {!composerStudent?.phone_full && (
                  <p className="text-xs text-muted-foreground">
                    등록된 전화번호가 없어 복사만 가능해요
                  </p>
                )}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={styleSheetOpen} onOpenChange={setStyleSheetOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>AI 피드백 스타일</SheetTitle>
            <SheetDescription>
              실제로 보냈던 문자 예시를 넣으면 우리 학원만의 말투를 학습해요.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-3 px-4 pb-4">
            {manualPromptEditing ? (
              <>
                <p className="text-xs text-muted-foreground">
                  완성된 프롬프트를 직접 붙여넣거나 수정하세요.
                </p>
                <textarea
                  value={manualPromptDraft}
                  onChange={(e) => setManualPromptDraft(e.target.value)}
                  rows={14}
                  className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
                <div className="flex gap-2">
                  <Button
                    onClick={() => setManualPromptEditing(false)}
                    variant="ghost"
                    className="h-11 flex-1 rounded-full text-muted-foreground"
                  >
                    취소
                  </Button>
                  <Button
                    onClick={saveManualPrompt}
                    disabled={savingManualPrompt || !manualPromptDraft.trim()}
                    className="h-11 flex-1 rounded-full bg-blue-600 text-white hover:bg-blue-600/90"
                  >
                    저장
                  </Button>
                </div>
              </>
            ) : !styleEditing && academyPromptTemplate ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label>학습된 스타일</Label>
                  <p className="rounded-2xl bg-muted/50 p-3 text-xs text-muted-foreground">
                    {academyPromptTemplate}
                  </p>
                </div>
                {academyExampleMessages && (
                  <div className="flex flex-col gap-1.5">
                    <Label>사용된 예시</Label>
                    <div className="flex flex-col gap-2">
                      {academyExampleMessages.split("\n---\n").map((ex, i) => (
                        <p
                          key={i}
                          className="rounded-2xl bg-muted/30 p-3 text-xs text-foreground"
                        >
                          {ex}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
                <Button
                  onClick={() => {
                    setManualPromptDraft(academyPromptTemplate ?? "");
                    setManualPromptEditing(true);
                  }}
                  variant="outline"
                  className="h-11 rounded-full"
                >
                  직접 수정하기
                </Button>
                <div className="flex gap-2">
                  <Button
                    onClick={() => {
                      setStyleEditing(true);
                      setStyleExamplesInput("");
                    }}
                    variant="outline"
                    className="h-11 flex-1 rounded-full"
                  >
                    예시 다시 입력하기
                  </Button>
                  <Button
                    onClick={resetStyle}
                    disabled={styleResetting}
                    variant="ghost"
                    className="h-11 flex-1 rounded-full text-muted-foreground"
                  >
                    기본값으로 되돌리기
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">
                  학부모께 실제로 보냈던 문자 예시를 2개 이상, 빈 줄로 구분해서
                  붙여넣어 주세요.
                </p>
                <textarea
                  value={styleExamplesInput}
                  onChange={(e) => setStyleExamplesInput(e.target.value)}
                  placeholder={"예시 1 붙여넣기\n\n예시 2 붙여넣기"}
                  rows={10}
                  className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
                {styleError && (
                  <p className="text-xs text-destructive">
                    예시를 2개 이상 입력해주세요
                  </p>
                )}
                <Button
                  onClick={learnStyle}
                  disabled={styleGenerating}
                  className="h-11 rounded-full bg-blue-600 text-white hover:bg-blue-600/90"
                >
                  <Sparkles className="size-4" />
                  {styleGenerating ? "학습 중..." : "학습하기"}
                </Button>
                <Button
                  onClick={() => {
                    setManualPromptDraft("");
                    setManualPromptEditing(true);
                  }}
                  variant="ghost"
                  className="h-11 rounded-full text-muted-foreground"
                >
                  완성된 프롬프트 직접 입력하기
                </Button>
                {academyPromptTemplate && (
                  <Button
                    onClick={() => setStyleEditing(false)}
                    variant="ghost"
                    className="h-11 rounded-full text-muted-foreground"
                  >
                    취소
                  </Button>
                )}
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
      </main>

      <nav
        className={`fixed inset-x-0 bottom-0 z-30 pb-safe backdrop-blur-md ${
          isDark ? "border-t border-white/[0.06] bg-[#0b0f17]/95" : "border-t border-slate-200/90 bg-white/95"
        }`}
      >
        <div className="flex h-16 items-center justify-around px-4">
          {(
            [
              { key: "home" as const, label: "실시간 출결", icon: Zap },
              { key: "roster" as const, label: "원생 관리", icon: Users },
              { key: "settings" as const, label: "설정", icon: Settings2 },
            ]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex min-w-[56px] flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? isDark
                      ? "text-blue-400"
                      : "text-blue-600"
                    : isDark
                      ? "text-gray-500 hover:text-gray-300"
                      : "text-slate-400 hover:text-slate-700"
                }`}
              >
                <Icon className="size-[22px]" />
                <span className={`text-[11px] ${active ? "font-bold" : "font-medium"}`}>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
