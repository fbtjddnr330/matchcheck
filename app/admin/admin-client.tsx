"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Download,
  GripVertical,
  ExternalLink,
  GraduationCap,
  Hash,
  LogOut,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Tablet,
  Trash2,
  UploadCloud,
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
import {
  Tabs,
  TabsContent,
  TabsIndicator,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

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
type StudentNote = {
  id: string;
  category: "internal" | "parent";
  author_email: string | null;
  content: string;
  created_at: string;
};
type Absence = {
  id: string;
  date: string;
  reason: string | null;
  makeup_date: string | null;
  makeup_completed: boolean;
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

const AVATAR_COLORS = [
  "bg-indigo-500",
  "bg-rose-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-sky-500",
  "bg-violet-500",
];

const CLASS_BADGE_COLORS = [
  "border border-indigo-100 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-400",
  "border border-purple-100 bg-purple-50 text-purple-700 dark:border-purple-900 dark:bg-purple-950 dark:text-purple-400",
  "border border-sky-100 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-400",
  "border border-teal-100 bg-teal-50 text-teal-700 dark:border-teal-900 dark:bg-teal-950 dark:text-teal-400",
  "border border-amber-100 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-400",
  "border border-rose-100 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-400",
];

function hashToIndex(id: string, mod: number) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash % mod;
}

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
  weekdayStats,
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
  };
  students: Student[];
  checkedInTodayIds: string[];
  todayCheckins: Checkin[];
  insights: Insight[];
  teamMembers: TeamMember[];
  feedbackSentIds: string[];
  weekdayStats: { label: string; avg: number }[];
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
  const [uploadColumnTargets, setUploadColumnTargets] = useState<Record<number, string>>({});
  const [uploadResult, setUploadResult] = useState<string | null>(null);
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
  const [detailTab, setDetailTab] = useState("info");

  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [fieldDefs, setFieldDefs] = useState<FieldDef[]>([]);
  const [notesByStudentId, setNotesByStudentId] = useState<
    Record<string, StudentNote[]>
  >({});
  const [absencesByStudentId, setAbsencesByStudentId] = useState<
    Record<string, Absence[]>
  >({});

  const [classSaving, setClassSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [customFieldsDraft, setCustomFieldsDraft] = useState<
    Record<string, string | boolean>
  >({});
  const [customFieldsSaving, setCustomFieldsSaving] = useState(false);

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

  const [newNoteCategory, setNewNoteCategory] = useState<"internal" | "parent">("internal");
  const [newNoteContent, setNewNoteContent] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);

  const [absenceDate, setAbsenceDate] = useState("");
  const [absenceReason, setAbsenceReason] = useState("");
  const [absenceMakeupDate, setAbsenceMakeupDate] = useState("");
  const [absenceSaving, setAbsenceSaving] = useState(false);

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
  const rosterRef = useRef<HTMLDivElement | null>(null);
  const insightsRef = useRef<HTMLDivElement | null>(null);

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

  async function exportRoster() {
    const XLSX = await import("xlsx");
    const headers = [
      "이름",
      "전화번호",
      "반",
      "재원 상태",
      ...fieldDefs.map((f) => f.label),
      "오늘 출석",
    ];
    const rows = list.map((s) => {
      const studentClasses = classes.filter((c) => s.classIds.includes(c.id));
      const fieldValues = fieldDefs.map((f) => {
        const v = s.custom_fields?.[f.key];
        if (f.field_type === "checkbox") return v ? "O" : "";
        return (v as string) ?? "";
      });
      return [
        s.name,
        s.phone_full ? formatPhone(s.phone_full) : `···${s.phone_last4}`,
        studentClasses.map((c) => c.name).join(", "),
        s.status === "paused" ? "휴원" : "재원",
        ...fieldValues,
        checkedToday.has(s.id) ? "출석" : "미출석",
      ];
    });
    const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "원생명단");
    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `${academy.name}_원생명단_${today}.xlsx`);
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

  async function loadNotes(studentId: string) {
    const res = await fetch(`/api/admin/students/${studentId}/notes`);
    const data = await res.json();
    if (data.status === "ok") {
      setNotesByStudentId((prev) => ({ ...prev, [studentId]: data.notes }));
    }
  }

  async function loadAbsences(studentId: string) {
    const res = await fetch(`/api/admin/absences?studentId=${studentId}`);
    const data = await res.json();
    if (data.status === "ok") {
      setAbsencesByStudentId((prev) => ({ ...prev, [studentId]: data.absences }));
    }
  }

  async function openHistory(student: Student) {
    setActiveStudent(student);
    setIsEditing(false);
    setEditError(false);
    setDetailTab("info");
    setCustomFieldsDraft(student.custom_fields ?? {});
    setAbsenceDate("");
    setAbsenceReason("");
    setAbsenceMakeupDate("");
    if (!notesByStudentId[student.id]) loadNotes(student.id);
    if (!absencesByStudentId[student.id]) loadAbsences(student.id);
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

  useEffect(() => {
    if (!activeStudent && list.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      openHistory(list[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list]);

  const activeHistory = activeStudent ? history[activeStudent.id] : null;
  const activeNotes = activeStudent ? notesByStudentId[activeStudent.id] ?? [] : [];
  const activeAbsences = activeStudent ? absencesByStudentId[activeStudent.id] ?? [] : [];
  const activeClasses = activeStudent
    ? classes.filter((c) => activeStudent.classIds.includes(c.id))
    : [];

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

  async function changeStatus(status: "active" | "paused" | "withdrawn") {
    if (!activeStudent) return;
    setStatusSaving(true);
    try {
      const res = await fetch(`/api/admin/students/${activeStudent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: activeStudent.name,
          phone: activeStudent.phone_full ?? "",
          status,
        }),
      });
      const data = await res.json();
      if (data.status !== "ok") return;
      if (status === "withdrawn") {
        setList((prev) => prev.filter((s) => s.id !== activeStudent.id));
        setActiveStudent(null);
        return;
      }
      const updated = { ...activeStudent, status };
      setList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setActiveStudent(updated);
    } finally {
      setStatusSaving(false);
    }
  }

  async function toggleStudentClass(classId: string) {
    if (!activeStudent) return;
    const newClassIds = activeStudent.classIds.includes(classId)
      ? activeStudent.classIds.filter((id) => id !== classId)
      : [...activeStudent.classIds, classId];
    setClassSaving(true);
    try {
      const res = await fetch(`/api/admin/students/${activeStudent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: activeStudent.name,
          phone: activeStudent.phone_full ?? "",
          classIds: newClassIds,
        }),
      });
      const data = await res.json();
      if (data.status !== "ok") return;
      const updated = { ...activeStudent, classIds: newClassIds };
      setList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setActiveStudent(updated);
    } finally {
      setClassSaving(false);
    }
  }

  async function saveCustomFields() {
    if (!activeStudent) return;
    setCustomFieldsSaving(true);
    try {
      const res = await fetch(`/api/admin/students/${activeStudent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: activeStudent.name,
          phone: activeStudent.phone_full ?? "",
          customFields: customFieldsDraft,
        }),
      });
      const data = await res.json();
      if (data.status !== "ok") return;
      const updated = { ...activeStudent, custom_fields: customFieldsDraft };
      setList((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setActiveStudent(updated);
    } finally {
      setCustomFieldsSaving(false);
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
        setCustomFieldsDraft(newCustomFields);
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

  async function addNote() {
    if (!activeStudent || !newNoteContent.trim()) return;
    setNoteSaving(true);
    try {
      const res = await fetch(`/api/admin/students/${activeStudent.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: newNoteCategory, content: newNoteContent }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setNotesByStudentId((prev) => ({
          ...prev,
          [activeStudent.id]: [data.note, ...(prev[activeStudent.id] ?? [])],
        }));
        setNewNoteContent("");
      }
    } finally {
      setNoteSaving(false);
    }
  }

  async function deleteNote(noteId: string) {
    if (!activeStudent) return;
    setNotesByStudentId((prev) => ({
      ...prev,
      [activeStudent.id]: (prev[activeStudent.id] ?? []).filter((n) => n.id !== noteId),
    }));
    await fetch(`/api/admin/students/${activeStudent.id}/notes/${noteId}`, {
      method: "DELETE",
    });
  }

  async function saveAbsence() {
    if (!activeStudent || !absenceDate) return;
    setAbsenceSaving(true);
    try {
      const res = await fetch("/api/admin/absences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: activeStudent.id,
          date: absenceDate,
          reason: absenceReason,
          makeupDate: absenceMakeupDate,
        }),
      });
      const data = await res.json();
      if (data.status === "ok") {
        setAbsencesByStudentId((prev) => {
          const existing = (prev[activeStudent.id] ?? []).filter(
            (a) => a.date !== absenceDate
          );
          return {
            ...prev,
            [activeStudent.id]: [
              {
                id: data.absence.id,
                date: data.absence.date,
                reason: data.absence.reason,
                makeup_date: data.absence.makeup_date,
                makeup_completed: data.absence.makeup_completed,
              },
              ...existing,
            ].sort((a, b) => b.date.localeCompare(a.date)),
          };
        });
        setAbsenceDate("");
        setAbsenceReason("");
        setAbsenceMakeupDate("");
      }
    } finally {
      setAbsenceSaving(false);
    }
  }

  async function toggleMakeupCompleted(absence: Absence) {
    if (!activeStudent) return;
    setAbsencesByStudentId((prev) => ({
      ...prev,
      [activeStudent.id]: (prev[activeStudent.id] ?? []).map((a) =>
        a.id === absence.id ? { ...a, makeup_completed: !a.makeup_completed } : a
      ),
    }));
    await fetch("/api/admin/absences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: activeStudent.id,
        date: absence.date,
        reason: absence.reason,
        makeupDate: absence.makeup_date,
        makeupCompleted: !absence.makeup_completed,
      }),
    });
  }

  function startEdit() {
    if (!activeStudent) return;
    setEditName(activeStudent.name);
    setEditPhone(formatPhone(activeStudent.phone_full ?? ""));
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

  async function dismissInsight(insight: Insight) {
    setInsightList((prev) =>
      prev.filter(
        (i) =>
          !(i.studentId === insight.studentId && i.insightKey === insight.insightKey)
      )
    );
    await fetch("/api/admin/insights/dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: insight.studentId,
        insightType: insight.insightType,
        insightKey: insight.insightKey,
      }),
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

  function openStyleSheet() {
    setStyleEditing(!academyPromptTemplate);
    setStyleExamplesInput("");
    setStyleError(false);
    setStyleSheetOpen(true);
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

  const attendancePct = list.length
    ? Math.round((checkedToday.size / list.length) * 100)
    : 0;
  const todayLabel = new Date().toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });
  const WEEKDAY_LABEL = ["일", "월", "화", "수", "목", "금", "토"];
  const maxWeekdayAvg = Math.max(1, ...weekdayStats.map((w) => w.avg));
  const checkinTimeByStudent = new Map(
    todayCheckins.map((c) => [c.studentId, c.checkedInAt])
  );
  const now = new Date();
  const nowHour = now.getHours();
  const nowMinute = now.getMinutes();
  const nowLabel = `${String(nowHour).padStart(2, "0")}:${String(nowMinute).padStart(2, "0")}`;
  const classHourTo24 = (hour: number) => (hour <= 8 ? hour + 12 : hour);

  const todayClasses = classes
    .map((c) => {
      const m = c.name.match(/^(월|화|수|목|금|토|일)요일\s*(\d+)시/);
      const hour = m ? parseInt(m[2], 10) : null;
      return {
        ...c,
        dayLabel: m ? m[1] : null,
        hour,
        hour24: hour !== null ? classHourTo24(hour) : null,
      };
    })
    .filter((c) => c.dayLabel === WEEKDAY_LABEL[todayWeekday])
    .sort((a, b) => (a.hour24 ?? 0) - (b.hour24 ?? 0))
    .map((c) => {
      const enrolled = list.filter((s) => s.classIds.includes(c.id));
      const checkedIn = enrolled.filter((s) => checkedToday.has(s.id));
      const notCheckedIn = enrolled.filter((s) => !checkedToday.has(s.id));
      let state: "waiting" | "ongoing" | "done" = "waiting";
      if (c.hour24 !== null) {
        if (nowHour >= c.hour24 + 1) state = "done";
        else if (nowHour >= c.hour24) state = "ongoing";
      }
      return {
        id: c.id,
        name: c.name,
        hour: c.hour,
        hour24: c.hour24,
        enrolledCount: enrolled.length,
        checkedInCount: checkedIn.length,
        notCheckedIn,
        state,
      };
    });

  const todayScheduledIds = new Set(
    todayClasses.flatMap((c) => list.filter((s) => s.classIds.includes(c.id)).map((s) => s.id))
  );

  const overdueCandidates = todayClasses
    .filter((c) => c.state !== "waiting" && c.hour24 !== null)
    .flatMap((c) =>
      c.notCheckedIn.map((s) => ({
        student: s,
        className: c.name,
        classHour: c.hour,
        overdueMinutes: nowHour * 60 + nowMinute - (c.hour24 as number) * 60,
      }))
    )
    .filter((c) => c.overdueMinutes > 0)
    .sort((a, b) => b.overdueMinutes - a.overdueMinutes);
  const mostOverdue = overdueCandidates[0] ?? null;

  const todayScheduledCount = todayScheduledIds.size > 0 ? todayScheduledIds.size : list.length;
  const todayPresentCount =
    todayScheduledIds.size > 0
      ? list.filter((s) => todayScheduledIds.has(s.id) && checkedToday.has(s.id)).length
      : checkedToday.size;
  const todayPct = todayScheduledCount
    ? Math.round((todayPresentCount / todayScheduledCount) * 1000) / 10
    : 0;
  const absenceInsights = insightList.filter((i) => i.insightType === "absence_streak");
  const firstCheckinInsights = insightList.filter((i) => i.insightType === "first_checkin");

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col justify-between border-r border-border bg-card py-5 lg:flex">
        <div className="flex flex-col gap-6 px-3">
          <div className="px-1.5">
            <div className="flex items-center gap-3">
              <Image
                src="/logo.jpg"
                alt="매치체크"
                width={36}
                height={36}
                className="size-9 shrink-0 rounded-xl object-cover shadow-sm"
              />
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="text-[15px] font-bold tracking-tight text-foreground">매치체크</span>
                <span className="truncate text-[11px] font-medium text-muted-foreground">{academy.name}</span>
              </div>
            </div>
          </div>
          <nav className="flex flex-col gap-1">
            <span className="flex items-center gap-3 rounded-xl bg-secondary px-3.5 py-2.5 text-sm font-semibold text-secondary-foreground">
              <Clock className="size-5" />
              홈
            </span>

            <button
              onClick={() => setClassManageOpen(true)}
              className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <GraduationCap className="size-5" />
              시간표 관리
            </button>
            <button
              onClick={() => setFieldManageOpen(true)}
              className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Settings2 className="size-5" />
              원생 커스텀 필드
            </button>

            <p className="px-3.5 pt-4 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground/70 uppercase">
              설정
            </p>
            <button
              onClick={() => setKioskManageOpen(true)}
              className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Tablet className="size-5" />
              키오스크 제어
            </button>
            {academy.role === "owner" && canManageTeam(academy) && (
              <button
                onClick={() => setTeamManageOpen(true)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Users className="size-5" />
                팀원 관리
              </button>
            )}
          </nav>
        </div>
        <div className="px-3 pt-3">
          <div className="flex flex-col gap-2 rounded-2xl bg-muted/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">오늘 전체 출석률</span>
              <span className="text-sm font-bold text-primary">{attendancePct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${attendancePct}%` }}
              />
            </div>
            <span className="text-[11px] text-muted-foreground">
              {checkedToday.size}/{list.length}명 등원
            </span>
          </div>
        </div>
      </aside>

      <div className="lg:pl-60">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card/80 px-5 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex items-center gap-2 lg:hidden">
            <Image
              src="/logo.jpg"
              alt="매치체크"
              width={32}
              height={32}
              className="size-8 shrink-0 rounded-lg object-cover"
            />
            <span className="text-sm font-bold text-foreground">매치체크</span>
          </div>
          <span className="hidden items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold whitespace-nowrap text-emerald-700 sm:inline-flex dark:bg-emerald-950 dark:text-emerald-400">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
            실시간 출결 현황 갱신 중
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <a
            href={kioskUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({
              size: "sm",
              className: "gap-1.5 shadow-sm",
            })}
          >
            <ExternalLink className="size-3.5" />
            <span className="hidden sm:inline">키오스크 모드</span>
          </a>
          <div className="hidden h-4 w-px bg-border sm:block" />
          <a
            href="https://open.kakao.com/o/s3nS4ayg"
            target="_blank"
            rel="noopener noreferrer"
            title="문의하기"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <MessageCircle className="size-4" />
          </a>
          <div className="flex items-center gap-2 pl-1">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold text-foreground">
              {academy.name.slice(0, 1)}
            </div>
            <div className="hidden flex-col leading-tight sm:flex">
              <span className="max-w-28 truncate text-[13px] font-semibold text-foreground">
                {academy.name}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {academy.role === "owner" ? "원장" : "스태프"}
              </span>
            </div>
            <button
              onClick={logout}
              title="로그아웃"
              className="ml-1 shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:text-destructive"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 py-6 sm:px-6 lg:max-w-[1800px] lg:px-8 lg:py-8">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-500 p-7 text-white shadow-xl shadow-blue-500/10">
        <div className="pointer-events-none absolute -right-12 -bottom-12 size-64 rounded-full bg-white/10 blur-2xl" />
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1.5">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md">
              <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
              {academy.name} 실시간 출결 현황
            </div>
            <h1 className="mt-1 text-[22px] font-bold tracking-tight text-white sm:text-[25px]">
              {academy.name} {academy.role === "owner" ? "원장님" : "선생님"}, 오늘도 힘찬 하루되세요! ⚡
            </h1>
            <p className="text-[14px] font-medium text-blue-100">
              오늘 총{" "}
              <span className="font-bold text-amber-300 underline decoration-amber-300/60 underline-offset-4">
                {todayScheduledCount}명
              </span>
              의 수업이 예정되어 있습니다.
            </p>
          </div>
          <div className="relative z-10 flex shrink-0 items-center gap-2.5 rounded-2xl border border-white/25 bg-white/15 px-4 py-2.5 shadow-sm backdrop-blur-md">
            <div className="flex size-9 items-center justify-center rounded-xl bg-white/20 shadow-inner">
              <CalendarCheck className="size-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-[14px] leading-snug font-bold tracking-tight">{todayLabel}</span>
              <span className="text-[11px] font-medium text-blue-100">
                오늘 수업 {todayClasses.length}개 타임 운영
              </span>
            </div>
          </div>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col justify-between rounded-3xl border border-border/60 bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <CalendarCheck className="size-5" />
                </div>
                <span className="text-sm font-bold text-foreground">오늘 출석 현황</span>
              </div>
              <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-extrabold text-primary">
                {todayPct}% 달성
              </span>
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="text-[38px] font-extrabold tracking-tight text-foreground">
                {todayPresentCount}
              </span>
              <span className="text-lg font-semibold text-muted-foreground">/ {todayScheduledCount}명</span>
            </div>
            <div className="mt-4 flex flex-col gap-2.5">
              <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all"
                  style={{ width: `${todayPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between px-0.5 text-xs font-medium text-muted-foreground">
                <span className="flex items-center gap-1.5 font-bold text-primary">
                  <span className="size-2 rounded-full bg-primary" />
                  등원 {todayPresentCount}명
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-muted-foreground/30" />
                  미등원 {todayScheduledCount - todayPresentCount}명
                </span>
              </div>
            </div>
          </div>
          <div className="mt-5 border-t border-border/60 pt-5">
            <button
              onClick={() => {
                setAttendanceFilter("absent");
                rosterRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3 text-[13px] font-bold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:shadow-lg active:scale-[0.98]"
            >
              <Search className="size-4" />
              미출석 {list.length - checkedToday.size}명 명단 보기
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-3xl border border-border/60 bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex size-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
                  <Clock className="size-5" />
                </div>
                <span className="text-sm font-bold text-foreground">수업 타임별 현황</span>
              </div>
              <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                <span className="size-1.5 animate-pulse rounded-full bg-primary" />
                현재 {nowLabel}
              </span>
            </div>
            <div className="mt-4 flex flex-col gap-2.5">
              {todayClasses.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  오늘 배정된 반 일정이 없어요
                </p>
              ) : (
                todayClasses.map((c) => {
                  const colors =
                    c.state === "done"
                      ? "border-emerald-100 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/40"
                      : c.state === "ongoing"
                        ? "border-blue-200 bg-blue-50/80 shadow-xs dark:border-blue-900 dark:bg-blue-950/40"
                        : "border-border bg-muted/40";
                  const timeColor =
                    c.state === "done"
                      ? "text-emerald-700 dark:text-emerald-400"
                      : c.state === "ongoing"
                        ? "text-primary"
                        : "text-muted-foreground";
                  return (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-[13px] ${colors}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`shrink-0 font-extrabold ${timeColor}`}>{c.hour}시</span>
                        <span
                          className={`truncate text-xs font-semibold ${
                            c.state === "waiting" ? "text-muted-foreground" : "text-foreground"
                          }`}
                        >
                          {c.name}
                          {c.state === "ongoing" && " (진행중)"}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={`rounded-md bg-background px-2 py-0.5 text-xs font-bold shadow-2xs ${
                            c.state === "done"
                              ? "text-emerald-600"
                              : c.state === "ongoing"
                                ? "text-primary"
                                : "text-muted-foreground"
                          }`}
                        >
                          {c.checkedInCount}/{c.enrolledCount}명{" "}
                          {c.state === "done" ? "완료" : c.state === "waiting" ? "대기" : ""}
                        </span>
                        {c.state !== "waiting" && c.notCheckedIn.length > 0 && (
                          <span className="rounded-md border border-amber-200 bg-amber-100/90 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-400">
                            미등원 {c.notCheckedIn.length}명
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          <div className="mt-4 flex justify-end pt-1">
            <button
              onClick={() => setClassManageOpen(true)}
              className="group flex items-center gap-1 text-xs font-bold text-muted-foreground transition-colors hover:text-primary"
            >
              전체 타임스케줄 상세
              <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-3xl border border-border/60 bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex size-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
                  <Sparkles className="size-5" />
                </div>
                <span className="text-sm font-bold text-foreground">조치 필요 알림</span>
              </div>
            </div>
            {insightList.length === 0 ? (
              <p className="mt-6 py-4 text-center text-xs text-muted-foreground">
                지금은 챙길 학생이 없어요
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="flex flex-col rounded-2xl border border-rose-100 bg-rose-50/60 p-3.5 dark:border-rose-900 dark:bg-rose-950/40">
                  <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400">결석 주의</span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="text-2xl font-black text-rose-600 dark:text-rose-400">
                      {absenceInsights.length}
                    </span>
                    <span className="truncate text-xs font-bold text-rose-700 dark:text-rose-400">
                      {absenceInsights[0]?.studentName ?? ""}
                      {absenceInsights.length > 1 ? " 외" : ""}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col rounded-2xl border border-indigo-100 bg-indigo-50/60 p-3.5 dark:border-indigo-900 dark:bg-indigo-950/40">
                  <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400">신규 등원</span>
                  <div className="mt-1.5 flex items-baseline gap-1">
                    <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                      {firstCheckinInsights.length}
                    </span>
                    <span className="truncate text-xs font-bold text-indigo-700 dark:text-indigo-400">
                      {firstCheckinInsights[0]?.studentName ?? ""}
                      {firstCheckinInsights.length > 1 ? " 외" : ""}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
          {insightList.length > 0 && (
            <div className="mt-5 border-t border-border/60 pt-4">
              <button
                onClick={() =>
                  insightsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
                className="text-xs font-bold text-primary hover:underline"
              >
                {insightList.length}건 자세히 보기
              </button>
            </div>
          )}
        </div>
      </section>

      {mostOverdue && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 px-6 py-4 shadow-sm dark:border-amber-900 dark:from-amber-950/40 dark:via-orange-950/30 dark:to-amber-950/40">
          <div className="flex items-center gap-3.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-md shadow-amber-500/20">
              <AlertTriangle className="size-4.5" />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[14px]">
              <span className="font-extrabold text-amber-950 dark:text-amber-200">
                {mostOverdue.student.name} 원생
              </span>
              <span className="font-medium text-amber-800 dark:text-amber-300">
                {mostOverdue.overdueMinutes}분 미등원 상태입니다 ({mostOverdue.className})
              </span>
              <span className="ml-1 rounded-full border border-amber-300 bg-amber-200/80 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-900 dark:text-amber-300">
                학부모 확인 권장
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            {mostOverdue.student.phone_full && (
              <a
                href={`tel:${mostOverdue.student.phone_full}`}
                className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-background px-4 py-2 text-xs font-bold text-amber-900 shadow-xs transition-all hover:bg-amber-100/50 dark:text-amber-300"
              >
                <Phone className="size-3.5 text-amber-700 dark:text-amber-400" />
                학부모 전화걸기
              </a>
            )}
            <button
              onClick={() => openHistory(mostOverdue.student)}
              className="flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-md shadow-amber-600/20 transition-all hover:bg-amber-700 active:scale-[0.99]"
            >
              <ChevronRight className="size-3.5" />
              원생 상세 보기
            </button>
          </div>
        </div>
      )}

      {todayCheckins.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-border/60 bg-card px-4 py-3">
          <span className="shrink-0 pr-1 text-xs font-bold whitespace-nowrap text-foreground">
            실시간 체크인:
          </span>
          {todayCheckins.slice(0, 12).map((c) => (
            <AlertDialog key={c.id}>
              <AlertDialogTrigger
                render={
                  <button
                    type="button"
                    disabled={cancelingCheckinId === c.id}
                    className="group inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-3 py-1 transition-colors hover:bg-destructive/10 disabled:opacity-50"
                  >
                    <span className="text-xs font-bold tabular-nums text-emerald-600">
                      {formatTime(c.checkedInAt)}
                    </span>
                    <span className="text-xs font-bold text-foreground">
                      {c.studentName}
                    </span>
                    <X className="size-3 text-muted-foreground/0 transition-colors group-hover:text-destructive" />
                  </button>
                }
              />
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {c.studentName} 학생의 체크인을 취소할까요?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {formatTime(c.checkedInAt)}에 기록된 오늘 출석이 삭제돼요.
                    잘못 눌렸거나 실수로 체크인된 경우에만 취소해주세요.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>닫기</AlertDialogCancel>
                  <AlertDialogAction onClick={() => cancelCheckin(c)}>
                    체크인 취소
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ))}
        </div>
      )}

      <section className="flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-border/50">
        <div>
          <h3 className="text-sm font-bold text-foreground">요일별 평균 등원</h3>
          <p className="text-xs text-muted-foreground">
            누적된 체크인 기록 기준 · 쌓일수록 정확해져요
          </p>
        </div>
        <div className="flex flex-1 items-end justify-between gap-2 px-1 pt-2">
          {weekdayStats.map((w, i) => (
            <div key={w.label} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="text-xs font-bold tabular-nums text-foreground">
                {w.avg > 0 ? w.avg : "-"}
              </span>
              <div className="flex h-24 w-full items-end rounded-md bg-muted">
                <div
                  className={`w-full rounded-md transition-all ${
                    i === todayWeekday ? "bg-primary" : "bg-primary/30"
                  }`}
                  style={{
                    height: `${w.avg > 0 ? Math.max(6, (w.avg / maxWeekdayAvg) * 100) : 0}%`,
                  }}
                />
              </div>
              <span
                className={`text-xs font-semibold ${
                  i === todayWeekday ? "text-primary" : "text-muted-foreground"
                }`}
              >
                {w.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section ref={insightsRef} className="flex flex-col gap-3 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-border/50">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-foreground">관심 필요 알림</h2>
            <p className="text-xs text-muted-foreground">
              결석이 잦거나 새로 등원한 원생을 자동으로 모아드려요
            </p>
          </div>
          {canUseAiFeedback(academy) && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0 text-muted-foreground"
              onClick={openStyleSheet}
            >
              <Settings2 className="size-3.5" />
            </Button>
          )}
        </div>
        {insightList.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-border/60 bg-muted/40 px-4 py-5">
            <Sparkles className="size-4 shrink-0 text-muted-foreground" />
            <p className="text-xs text-muted-foreground">
              지금은 챙길 학생이 없어요. 신규 등원이나 결석이 감지되면 여기에 카드로 떠요.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {insightList.map((insight) => {
              const student = list.find((s) => s.id === insight.studentId);
              const isFirstCheckin = insight.insightType === "first_checkin";
              return (
                <div
                  key={`${insight.studentId}:${insight.insightKey}`}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-border/60 bg-muted p-3"
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`shrink-0 rounded px-2 py-0.5 text-xs font-bold whitespace-nowrap ${
                          isFirstCheckin
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400"
                        }`}
                      >
                        {isFirstCheckin ? "신규 등원" : "결석 주의"}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-right text-sm font-bold text-foreground">
                        {insight.studentName}
                      </span>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        className="-mr-1.5 -mt-1 shrink-0"
                        onClick={() => dismissInsight(insight)}
                      >
                        <X className="size-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {isFirstCheckin
                        ? "첫 등원을 완료했어요. 학부모님께 안심 첫인사를 보내보세요."
                        : `${insight.daysSince}일째 결석 중이에요. 안부 문자를 보내보세요.`}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                    <span className="text-xs text-muted-foreground">
                      추천: {isFirstCheckin ? "첫인사 문자" : "결석 안부 문자"}
                    </span>
                    {canUseAiFeedback(academy) && (
                      <Button
                        size="sm"
                        className="gap-1 bg-primary text-primary-foreground hover:bg-primary/90"
                        onClick={() =>
                          student && openComposer(student, insight.insightType, insight)
                        }
                      >
                        <Sparkles className="size-3.5" />
                        메시지 작성
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
      <section ref={rosterRef} className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">원생 명단</h2>
            <p className="text-xs text-muted-foreground">총 {list.length}명</p>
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
            <Button
              onClick={exportRoster}
              variant="outline"
              size="sm"
              className="gap-1.5"
            >
              <Download className="size-3.5" />
              명단 내보내기
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-3xl bg-card p-3 shadow-sm ring-1 ring-border/50">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative sm:flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="이름으로 검색"
                className="rounded-full border-transparent bg-muted/60 pl-9 focus-visible:border-ring"
              />
            </div>
            <div className="flex items-center gap-0.5 self-start rounded-full bg-muted/60 p-1">
              {(
                [
                  { key: "all" as const, label: `전체 ${list.length}` },
                  { key: "present" as const, label: `출석 ${checkedToday.size}` },
                  { key: "absent" as const, label: `미출석 ${list.length - checkedToday.size}` },
                ]
              ).map((f) => (
                <button
                  key={f.key}
                  onClick={() => setAttendanceFilter(f.key)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    attendanceFilter === f.key
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[720px] overflow-y-auto">
            {filteredList.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {query.trim()
                  ? "일치하는 원생이 없어요"
                  : attendanceFilter === "absent"
                    ? "전원 출석했어요"
                    : attendanceFilter === "present"
                      ? "아직 출석한 원생이 없어요"
                      : "등록된 원생이 없어요"}
              </p>
            ) : (
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow className="h-9 hover:bg-transparent">
                    <TableHead className="w-10 px-2 text-xs">#</TableHead>
                    <TableHead className="w-56 px-2 text-xs">이름</TableHead>
                    {fieldDefs.map((f) => (
                      <TableHead key={f.id} className="w-28 px-2 text-xs">
                        {f.label}
                      </TableHead>
                    ))}
                    <TableHead className="w-28 px-2 text-xs">반</TableHead>
                    <TableHead className="w-32 px-2 text-xs">등·하원 상태</TableHead>
                    <TableHead className="w-20 px-2 text-xs">누적 출석</TableHead>
                    <TableHead className="w-28 px-2 text-right text-xs">빠른 출결 액션</TableHead>
                    <TableHead className="px-1" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredList.map((s, i) => {
                    const studentClasses = classes.filter((c) => s.classIds.includes(c.id));
                    return (
                      <TableRow
                        key={s.id}
                        onClick={() => openHistory(s)}
                        data-state={activeStudent?.id === s.id ? "selected" : undefined}
                        className="h-11 cursor-pointer"
                      >
                        <TableCell className="px-2 py-1.5 text-xs text-muted-foreground">
                          {i + 1}
                        </TableCell>
                        <TableCell className="px-2 py-1.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                                AVATAR_COLORS[hashToIndex(s.id, AVATAR_COLORS.length)]
                              }`}
                            >
                              {s.name.slice(0, 1)}
                            </span>
                            <span className="truncate text-sm font-medium text-foreground">
                              {s.name}
                            </span>
                            {feedbackSent.has(s.id) && (
                              <Sparkles className="size-3.5 shrink-0 text-amber-500" />
                            )}
                            {s.status === "paused" && (
                              <Badge variant="secondary" className="h-4.5 shrink-0 px-1.5 text-[10px]">
                                휴원
                              </Badge>
                            )}
                            <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">
                              ···{s.phone_last4}
                            </span>
                          </div>
                        </TableCell>
                        {fieldDefs.map((f) => {
                          const value = s.custom_fields?.[f.key];
                          return (
                            <TableCell
                              key={f.id}
                              className="truncate px-2 py-1.5 text-xs text-muted-foreground"
                            >
                              {f.field_type === "checkbox"
                                ? value
                                  ? "✓"
                                  : "-"
                                : (value as string) || "-"}
                            </TableCell>
                          );
                        })}
                        <TableCell
                          className="px-2 py-1.5"
                          title={studentClasses.map((c) => c.name).join(", ")}
                        >
                          {studentClasses.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`truncate rounded-lg px-2 py-1 text-[11px] font-bold whitespace-nowrap ${
                                  CLASS_BADGE_COLORS[
                                    hashToIndex(studentClasses[0].id, CLASS_BADGE_COLORS.length)
                                  ]
                                }`}
                              >
                                {studentClasses[0].name}
                              </span>
                              {studentClasses.length > 1 && (
                                <span className="text-[11px] font-medium text-muted-foreground">
                                  +{studentClasses.length - 1}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="px-2 py-1.5">
                          {(() => {
                            if (checkedToday.has(s.id)) {
                              const t = checkinTimeByStudent.get(s.id);
                              return (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-400">
                                  <span className="size-1.5 rounded-full bg-emerald-500" />
                                  {t
                                    ? `${new Date(t).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })} 등원 완료`
                                    : "등원 완료"}
                                </span>
                              );
                            }
                            const todayClass = todayClasses.find((c) =>
                              s.classIds.includes(c.id)
                            );
                            if (!todayClass) {
                              return (
                                <span className="text-xs font-medium text-muted-foreground">
                                  미출석
                                </span>
                              );
                            }
                            if (todayClass.state === "waiting") {
                              return (
                                <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-muted-foreground">
                                  {todayClass.hour}시 등원 예정
                                </span>
                              );
                            }
                            const overdueMinutes =
                              nowHour * 60 + nowMinute - (todayClass.hour24 as number) * 60;
                            return (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-400">
                                <span className="size-1.5 rounded-full bg-amber-500" />
                                {todayClass.hour}시 미등원
                                {overdueMinutes > 0 && (
                                  <span className="font-medium opacity-80">
                                    ({overdueMinutes}분 경과)
                                  </span>
                                )}
                              </span>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="px-2 py-1.5 text-xs font-extrabold text-foreground">
                          {attendanceCountsState[s.id] ?? 0}회
                        </TableCell>
                        <TableCell className="px-2 py-1.5 text-right" onClick={(e) => e.stopPropagation()}>
                          {checkedToday.has(s.id) ? (
                            <span className="text-xs text-muted-foreground">-</span>
                          ) : (
                            <button
                              onClick={() => manualCheckin(s)}
                              disabled={manualCheckinId === s.id}
                              className="rounded-xl bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition-all hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
                            >
                              {manualCheckinId === s.id ? "처리 중..." : "+ 출석"}
                            </button>
                          )}
                        </TableCell>
                        <TableCell className="px-1 py-1.5">
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3 lg:sticky lg:top-20 lg:self-start">
        <h2 className="text-sm font-semibold text-foreground">학생 상세</h2>
        <div className="flex flex-col gap-4 rounded-3xl bg-card p-4 shadow-sm ring-1 ring-border/50">
          {!activeStudent ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              왼쪽에서 학생을 선택하세요
            </p>
          ) : (
            <>
              <div className="flex items-center gap-3 rounded-2xl bg-muted/40 p-3">
                <div
                  className={`flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white ${
                    AVATAR_COLORS[hashToIndex(activeStudent.id, AVATAR_COLORS.length)]
                  }`}
                >
                  {activeStudent.name.slice(0, 1)}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-base font-bold text-foreground">
                      {activeStudent.name}
                    </span>
                    {checkedToday.has(activeStudent.id) && (
                      <Badge className="h-5 shrink-0 bg-emerald-100 px-1.5 text-[10px] text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                        오늘 출석
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <span>
                      {activeClasses.length > 0
                        ? activeClasses.map((c) => c.name).join(", ")
                        : "반 미배정"}
                    </span>
                    <span className="text-border">·</span>
                    <span className="tabular-nums">
                      {historyLoading === activeStudent.id
                        ? "출결 불러오는 중..."
                        : activeHistory
                          ? `누적 출석 ${activeHistory.total}회`
                          : "출결 기록 없음"}
                    </span>
                  </div>
                </div>
              </div>

              <Tabs value={detailTab} onValueChange={(v) => setDetailTab(v as string)}>
              <TabsList>
                <TabsIndicator />
                <TabsTrigger value="info">학생정보</TabsTrigger>
                <TabsTrigger value="class">반배정</TabsTrigger>
                <TabsTrigger value="attendance">출결이력</TabsTrigger>
                <TabsTrigger value="notes">상담노트</TabsTrigger>
              </TabsList>

              <TabsContent value="info" className="gap-4">
                {!isEditing ? (
                  <div className="flex items-center justify-between rounded-2xl bg-muted/50 px-3 py-2.5">
                    <span className="text-sm text-muted-foreground">
                      전화번호 ···{activeStudent.phone_last4}
                    </span>
                    <div className="flex items-center gap-1">
                      {canUseAiFeedback(academy) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openComposer(activeStudent, "regular_feedback")}
                          className="gap-1.5"
                        >
                          <Sparkles className="size-3.5" />
                          메시지
                        </Button>
                      )}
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
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 rounded-2xl bg-muted/30 p-3">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="이름"
                    />
                    <Input
                      value={editPhone}
                      onChange={(e) => setEditPhone(formatPhone(e.target.value))}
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

                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col gap-1.5">
                    <Label>재원 상태</Label>
                    <div className="flex items-center gap-0.5 self-start rounded-full bg-muted/60 p-1">
                      {(["active", "paused"] as const).map((s) => (
                        <button
                          key={s}
                          onClick={() => changeStatus(s)}
                          disabled={statusSaving}
                          className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                            activeStudent.status === s
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {s === "active" ? "재원" : "휴원"}
                        </button>
                      ))}
                    </div>
                  </div>
                  <AlertDialog>
                    <AlertDialogTrigger
                      render={
                        <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
                          <Trash2 className="size-3.5" />
                          퇴원 처리
                        </Button>
                      }
                    />
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          {activeStudent.name} 원생을 퇴원 처리할까요?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          명단에서 사라지고 태블릿에서 체크인할 수
                          없게 돼요. 출결·상담 기록은 그대로
                          보관되니 필요하면 나중에 복구할 수 있어요.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>취소</AlertDialogCancel>
                        <AlertDialogAction onClick={() => changeStatus("withdrawn")}>
                          퇴원 처리
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <Label>추가 정보</Label>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setFieldManageOpen(true)}
                  >
                    <Settings2 className="size-3.5 text-muted-foreground" />
                  </Button>
                </div>
                {fieldDefs.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    아직 추가 필드가 없어요. 설정 아이콘을 눌러 급수·픽업여부 같은
                    항목을 만들어보세요.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {fieldDefs.map((f) => (
                      <div key={f.id} className="flex flex-col gap-1">
                        <Label className="text-xs text-muted-foreground">
                          {f.label}
                        </Label>
                        {f.field_type === "checkbox" ? (
                          <Checkbox
                            checked={Boolean(customFieldsDraft[f.key])}
                            onCheckedChange={(v) =>
                              setCustomFieldsDraft((prev) => ({
                                ...prev,
                                [f.key]: v === true,
                              }))
                            }
                          />
                        ) : f.field_type === "select" ? (
                          <Select
                            value={(customFieldsDraft[f.key] as string) ?? ""}
                            onValueChange={(v) =>
                              setCustomFieldsDraft((prev) => ({
                                ...prev,
                                [f.key]: (v as string | null) ?? "",
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="선택" />
                            </SelectTrigger>
                            <SelectContent>
                              {(f.options ?? []).map((o) => (
                                <SelectItem key={o} value={o}>
                                  {o}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Input
                            value={(customFieldsDraft[f.key] as string) ?? ""}
                            onChange={(e) =>
                              setCustomFieldsDraft((prev) => ({
                                ...prev,
                                [f.key]: e.target.value,
                              }))
                            }
                          />
                        )}
                      </div>
                    ))}
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={saveCustomFields}
                      disabled={customFieldsSaving}
                      className="self-end"
                    >
                      저장
                    </Button>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="class" className="gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label>반 배정</Label>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setClassManageOpen(true)}
                    >
                      <Settings2 className="size-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                  {classes.length === 0 ? (
                    <p className="text-xs text-muted-foreground">등록된 반이 없어요</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {classes.map((c) => {
                        const selected = activeStudent.classIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            disabled={classSaving}
                            onClick={() => toggleStudentClass(c.id)}
                            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                              selected
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {activeClasses.length > 0 && (
                    <div className="flex flex-col gap-0.5 pt-1">
                      {activeClasses.map((c) => (
                        <p key={c.id} className="text-xs text-muted-foreground">
                          {c.name} 담당 강사:{" "}
                          {c.teacherNames.length > 0 ? c.teacherNames.join(", ") : "미배정"}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="attendance" className="gap-4">
                {historyLoading === activeStudent.id && (
                  <p className="text-sm text-muted-foreground">불러오는 중...</p>
                )}
                {activeHistory && (
                  <>
                    <div className="rounded-2xl bg-muted/50 p-3">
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
                    <ScrollArea className="h-40 pr-3">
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

                <Separator />

                <div className="flex flex-col gap-2">
                  <Label>결석 등록</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="date"
                      value={absenceDate}
                      onChange={(e) => setAbsenceDate(e.target.value)}
                    />
                    <Input
                      type="date"
                      value={absenceMakeupDate}
                      onChange={(e) => setAbsenceMakeupDate(e.target.value)}
                      placeholder="보강 예정일"
                    />
                  </div>
                  <Input
                    list="absence-reason-presets"
                    value={absenceReason}
                    onChange={(e) => setAbsenceReason(e.target.value)}
                    placeholder="결석 사유 (예: 학교행사, 무단결석, 휴원예정)"
                  />
                  <datalist id="absence-reason-presets">
                    <option value="무단결석" />
                    <option value="학교행사" />
                    <option value="가족여행" />
                    <option value="휴원예정" />
                    <option value="병가" />
                  </datalist>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={saveAbsence}
                    disabled={absenceSaving || !absenceDate}
                    className="self-end"
                  >
                    저장
                  </Button>
                </div>

                {activeAbsences.length > 0 && (
                  <div className="flex flex-col divide-y divide-border/60 rounded-2xl bg-muted/30">
                    {activeAbsences.map((a) => (
                      <div key={a.id} className="flex flex-col gap-1 px-3 py-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-foreground">
                            {a.date}
                          </span>
                          {a.reason && (
                            <Badge variant="secondary">{a.reason}</Badge>
                          )}
                        </div>
                        {a.makeup_date && (
                          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Checkbox
                              checked={a.makeup_completed}
                              onCheckedChange={() => toggleMakeupCompleted(a)}
                            />
                            보강 {a.makeup_date} {a.makeup_completed ? "완료" : "예정"}
                          </label>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="notes" className="gap-3">
                <div className="flex flex-col gap-2 rounded-2xl bg-muted/40 p-3">
                  <div className="flex items-center gap-0.5 self-start rounded-full bg-background p-1">
                    {(["internal", "parent"] as const).map((c) => (
                      <button
                        key={c}
                        onClick={() => setNewNoteCategory(c)}
                        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                          newNoteCategory === c
                            ? "bg-secondary text-secondary-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {c === "internal" ? "대내용" : "학부모"}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={newNoteContent}
                    onChange={(e) => setNewNoteContent(e.target.value)}
                    placeholder="상담·인수인계 내용을 남겨보세요 (같이 관리하는 선생님도 볼 수 있어요)"
                    rows={3}
                    className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  />
                  <Button
                    size="sm"
                    onClick={addNote}
                    disabled={noteSaving || !newNoteContent.trim()}
                    className="self-end"
                  >
                    코멘트 남기기
                  </Button>
                </div>

                <div className="flex flex-col gap-2">
                  {activeNotes.length === 0 && (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      아직 남긴 이력이 없어요
                    </p>
                  )}
                  {activeNotes.map((n) => {
                    const authorLabel = n.author_email
                      ? n.author_email.split("@")[0]
                      : "관리자";
                    return (
                      <div
                        key={n.id}
                        className="group flex flex-col gap-2 rounded-2xl border border-border/60 bg-background p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                                AVATAR_COLORS[hashToIndex(n.author_email ?? "관리자", AVATAR_COLORS.length)]
                              }`}
                            >
                              {authorLabel.slice(0, 1).toUpperCase()}
                            </span>
                            <div className="flex flex-col">
                              <span className="text-xs font-semibold text-foreground">
                                {authorLabel}
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                {formatTime(n.created_at)}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="secondary"
                              className="h-5 shrink-0 text-[10px]"
                            >
                              {n.category === "internal" ? "대내용" : "학부모"}
                            </Badge>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="opacity-0 transition-opacity group-hover:opacity-100"
                              onClick={() => deleteNote(n.id)}
                            >
                              <X className="size-3 text-muted-foreground" />
                            </Button>
                          </div>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-foreground">
                          {n.content}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </TabsContent>
            </Tabs>
            </>
          )}
        </div>
      </section>
      </div>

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
      </div>
    </div>
  );
}
