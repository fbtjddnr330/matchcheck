"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ClipboardList,
  ChevronRight,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  LogOut,
  MessageCircle,
  Moon,
  MoreVertical,
  Palette,
  Phone,
  Plus,
  GripVertical,
  Pencil,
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
import { DEFAULT_TAB_PATTERN, formatTabName } from "@/lib/google-sheet";
import { formatPhone } from "@/lib/phone";
import { todayKstDateString, kstWallClockToIso } from "@/lib/kst";
import { canManageTeam, canUseAiFeedback } from "@/lib/entitlements";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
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

const AVATAR_COLORS = [
  { bg: "bg-blue-500/20", text: "text-blue-400" },
  { bg: "bg-purple-500/20", text: "text-purple-400" },
  { bg: "bg-pink-500/20", text: "text-pink-400" },
  { bg: "bg-amber-500/20", text: "text-amber-400" },
  { bg: "bg-emerald-500/20", text: "text-emerald-400" },
  { bg: "bg-cyan-500/20", text: "text-cyan-400" },
  { bg: "bg-rose-500/20", text: "text-rose-400" },
  { bg: "bg-indigo-500/20", text: "text-indigo-400" },
];

const KST_DAY_FORMATTER = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", day: "numeric" });
function kstDayOfMonth(iso: string): number {
  return Number(KST_DAY_FORMATTER.format(new Date(iso)));
}

const KST_RECENT_CHECKIN_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  weekday: "short",
});
const WEEKDAY_KO: Record<string, string> = { Sun: "일", Mon: "월", Tue: "화", Wed: "수", Thu: "목", Fri: "금", Sat: "토" };
function formatRecentCheckin(iso: string): string {
  const parts = KST_RECENT_CHECKIN_FORMATTER.formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("month")}월 ${get("day")}일 (${WEEKDAY_KO[get("weekday")] ?? ""}) ${get("hour")}:${get("minute")}`;
}

function computeGapTimestamp(newerTs: string | null, olderTs: string | null): string {
  let targetMs: number;
  if (newerTs && olderTs) targetMs = (new Date(newerTs).getTime() + new Date(olderTs).getTime()) / 2;
  else if (olderTs) targetMs = new Date(olderTs).getTime() + 60_000;
  else if (newerTs) targetMs = new Date(newerTs).getTime() - 60_000;
  else targetMs = Date.now();
  return new Date(Math.min(targetMs, Date.now())).toISOString();
}

function avatarColor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

const ORDINAL_BADGE_COLORS = [
  { darkBg: "bg-[#262a34]", darkText: "text-[#c3c5d9]", lightBg: "border border-slate-200 bg-slate-100 text-slate-600" },
  { darkBg: "bg-amber-950/80", darkText: "text-amber-400", lightBg: "border border-amber-200/80 bg-amber-50 text-amber-700" },
  { darkBg: "bg-orange-950/80", darkText: "text-orange-400", lightBg: "border border-orange-200/80 bg-orange-50 text-orange-700" },
  { darkBg: "bg-rose-950/80", darkText: "text-rose-400", lightBg: "border border-rose-200/80 bg-rose-50 text-rose-700" },
];
function ordinalBadgeClasses(ordinal: number, isDark: boolean) {
  const c = ORDINAL_BADGE_COLORS[Math.min(ordinal - 1, ORDINAL_BADGE_COLORS.length - 1)];
  return isDark ? `${c.darkBg} ${c.darkText}` : c.lightBg;
}

type Divider = { id: string; afterCheckinId: string; position: "before" | "after"; label: string };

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
  googleServiceAccountEmail,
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
    roster_sheet_url: string | null;
    roster_sheet_tab_pattern: string | null;
  };
  students: Student[];
  checkedInTodayIds: string[];
  todayCheckins: Checkin[];
  insights: Insight[];
  teamMembers: TeamMember[];
  feedbackSentIds: string[];
  todayWeekday: number;
  attendanceCounts: Record<string, number>;
  googleServiceAccountEmail: string | null;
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
  const [expandedCheckinId, setExpandedCheckinId] = useState<string | null>(null);
  const [dividers, setDividers] = useState<Divider[]>([]);
  const todayStr = todayKstDateString();
  const WEEKDAY_FULL = ["일", "월", "화", "수", "목", "금", "토"];
  const [viewMode, setViewMode] = useState<"today" | "date" | "weekday">("today");
  const [viewDate, setViewDate] = useState(todayStr);
  const [viewWeekday, setViewWeekday] = useState(() => new Date().getDay());
  const [secondaryCheckins, setSecondaryCheckins] = useState<
    { id: string; studentId: string; studentName: string; phoneLast4: string; checkedInAt: string }[] | null
  >(null);
  const [secondaryLoading, setSecondaryLoading] = useState(false);
  const [cancelingSecondaryId, setCancelingSecondaryId] = useState<string | null>(null);
  const [draggingCheckinId, setDraggingCheckinId] = useState<string | null>(null);
  const [dragOverGapId, setDragOverGapId] = useState<string | null>(null);
  const [dragSaving, setDragSaving] = useState(false);
  const [reassigningCheckinId, setReassigningCheckinId] = useState<string | null>(null);
  const [reassignQuery, setReassignQuery] = useState("");
  const [reassignSaving, setReassignSaving] = useState(false);
  const [secondaryDividers, setSecondaryDividers] = useState<Divider[]>(
    []
  );
  const [activeTab, setActiveTab] = useState<"home" | "roster" | "settings">("home");
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [rosterFilter, setRosterFilter] = useState<"all" | "active" | "paused">("active");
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

  const [sheetSyncOpen, setSheetSyncOpen] = useState(false);
  const [rosterSheetUrl, setRosterSheetUrl] = useState(academy.roster_sheet_url);
  const [sheetUrlInput, setSheetUrlInput] = useState(academy.roster_sheet_url ?? "");
  const [sheetTabPattern, setSheetTabPattern] = useState(
    academy.roster_sheet_tab_pattern ?? DEFAULT_TAB_PATTERN
  );
  const [sheetTabName, setSheetTabName] = useState<string | null>(null);
  const [sheetHeaders, setSheetHeaders] = useState<string[]>([]);
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [sheetNameCol, setSheetNameCol] = useState(0);
  const [sheetPhoneCol, setSheetPhoneCol] = useState(1);
  const [sheetLevelCol, setSheetLevelCol] = useState(-1);
  const [sheetFetching, setSheetFetching] = useState(false);
  const [sheetSyncing, setSheetSyncing] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetResult, setSheetResult] = useState<string | null>(null);
  const [sheetEmailCopied, setSheetEmailCopied] = useState(false);

  const [activeStudent, setActiveStudent] = useState<Student | null>(null);
  const [backfillOpen, setBackfillOpen] = useState(false);
  const [historyMonthFilter, setHistoryMonthFilter] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddQuery, setQuickAddQuery] = useState("");
  const [quickAddStudent, setQuickAddStudent] = useState<Student | null>(null);
  const [quickAddSaving, setQuickAddSaving] = useState(false);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const [backfillDate, setBackfillDate] = useState("");
  const [backfillTime, setBackfillTime] = useState("");
  const [backfillSaving, setBackfillSaving] = useState(false);
  const [backfillError, setBackfillError] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, StudentHistory>>({});
  const [editPhone, setEditPhone] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState(false);

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [fieldDefs, setFieldDefs] = useState<FieldDef[]>([]);

  const [statusSaving, setStatusSaving] = useState(false);

  const [teamManageOpen, setTeamManageOpen] = useState(false);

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

  function resetSheetSyncState() {
    setSheetHeaders([]);
    setSheetRows([]);
    setSheetTabName(null);
    setSheetError(null);
    setSheetResult(null);
  }

  async function fetchRosterSheet(urlOverride?: string) {
    const url = (urlOverride ?? sheetUrlInput).trim();
    if (!url) return;
    setSheetFetching(true);
    setSheetError(null);
    setSheetResult(null);
    try {
      const res = await fetch("/api/admin/academy/roster-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, tabPattern: sheetTabPattern }),
      });
      const data = await res.json();
      if (data.status === "tab_not_found") {
        setSheetError(`"${data.tabName}" 탭을 찾을 수 없어요. 탭 이름 패턴을 확인해주세요`);
        return;
      }
      if (data.status === "invalid_url") {
        setSheetError("구글시트 링크가 아닌 것 같아요. 주소창의 시트 URL을 그대로 붙여넣어주세요");
        return;
      }
      if (data.status === "no_access") {
        setSheetError("시트에 접근할 수 없어요. 아래 이메일을 시트에 '뷰어'로 공유했는지 확인해주세요");
        return;
      }
      if (data.status !== "ok") {
        setSheetError("시트를 불러올 수 없어요. 잠시 후 다시 시도해주세요");
        return;
      }
      setSheetHeaders(data.headers);
      setSheetRows(data.rows);
      setSheetTabName(data.tabName);
      const nameCol =
        typeof data.academyNameCol === "number" && data.academyNameCol < data.headers.length
          ? data.academyNameCol
          : 0;
      const phoneCol =
        typeof data.academyPhoneCol === "number" && data.academyPhoneCol < data.headers.length
          ? data.academyPhoneCol
          : 1;
      setSheetNameCol(nameCol);
      setSheetPhoneCol(phoneCol);
      const guessedLevelCol = (data.headers as string[]).findIndex((h) => h.includes("급수"));
      setSheetLevelCol(guessedLevelCol);
    } catch {
      setSheetError("시트를 불러올 수 없어요. 잠시 후 다시 시도해주세요");
    } finally {
      setSheetFetching(false);
    }
  }

  async function confirmSheetSync() {
    setSheetSyncing(true);
    setSheetError(null);
    try {
      const payload = sheetRows
        .map((r) => ({
          name: r[sheetNameCol]?.toString().trim() ?? "",
          phone: r[sheetPhoneCol]?.toString().trim() ?? "",
          level: sheetLevelCol >= 0 ? r[sheetLevelCol]?.toString().trim() : undefined,
        }))
        .filter((s) => s.name && s.phone.replace(/\D/g, "").length >= 4);

      const res = await fetch("/api/admin/academy/roster-sheet/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: sheetUrlInput.trim(),
          tabPattern: sheetTabPattern,
          nameCol: sheetNameCol,
          phoneCol: sheetPhoneCol,
          students: payload,
        }),
      });
      const data = await res.json();
      if (data.status !== "ok") {
        setSheetError("동기화에 실패했어요. 다시 시도해주세요");
        return;
      }
      setRosterSheetUrl(sheetUrlInput.trim());
      setSheetResult(
        `${sheetTabName ? `"${sheetTabName}" 탭 기준 · ` : ""}추가 ${data.added}명 · 업데이트 ${data.updated}명 · 휴원 처리 ${data.paused}명 · 재원 복귀 ${data.reactivated}명 · 변경 없음 ${data.unchanged}명`
      );
      type UpdatedStudent = { id: string; name?: string; custom_fields?: Record<string, string | boolean> };
      const updatedById = new Map<string, UpdatedStudent>(
        (data.updatedStudents ?? []).map((s: UpdatedStudent) => [s.id, s])
      );
      const pausedIds = new Set<string>(data.pausedIds ?? []);
      const reactivatedIds = new Set<string>(data.reactivatedIds ?? []);
      setList((prev) =>
        [
          ...prev.map((s) => {
            const next = { ...s };
            const u = updatedById.get(s.id);
            if (u?.name) next.name = u.name;
            if (u?.custom_fields) next.custom_fields = u.custom_fields;
            if (pausedIds.has(s.id)) next.status = "paused";
            if (reactivatedIds.has(s.id)) next.status = "active";
            return next;
          }),
          ...(data.insertedStudents ?? []).map(
            (s: {
              id: string;
              name: string;
              phone_last4: string;
              phone_full: string;
              custom_fields: Record<string, string> | null;
            }) => ({
              id: s.id,
              name: s.name,
              phone_last4: s.phone_last4,
              phone_full: s.phone_full,
              status: "active",
              classIds: [],
              custom_fields: s.custom_fields ?? {},
            })
          ),
        ].sort((a, b) => a.name.localeCompare(b.name))
      );
    } catch {
      setSheetError("동기화에 실패했어요. 다시 시도해주세요");
    } finally {
      setSheetSyncing(false);
    }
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

  function dividerStorageKey() {
    return `matchcheck-dividers-${academy.slug}-${new Date().toDateString()}`;
  }

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(dividerStorageKey());
      if (raw) {
        const parsed: {
          id: string;
          label: string;
          afterStudentId?: string | null;
          afterCheckinId?: string | null;
          position?: "before" | "after";
        }[] = JSON.parse(raw);
        const newestCheckinId = [...todayCheckins].sort(
          (a, b) => new Date(b.checkedInAt).getTime() - new Date(a.checkedInAt).getTime()
        )[0]?.id;
        // Migrate legacy shapes: afterStudentId (pre student-dedup-bug fix) and
        // nullable top-anchored afterCheckinId (pre before/after position split).
        const migrated: Divider[] = parsed
          .map((d) => {
            if (d.position) {
              return d.afterCheckinId
                ? { id: d.id, afterCheckinId: d.afterCheckinId, position: d.position, label: d.label }
                : null;
            }
            const resolvedCheckinId =
              d.afterCheckinId !== undefined
                ? d.afterCheckinId
                : (d.afterStudentId
                    ? (todayCheckins.find((c) => c.studentId === d.afterStudentId)?.id ?? null)
                    : null);
            if (resolvedCheckinId === null) {
              return newestCheckinId
                ? { id: d.id, afterCheckinId: newestCheckinId, position: "before" as const, label: d.label }
                : null;
            }
            return { id: d.id, afterCheckinId: resolvedCheckinId, position: "after" as const, label: d.label };
          })
          .filter((d): d is Divider => d !== null);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDividers(migrated);
      }
    } catch {
      // ignore malformed/missing storage
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(dividerStorageKey(), JSON.stringify(dividers));
    } catch {
      // ignore storage write failures (e.g. private browsing)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dividers]);

  function secondaryDividerStorageKey() {
    const scope = viewMode === "date" ? viewDate : String(viewWeekday);
    return `matchcheck-secondary-dividers-${academy.slug}-${viewMode}-${scope}`;
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuickAddOpen(false);
    setQuickAddStudent(null);
    setQuickAddQuery("");
    setQuickAddError(null);
    setDraggingCheckinId(null);
    setDragOverGapId(null);
    setReassigningCheckinId(null);
    setReassignQuery("");
    try {
      const raw = window.localStorage.getItem(secondaryDividerStorageKey());
      const parsed: { id: string; label: string; afterCheckinId?: string | null; position?: "before" | "after" }[] =
        raw ? JSON.parse(raw) : [];
      const newestId = (secondaryCheckins ?? []).slice().sort(
        (a, b) => new Date(b.checkedInAt).getTime() - new Date(a.checkedInAt).getTime()
      )[0]?.id;
      const migrated: Divider[] = parsed
        .map((d) => {
          if (d.position && d.afterCheckinId) {
            return { id: d.id, afterCheckinId: d.afterCheckinId, position: d.position, label: d.label };
          }
          if (d.afterCheckinId) {
            return { id: d.id, afterCheckinId: d.afterCheckinId, position: "after" as const, label: d.label };
          }
          return newestId
            ? { id: d.id, afterCheckinId: newestId, position: "before" as const, label: d.label }
            : null;
        })
        .filter((d): d is Divider => d !== null);
      setSecondaryDividers(migrated);
    } catch {
      setSecondaryDividers([]);
    }
    if (viewMode === "today") {
      setSecondaryCheckins(null);
      return;
    }
    let ignore = false;
    const qs = viewMode === "date" ? `date=${viewDate}` : `weekday=${viewWeekday}`;
    setSecondaryLoading(true);
    fetch(`/api/admin/checkins?${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (!ignore) setSecondaryCheckins(d.status === "ok" ? d.checkins : []);
      })
      .catch(() => {
        if (!ignore) setSecondaryCheckins([]);
      })
      .finally(() => {
        if (!ignore) setSecondaryLoading(false);
      });
    return () => {
      ignore = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, viewDate, viewWeekday]);

  useEffect(() => {
    if (viewMode === "today") return;
    try {
      window.localStorage.setItem(secondaryDividerStorageKey(), JSON.stringify(secondaryDividers));
    } catch {
      // ignore storage write failures (e.g. private browsing)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondaryDividers]);

  async function cancelSecondaryCheckin(id: string) {
    setCancelingSecondaryId(id);
    try {
      await fetch(`/api/admin/checkins/${id}`, { method: "DELETE" });
      setSecondaryCheckins((prev) => (prev ? prev.filter((c) => c.id !== id) : prev));
    } finally {
      setCancelingSecondaryId(null);
    }
  }

  function insertSecondaryDividerAfter(checkinId: string) {
    setSecondaryDividers((prev) => [
      ...prev,
      { id: crypto.randomUUID(), afterCheckinId: checkinId, position: "after", label: "" },
    ]);
  }
  function insertSecondaryDividerBefore(checkinId: string) {
    setSecondaryDividers((prev) => [
      ...prev,
      { id: crypto.randomUUID(), afterCheckinId: checkinId, position: "before", label: "" },
    ]);
  }
  function removeSecondaryDivider(id: string) {
    setSecondaryDividers((prev) => prev.filter((d) => d.id !== id));
  }
  function renameSecondaryDivider(id: string, label: string) {
    setSecondaryDividers((prev) => prev.map((d) => (d.id === id ? { ...d, label } : d)));
  }

  function insertDividerAfter(checkinId: string) {
    setDividers((prev) => [...prev, { id: crypto.randomUUID(), afterCheckinId: checkinId, position: "after", label: "" }]);
  }
  function insertDividerBefore(checkinId: string) {
    setDividers((prev) => [...prev, { id: crypto.randomUUID(), afterCheckinId: checkinId, position: "before", label: "" }]);
  }
  function removeDivider(id: string) {
    setDividers((prev) => prev.filter((d) => d.id !== id));
  }
  function renameDivider(id: string, label: string) {
    setDividers((prev) => prev.map((d) => (d.id === id ? { ...d, label } : d)));
  }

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
    setBackfillOpen(false);
    setBackfillDate("");
    setBackfillTime("");
    setBackfillError(null);
    setHistoryMonthFilter(null);
    fetch(`/api/admin/students/${student.id}/checkins`)
      .then((r) => r.json())
      .then((d) => {
        if (d.status !== "ok") return;
        setHistory((prev) => ({
          ...prev,
          [student.id]: { total: d.total, monthly: d.monthly, checkedInAt: d.checkedInAt },
        }));
      })
      .catch(() => {});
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

  async function addBackfillCheckin() {
    if (!activeStudent || !backfillDate || !backfillTime) return;
    setBackfillSaving(true);
    setBackfillError(null);
    try {
      const checkedInAt = kstWallClockToIso(backfillDate, backfillTime);
      const res = await fetch(`/api/admin/students/${activeStudent.id}/checkins`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkedInAt }),
      });
      const data = await res.json();
      if (data.status !== "single") {
        setBackfillError("추가하지 못했어요. 날짜/시간을 확인해주세요");
        return;
      }
      setHistory((prev) => {
        const h = prev[activeStudent.id];
        if (!h) return prev;
        const month = checkedInAt.slice(0, 7);
        const hasMonth = h.monthly.some((m) => m.month === month);
        return {
          ...prev,
          [activeStudent.id]: {
            total: h.total + 1,
            checkedInAt: [...h.checkedInAt, checkedInAt].sort().reverse(),
            monthly: (hasMonth
              ? h.monthly.map((m) => (m.month === month ? { ...m, count: m.count + 1 } : m))
              : [...h.monthly, { month, count: 1 }]
            ).sort((a, b) => b.month.localeCompare(a.month)),
          },
        };
      });
      setBackfillOpen(false);
      setBackfillDate("");
      setBackfillTime("");
    } catch {
      setBackfillError("추가하지 못했어요. 다시 시도해주세요");
    } finally {
      setBackfillSaving(false);
    }
  }

  async function insertQuickCheckinAt(newerTs: string | null, olderTs: string | null) {
    if (!quickAddStudent) return;
    setQuickAddSaving(true);
    setQuickAddError(null);
    try {
      const checkedInAt = computeGapTimestamp(newerTs, olderTs);
      const res = await fetch(`/api/admin/students/${quickAddStudent.id}/checkins`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkedInAt }),
      });
      const data = await res.json();
      if (data.status !== "single") {
        setQuickAddError("추가하지 못했어요. 다시 시도해주세요");
        return;
      }
      if (viewMode === "today") {
        setTodayCheckins((prev) => [
          { id: data.checkinId, studentId: quickAddStudent.id, studentName: quickAddStudent.name, checkedInAt },
          ...prev,
        ]);
        setCheckedToday((prev) => new Set(prev).add(quickAddStudent.id));
      } else {
        setSecondaryCheckins((prev) =>
          [
            ...(prev ?? []),
            {
              id: data.checkinId,
              studentId: quickAddStudent.id,
              studentName: quickAddStudent.name,
              phoneLast4: quickAddStudent.phone_last4,
              checkedInAt,
            },
          ].sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt))
        );
      }
      setQuickAddOpen(false);
      setQuickAddStudent(null);
      setQuickAddQuery("");
    } catch {
      setQuickAddError("추가하지 못했어요. 다시 시도해주세요");
    } finally {
      setQuickAddSaving(false);
    }
  }

  useEffect(() => {
    if (!draggingCheckinId) return;
    const EDGE = 120;
    const MAX_SPEED = 18;
    let clientY = -1;
    let rafId: number;

    function onDragOver(e: DragEvent) {
      clientY = e.clientY;
    }
    function tick() {
      if (clientY >= 0) {
        const h = window.innerHeight;
        if (clientY < EDGE) {
          window.scrollBy(0, -MAX_SPEED * (1 - clientY / EDGE));
        } else if (clientY > h - EDGE) {
          window.scrollBy(0, MAX_SPEED * (1 - (h - clientY) / EDGE));
        }
      }
      rafId = requestAnimationFrame(tick);
    }
    window.addEventListener("dragover", onDragOver);
    rafId = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      cancelAnimationFrame(rafId);
    };
  }, [draggingCheckinId]);

  async function moveCheckinTo(
    checkinId: string,
    newerTs: string | null,
    olderTs: string | null
  ) {
    setDragSaving(true);
    try {
      const checkedInAt = computeGapTimestamp(newerTs, olderTs);
      const res = await fetch(`/api/admin/checkins/${checkinId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkedInAt }),
      });
      const data = await res.json();
      if (data.status !== "ok") return;
      if (viewMode === "today") {
        setTodayCheckins((prev) =>
          prev
            .map((c) => (c.id === checkinId ? { ...c, checkedInAt } : c))
            .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt))
        );
      } else {
        setSecondaryCheckins((prev) =>
          (prev ?? [])
            .map((c) => (c.id === checkinId ? { ...c, checkedInAt } : c))
            .sort((a, b) => b.checkedInAt.localeCompare(a.checkedInAt))
        );
      }
    } finally {
      setDragSaving(false);
      setDraggingCheckinId(null);
      setDragOverGapId(null);
    }
  }

  async function reassignCheckinStudent(checkinId: string, student: Student) {
    setReassignSaving(true);
    try {
      const res = await fetch(`/api/admin/checkins/${checkinId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id }),
      });
      const data = await res.json();
      if (data.status !== "ok") return;
      setSecondaryCheckins((prev) =>
        (prev ?? []).map((c) =>
          c.id === checkinId
            ? { ...c, studentId: student.id, studentName: student.name, phoneLast4: student.phone_last4 }
            : c
        )
      );
      setReassigningCheckinId(null);
      setReassignQuery("");
    } finally {
      setReassignSaving(false);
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

  const checkinsByStudent = new Map<string, string[]>();
  for (const c of todayCheckins) {
    const times = checkinsByStudent.get(c.studentId);
    if (times) times.push(c.checkedInAt);
    else checkinsByStudent.set(c.studentId, [c.checkedInAt]);
  }

  const checkinsByStudentFull = new Map<string, Checkin[]>();
  for (const c of todayCheckins) {
    const arr = checkinsByStudentFull.get(c.studentId);
    if (arr) arr.push(c);
    else checkinsByStudentFull.set(c.studentId, [c]);
  }
  const checkinOrdinalById = new Map<string, number>();
  for (const studentCheckins of checkinsByStudentFull.values()) {
    studentCheckins
      .slice()
      .sort((a, b) => new Date(a.checkedInAt).getTime() - new Date(b.checkedInAt).getTime())
      .forEach((c, idx) => checkinOrdinalById.set(c.id, idx + 1));
  }

  const homePresent = todayCheckins
    .map((c) => {
      const student = list.find((s) => s.id === c.studentId);
      if (!student) return null;
      const checkinCount = (checkinsByStudent.get(c.studentId) ?? []).length;
      const checkinOrdinal = checkinOrdinalById.get(c.id) ?? 1;
      return { student, checkin: c, checkinCount, checkinOrdinal };
    })
    .filter(
      (x): x is { student: Student; checkin: Checkin; checkinCount: number; checkinOrdinal: number } => x !== null
    )
    .sort((a, b) => new Date(b.checkin.checkedInAt).getTime() - new Date(a.checkin.checkedInAt).getTime());
  const homeWaiting = [...list]
    .filter((s) => !checkedToday.has(s.id))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));

  const sortedDividers = dividers
    .map((d) => {
      const anchorIndex = homePresent.findIndex((p) => p.checkin.id === d.afterCheckinId);
      return { divider: d, anchorIndex, index: anchorIndex === -1 ? -1 : anchorIndex + (d.position === "before" ? 0 : 1) };
    })
    .filter((x) => x.anchorIndex !== -1)
    .sort((a, b) => a.index - b.index);
  const segmentCountById = new Map<string, number>();
  sortedDividers.forEach(({ divider, index }, i) => {
    const start = index;
    const end = i + 1 < sortedDividers.length ? sortedDividers[i + 1].index : homePresent.length;
    segmentCountById.set(divider.id, Math.max(0, end - start));
  });

  const homeSearch = query.trim().toLowerCase();
  const matchesHomeSearch = (s: Student) =>
    !homeSearch || s.name.toLowerCase().includes(homeSearch) || s.phone_last4.includes(homeSearch);
  const searchMatches = homeSearch ? homeWaiting.filter((s) => matchesHomeSearch(s)) : [];

  const presentStudentIds = new Set((secondaryCheckins ?? []).map((c) => c.studentId));
  const secondaryAbsentMatches =
    homeSearch && viewMode !== "today"
      ? list.filter((s) => matchesHomeSearch(s) && !presentStudentIds.has(s.id))
      : [];

  const secondaryList = (secondaryCheckins ?? []).filter(
    (c) =>
      !homeSearch ||
      c.studentName.toLowerCase().includes(homeSearch) ||
      c.phoneLast4.includes(homeSearch)
  );
  const sortedSecondaryDividers = secondaryDividers
    .map((d) => {
      const anchorIndex = secondaryList.findIndex((c) => c.id === d.afterCheckinId);
      return { divider: d, anchorIndex, index: anchorIndex === -1 ? -1 : anchorIndex + (d.position === "before" ? 0 : 1) };
    })
    .filter((x) => x.anchorIndex !== -1)
    .sort((a, b) => a.index - b.index);
  const secondarySegmentCountById = new Map<string, number>();
  sortedSecondaryDividers.forEach(({ divider, index }, i) => {
    const start = index;
    const end = i + 1 < sortedSecondaryDividers.length ? sortedSecondaryDividers[i + 1].index : secondaryList.length;
    secondarySegmentCountById.set(divider.id, Math.max(0, end - start));
  });

  const WEEKDAY_SHORT = ["일", "월", "화", "수", "목", "금", "토"];
  const dateTimeLabel = `${nowTick.getMonth() + 1}월 ${nowTick.getDate()}일 (${WEEKDAY_SHORT[nowTick.getDay()]}) ${String(nowTick.getHours()).padStart(2, "0")}:${String(nowTick.getMinutes()).padStart(2, "0")}`;

  const rosterRows = [...list]
    .filter((s) => homeSearch || rosterFilter === "all" || s.status === rosterFilter)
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
              alt="매치케어"
              width={28}
              height={28}
              className="size-7 shrink-0 rounded-lg object-cover"
            />
            <span
              className={`truncate text-[17px] font-bold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}
            >
              매치케어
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
                {viewMode === "today"
                  ? "오늘 출석"
                  : viewMode === "date"
                    ? `${viewDate.slice(5).replace("-", "/")} 출석`
                    : `${WEEKDAY_FULL[viewWeekday]}요일 출석`}
              </span>
              <div className="flex items-baseline gap-1">
                <span
                  className={`font-mono text-4xl font-black tracking-tight ${isDark ? "text-[#b7c4ff]" : "text-blue-600"}`}
                >
                  {viewMode === "today" ? todayCheckins.length : (secondaryCheckins?.length ?? 0)}
                </span>
                <span className={`text-sm font-medium ${isDark ? "text-gray-400" : "text-slate-500"}`}>명</span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {viewMode === "date" && (
              <input
                type="date"
                value={viewDate}
                max={todayStr}
                onChange={(e) => setViewDate(e.target.value || todayStr)}
                className={`h-9 rounded-lg px-2.5 text-xs font-semibold outline-none ${
                  isDark ? "bg-[#181b25] text-[#c3c5d9]" : "border border-slate-200 bg-white text-slate-600"
                }`}
              />
            )}
            <div
              className={`flex h-9 items-center gap-0.5 rounded-lg p-0.5 ${
                isDark ? "bg-[#181b25]" : "border border-slate-200 bg-white"
              }`}
            >
              {([
                { key: "today" as const, label: "오늘" },
                { key: "weekday" as const, label: "요일" },
                { key: "date" as const, label: "날짜" },
              ]).map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setViewMode(m.key)}
                  className={`rounded-md px-2 py-1 text-xs font-bold transition-colors ${
                    viewMode === m.key
                      ? isDark
                        ? "bg-[#0052ff] text-white"
                        : "bg-blue-600 text-white"
                      : isDark
                        ? "text-gray-400"
                        : "text-slate-500"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {viewMode === "weekday" && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {WEEKDAY_FULL.map((w, i) => (
              <button
                key={w}
                type="button"
                onClick={() => setViewWeekday(i)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  viewWeekday === i
                    ? isDark
                      ? "bg-[#0052ff] text-white"
                      : "bg-blue-600 text-white"
                    : isDark
                      ? "bg-[#181b25] text-gray-400"
                      : "border border-slate-200 bg-white text-slate-500"
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        )}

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
          {homeSearch && viewMode === "today" && (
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
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAddOpen(true);
                          setQuickAddStudent(s);
                          setQuickAddQuery("");
                          setQuery("");
                        }}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-all active:scale-95 ${
                          isDark ? "bg-[#262a34] text-[#c3c5d9] hover:text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        여기서 추가
                      </button>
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
                  </div>
                ))
              )}
            </div>
          )}
          {homeSearch && viewMode !== "today" && secondaryAbsentMatches.length > 0 && (
            <div
              className={`absolute top-14 left-0 z-40 flex max-h-56 w-full flex-col gap-1 overflow-y-auto rounded-xl p-2 shadow-2xl ${
                isDark ? "bg-[#262a34]" : "border border-slate-200 bg-white"
              }`}
            >
              <div
                className={`px-2 py-1 text-xs font-semibold uppercase ${isDark ? "text-gray-400" : "text-slate-400"}`}
              >
                이 목록엔 없는 원생
              </div>
              {secondaryAbsentMatches.map((s) => (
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
                    onClick={() => {
                      setQuickAddOpen(true);
                      setQuickAddStudent(s);
                      setQuickAddQuery("");
                      setQuery("");
                    }}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold shadow-sm transition-all active:scale-95 ${
                      isDark ? "bg-[#0052ff] text-white" : "bg-blue-600 text-white hover:bg-blue-700"
                    }`}
                  >
                    출석 추가
                  </button>
                </div>
              ))}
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

      {
        <div
          className={`sticky z-20 mt-3 pb-1 ${isDark ? "bg-[#0f131c]" : "bg-slate-50"}`}
          style={{ top: "calc(3.5rem + env(safe-area-inset-top))" }}
        >
          {!quickAddOpen ? (
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
                isDark ? "bg-[#181b25] text-[#c3c5d9] hover:text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Plus className="size-4" />
              빠진 출석 여기서 바로 추가
            </button>
          ) : (
            <div
              className={`flex flex-col gap-2 rounded-xl p-3 ${
                isDark ? "bg-[#181b25]" : "border border-slate-200 bg-white"
              }`}
            >
              {quickAddStudent ? (
                <div
                  className={`flex items-center justify-between rounded-lg px-3 py-2 ${
                    isDark ? "bg-[#0d111a]" : "bg-slate-50"
                  }`}
                >
                  <span className={`text-sm font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
                    {quickAddStudent.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickAddStudent(null);
                      setQuickAddQuery("");
                    }}
                    className={isDark ? "text-[#8d90a2] hover:text-white" : "text-slate-400 hover:text-slate-900"}
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Input
                    value={quickAddQuery}
                    onChange={(e) => setQuickAddQuery(e.target.value)}
                    placeholder="학생 이름 또는 뒷번호 검색"
                    className={
                      isDark
                        ? "border-[#333b4e] bg-[#0d111a] text-white placeholder:text-[#8d90a2]"
                        : "border-slate-200 bg-white text-slate-900"
                    }
                  />
                  {quickAddQuery.trim() && (
                    <div
                      className={`absolute z-10 mt-1 flex max-h-48 w-full flex-col gap-0.5 overflow-y-auto rounded-xl p-1 shadow-lg ${
                        isDark ? "bg-[#0d111a]" : "border border-slate-200 bg-white"
                      }`}
                    >
                      {list
                        .filter(
                          (s) =>
                            s.name.toLowerCase().includes(quickAddQuery.trim().toLowerCase()) ||
                            s.phone_last4.includes(quickAddQuery.trim())
                        )
                        .slice(0, 6)
                        .map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setQuickAddStudent(s);
                              setQuickAddQuery("");
                            }}
                            className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                              isDark ? "text-white hover:bg-[#181b25]" : "text-slate-900 hover:bg-slate-50"
                            }`}
                          >
                            <span className="font-bold">{s.name}</span>
                            <span className={`font-mono text-xs ${isDark ? "text-gray-500" : "text-slate-400"}`}>
                              {s.phone_last4}
                            </span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}
              {quickAddStudent ? (
                <>
                  <p className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-500"}`}>
                    아래 목록에서 <strong className={isDark ? "text-white" : "text-slate-900"}>{quickAddStudent.name}</strong>
                    님이 올 위치를 눌러주세요. 그 자리의 시간으로 자동 계산돼요.
                  </p>
                  {quickAddError && <p className="text-xs text-rose-500">{quickAddError}</p>}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setQuickAddOpen(false);
                      setQuickAddStudent(null);
                      setQuickAddQuery("");
                      setQuickAddError(null);
                    }}
                    disabled={quickAddSaving}
                  >
                    취소
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setQuickAddOpen(false);
                    setQuickAddQuery("");
                    setQuickAddError(null);
                  }}
                >
                  취소
                </Button>
              )}
            </div>
          )}
        </div>
      }

      <div className="mt-1 flex flex-col gap-1 pb-6">
        {viewMode !== "today" ? (
          secondaryLoading ? (
            <p className={`py-8 text-center text-sm ${isDark ? "text-gray-500" : "text-slate-400"}`}>
              불러오는 중...
            </p>
          ) : (secondaryCheckins ?? []).length === 0 ? (
            <div
              className={`my-2 flex flex-col items-center justify-center rounded-2xl p-8 text-center ${
                isDark ? "bg-[#0a0e17]" : "border border-slate-200 bg-white"
              }`}
            >
              <p className={`text-sm ${isDark ? "text-gray-400" : "text-slate-500"}`}>
                {viewMode === "date" ? "이 날짜엔 출석 기록이 없어요" : "이 요일엔 출석 기록이 없어요"}
              </p>
            </div>
          ) : secondaryList.length === 0 ? (
            <div
              className={`my-2 flex flex-col items-center justify-center rounded-2xl p-8 text-center ${
                isDark ? "bg-[#0a0e17]" : "border border-slate-200 bg-white"
              }`}
            >
              <p className={`text-sm ${isDark ? "text-gray-400" : "text-slate-500"}`}>
                검색과 일치하는 출석 기록이 없어요
              </p>
            </div>
          ) : (
            <>
              {quickAddOpen && quickAddStudent && (
                <button
                  type="button"
                  onClick={() => insertQuickCheckinAt(null, secondaryList[0]?.checkedInAt ?? null)}
                  disabled={quickAddSaving}
                  className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs font-bold transition-colors disabled:opacity-40 ${
                    isDark
                      ? "border-[#0052ff]/40 text-[#b7c4ff] hover:bg-[#0052ff]/10"
                      : "border-blue-300 text-blue-600 hover:bg-blue-50"
                  }`}
                >
                  <Plus className="size-3.5" />
                  {quickAddStudent.name} 여기에 추가
                </button>
              )}
              {draggingCheckinId && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverGapId("top");
                  }}
                  onDragLeave={() => setDragOverGapId(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    moveCheckinTo(draggingCheckinId, null, secondaryList[0]?.checkedInAt ?? null);
                  }}
                  className={`my-1 flex h-8 w-full items-center justify-center rounded-lg border border-dashed text-xs font-bold transition-colors ${
                    dragOverGapId === "top"
                      ? isDark
                        ? "border-emerald-400 bg-emerald-500/10 text-emerald-300"
                        : "border-emerald-500 bg-emerald-50 text-emerald-600"
                      : isDark
                        ? "border-[#434656]/60 text-gray-500"
                        : "border-slate-300 text-slate-400"
                  }`}
                >
                  여기로 이동
                </div>
              )}
              {!draggingCheckinId &&
                !(quickAddOpen && quickAddStudent) &&
                secondaryList.length > 0 &&
                !secondaryDividers.some(
                  (d) => d.afterCheckinId === secondaryList[0].id && d.position === "before"
                ) && (
                  <button
                    type="button"
                    title="여기에 구분선 추가"
                    onClick={() => insertSecondaryDividerBefore(secondaryList[0].id)}
                    className="group/add relative h-2.5 w-full"
                  >
                    <span
                      className={`absolute inset-x-1 top-1/2 h-px -translate-y-1/2 transition-colors ${
                        isDark ? "group-hover/add:bg-[#434656]/60" : "group-hover/add:bg-slate-300"
                      }`}
                    />
                    <span className="absolute top-1/2 left-1/2 flex size-4 -translate-x-1/2 -translate-y-1/2 scale-0 items-center justify-center rounded-full bg-[#0052ff] text-white opacity-0 transition-all group-hover/add:scale-100 group-hover/add:opacity-100">
                      <Plus className="size-2.5" />
                    </span>
                  </button>
                )}
              {secondaryList.map((c, i) => (
              <div key={c.id} className="flex flex-col">
                {secondaryDividers
                  .filter((d) => d.afterCheckinId === c.id && d.position === "before")
                  .map((d) => (
                    <div key={d.id} className="group/divider relative my-1.5 flex items-center gap-2 px-1">
                      <div className={`h-px flex-1 ${isDark ? "bg-[#434656]/60" : "bg-slate-300"}`} />
                      <input
                        value={d.label}
                        onChange={(e) => renameSecondaryDivider(d.id, e.target.value)}
                        placeholder="구간 이름"
                        className={`w-32 shrink-0 bg-transparent text-center text-[11px] font-semibold outline-none placeholder:font-normal ${
                          isDark ? "text-gray-400 placeholder:text-gray-600" : "text-slate-500 placeholder:text-slate-400"
                        }`}
                      />
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          isDark ? "bg-[#0052ff]/20 text-[#b7c4ff]" : "bg-blue-50 text-blue-600"
                        }`}
                      >
                        {secondarySegmentCountById.get(d.id) ?? 0}명
                      </span>
                      <div className={`h-px flex-1 ${isDark ? "bg-[#434656]/60" : "bg-slate-300"}`} />
                      <button
                        type="button"
                        title="구분선 삭제"
                        onClick={() => removeSecondaryDivider(d.id)}
                        className="shrink-0 text-rose-400/60 transition-colors hover:text-rose-400"
                      >
                        <X className="size-3.5 text-rose-400" />
                      </button>
                    </div>
                  ))}
                <div
                  draggable={!dragSaving}
                  onDragStart={() => setDraggingCheckinId(c.id)}
                  onDragEnd={() => {
                    setDraggingCheckinId(null);
                    setDragOverGapId(null);
                  }}
                  className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 ${
                    draggingCheckinId === c.id ? "opacity-40" : ""
                  } ${isDark ? "bg-[#181b25]" : "border border-slate-200/80 bg-white"}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <GripVertical className={`size-4 shrink-0 cursor-grab ${isDark ? "text-[#434656]" : "text-slate-300"}`} />
                    <span className={`font-mono text-xs font-bold ${isDark ? "text-gray-500" : "text-slate-400"}`}>
                      {viewMode === "weekday"
                        ? new Date(c.checkedInAt).toLocaleString("ko-KR", {
                            month: "2-digit",
                            day: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : new Date(c.checkedInAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <div
                      className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarColor(c.studentId).bg} ${avatarColor(c.studentId).text}`}
                    >
                      {c.studentName[0]}
                    </div>
                    <span className={`truncate text-base font-extrabold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}>
                      {c.studentName}
                    </span>
                    {(() => {
                      const level = list.find((s) => s.id === c.studentId)?.custom_fields?.["급수"];
                      return typeof level === "string" && level.trim() ? (
                        <span
                          title="급수"
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold ${
                            isDark ? "bg-[#31353f] text-[#b7c4ff]" : "bg-blue-50 text-blue-600"
                          }`}
                        >
                          {level.trim()}
                        </span>
                      ) : null;
                    })()}
                    <span className={`font-mono text-xs ${isDark ? "text-gray-500" : "text-slate-400"}`}>
                      {c.phoneLast4}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      title="원생 변경"
                      onClick={() => {
                        setReassigningCheckinId(reassigningCheckinId === c.id ? null : c.id);
                        setReassignQuery("");
                      }}
                      className={`flex items-center justify-center p-1 transition-colors ${
                        isDark ? "text-[#434656] hover:text-[#b7c4ff]" : "text-slate-300 hover:text-blue-600"
                      }`}
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      title="체크인 취소"
                      disabled={cancelingSecondaryId === c.id}
                      onClick={() => cancelSecondaryCheckin(c.id)}
                      className={`flex items-center justify-center p-1 transition-colors disabled:opacity-40 ${
                        isDark ? "text-[#434656] hover:text-rose-400" : "text-slate-300 hover:text-rose-500"
                      }`}
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>

                {reassigningCheckinId === c.id && (
                  <div
                    className={`my-1.5 flex flex-col gap-1.5 rounded-xl p-3 ${
                      isDark ? "bg-[#181b25]" : "border border-slate-200 bg-white"
                    }`}
                  >
                    <Input
                      autoFocus
                      value={reassignQuery}
                      onChange={(e) => setReassignQuery(e.target.value)}
                      placeholder="원생 이름 또는 뒷번호 검색"
                      className={
                        isDark
                          ? "border-[#333b4e] bg-[#0d111a] text-white placeholder:text-[#8d90a2]"
                          : "border-slate-200 bg-white text-slate-900"
                      }
                    />
                    <div className="flex max-h-40 flex-col gap-0.5 overflow-y-auto">
                      {(reassignQuery.trim()
                        ? list.filter(
                            (s) =>
                              s.name.toLowerCase().includes(reassignQuery.trim().toLowerCase()) ||
                              s.phone_last4.includes(reassignQuery.trim())
                          )
                        : list.filter((s) => s.phone_last4 === c.phoneLast4)
                      )
                        .slice(0, 8)
                        .map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            disabled={reassignSaving}
                            onClick={() => reassignCheckinStudent(c.id, s)}
                            className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors disabled:opacity-40 ${
                              s.id === c.studentId
                                ? isDark
                                  ? "bg-[#0052ff]/20 text-[#b7c4ff]"
                                  : "bg-blue-50 text-blue-600"
                                : isDark
                                  ? "text-white hover:bg-[#262a34]"
                                  : "text-slate-900 hover:bg-slate-50"
                            }`}
                          >
                            <span className="font-bold">{s.name}</span>
                            <span className={`font-mono text-xs ${isDark ? "text-gray-500" : "text-slate-400"}`}>
                              {s.phone_last4}
                            </span>
                          </button>
                        ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setReassigningCheckinId(null)}
                      className={`text-xs font-semibold ${isDark ? "text-[#8d90a2] hover:text-white" : "text-slate-400 hover:text-slate-900"}`}
                    >
                      취소
                    </button>
                  </div>
                )}

                {secondaryDividers
                  .filter((d) => d.afterCheckinId === c.id && d.position === "after")
                  .map((d) => (
                    <div key={d.id} className="group/divider relative my-1.5 flex items-center gap-2 px-1">
                      <div className={`h-px flex-1 ${isDark ? "bg-[#434656]/60" : "bg-slate-300"}`} />
                      <input
                        value={d.label}
                        onChange={(e) => renameSecondaryDivider(d.id, e.target.value)}
                        placeholder="구간 이름"
                        className={`w-32 shrink-0 bg-transparent text-center text-[11px] font-semibold outline-none placeholder:font-normal ${
                          isDark ? "text-gray-400 placeholder:text-gray-600" : "text-slate-500 placeholder:text-slate-400"
                        }`}
                      />
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          isDark ? "bg-[#0052ff]/20 text-[#b7c4ff]" : "bg-blue-50 text-blue-600"
                        }`}
                      >
                        {secondarySegmentCountById.get(d.id) ?? 0}명
                      </span>
                      <div className={`h-px flex-1 ${isDark ? "bg-[#434656]/60" : "bg-slate-300"}`} />
                      <button
                        type="button"
                        title="구분선 삭제"
                        onClick={() => removeSecondaryDivider(d.id)}
                        className="shrink-0 text-rose-400/60 transition-colors hover:text-rose-400"
                      >
                        <X className="size-3.5 text-rose-400" />
                      </button>
                    </div>
                  ))}

                {draggingCheckinId && draggingCheckinId !== c.id ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverGapId(c.id);
                    }}
                    onDragLeave={() => setDragOverGapId(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      moveCheckinTo(draggingCheckinId, c.checkedInAt, secondaryList[i + 1]?.checkedInAt ?? null);
                    }}
                    className={`my-1 flex h-8 w-full items-center justify-center rounded-lg border border-dashed text-xs font-bold transition-colors ${
                      dragOverGapId === c.id
                        ? isDark
                          ? "border-emerald-400 bg-emerald-500/10 text-emerald-300"
                          : "border-emerald-500 bg-emerald-50 text-emerald-600"
                        : isDark
                          ? "border-[#434656]/60 text-gray-500"
                          : "border-slate-300 text-slate-400"
                    }`}
                  >
                    여기로 이동
                  </div>
                ) : draggingCheckinId === c.id ? null : quickAddOpen && quickAddStudent ? (
                  <button
                    type="button"
                    onClick={() => insertQuickCheckinAt(c.checkedInAt, secondaryList[i + 1]?.checkedInAt ?? null)}
                    disabled={quickAddSaving}
                    className={`my-1 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs font-bold transition-colors disabled:opacity-40 ${
                      isDark
                        ? "border-[#0052ff]/40 text-[#b7c4ff] hover:bg-[#0052ff]/10"
                        : "border-blue-300 text-blue-600 hover:bg-blue-50"
                    }`}
                  >
                    <Plus className="size-3.5" />
                    {quickAddStudent.name} 여기에 추가
                  </button>
                ) : (
                  <button
                    type="button"
                    title="여기에 구분선 추가"
                    onClick={() => insertSecondaryDividerAfter(c.id)}
                    className="group/add relative h-2.5 w-full"
                  >
                    <span
                      className={`absolute inset-x-1 top-1/2 h-px -translate-y-1/2 transition-colors ${
                        isDark ? "group-hover/add:bg-[#434656]/60" : "group-hover/add:bg-slate-300"
                      }`}
                    />
                    <span
                      className="absolute top-1/2 left-1/2 flex size-4 -translate-x-1/2 -translate-y-1/2 scale-0 items-center justify-center rounded-full bg-[#0052ff] text-white opacity-0 transition-all group-hover/add:scale-100 group-hover/add:opacity-100"
                    >
                      <Plus className="size-2.5" />
                    </span>
                  </button>
                )}
              </div>
              ))}
            </>
          )
        ) : homePresent.length === 0 ? (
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
          <>
            {draggingCheckinId ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverGapId("top");
                }}
                onDragLeave={() => setDragOverGapId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  moveCheckinTo(draggingCheckinId, null, homePresent[0]?.checkin.checkedInAt ?? null);
                }}
                className={`my-1 flex h-8 w-full items-center justify-center rounded-lg border border-dashed text-xs font-bold transition-colors ${
                  dragOverGapId === "top"
                    ? isDark
                      ? "border-emerald-400 bg-emerald-500/10 text-emerald-300"
                      : "border-emerald-500 bg-emerald-50 text-emerald-600"
                    : isDark
                      ? "border-[#434656]/60 text-gray-500"
                      : "border-slate-300 text-slate-400"
                }`}
              >
                여기로 이동
              </div>
            ) : quickAddOpen && quickAddStudent ? (
              <button
                type="button"
                onClick={() => insertQuickCheckinAt(null, homePresent[0]?.checkin.checkedInAt ?? null)}
                disabled={quickAddSaving}
                className={`my-1 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs font-bold transition-colors disabled:opacity-40 ${
                  isDark
                    ? "border-[#0052ff]/40 text-[#b7c4ff] hover:bg-[#0052ff]/10"
                    : "border-blue-300 text-blue-600 hover:bg-blue-50"
                }`}
              >
                <Plus className="size-3.5" />
                {quickAddStudent.name} 여기에 추가
              </button>
            ) : (
              homePresent.length > 0 &&
              !dividers.some((d) => d.afterCheckinId === homePresent[0].checkin.id && d.position === "before") && (
                <button
                  type="button"
                  title="여기에 구분선 추가"
                  onClick={() => insertDividerBefore(homePresent[0].checkin.id)}
                  className="group/add relative h-2.5 w-full"
                >
                  <span
                    className={`absolute inset-x-1 top-1/2 h-px -translate-y-1/2 transition-colors ${
                      isDark ? "group-hover/add:bg-[#434656]/60" : "group-hover/add:bg-slate-300"
                    }`}
                  />
                  <span className="absolute top-1/2 left-1/2 flex size-4 -translate-x-1/2 -translate-y-1/2 scale-0 items-center justify-center rounded-full bg-[#0052ff] text-white opacity-0 transition-all group-hover/add:scale-100 group-hover/add:opacity-100">
                    <Plus className="size-2.5" />
                  </span>
                </button>
              )
            )}
            {homePresent.map(({ student: s, checkin, checkinCount, checkinOrdinal }, i) => {
            const isExpanded = expandedCheckinId === checkin.id;
            const isFirst = i === 0;
            return (
              <div key={checkin.id} className="flex flex-col">
                {dividers
                  .filter((d) => d.afterCheckinId === checkin.id && d.position === "before")
                  .map((d) => (
                    <div key={d.id} className="group/divider relative my-1.5 flex items-center gap-2 px-1">
                      <div className={`h-px flex-1 ${isDark ? "bg-[#434656]/60" : "bg-slate-300"}`} />
                      <input
                        value={d.label}
                        onChange={(e) => renameDivider(d.id, e.target.value)}
                        placeholder="구간 이름"
                        className={`w-40 shrink-0 bg-transparent text-center text-[11px] font-semibold outline-none placeholder:font-normal ${
                          isDark ? "text-gray-400 placeholder:text-gray-600" : "text-slate-500 placeholder:text-slate-400"
                        }`}
                      />
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          isDark ? "bg-[#0052ff]/20 text-[#b7c4ff]" : "bg-blue-50 text-blue-600"
                        }`}
                      >
                        {segmentCountById.get(d.id) ?? 0}명
                      </span>
                      <div className={`h-px flex-1 ${isDark ? "bg-[#434656]/60" : "bg-slate-300"}`} />
                      <button
                        type="button"
                        title="구분선 삭제"
                        onClick={() => removeDivider(d.id)}
                        className="shrink-0 text-rose-400/60 transition-colors hover:text-rose-400"
                      >
                        <X className="size-3.5 text-rose-400" />
                      </button>
                    </div>
                  ))}
                <div
                  draggable={!dragSaving}
                  onDragStart={() => setDraggingCheckinId(checkin.id)}
                  onDragEnd={() => {
                    setDraggingCheckinId(null);
                    setDragOverGapId(null);
                  }}
                  onClick={() => startEditStudent(s)}
                  className={`group relative flex cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 transition-all ${
                    draggingCheckinId === checkin.id ? "opacity-40" : ""
                  } ${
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
                    <GripVertical className={`size-4 shrink-0 cursor-grab ${isDark ? "text-[#434656]" : "text-slate-300"}`} />
                    <span
                      className={`font-mono text-xs font-bold ${
                        isFirst ? (isDark ? "text-[#b7c4ff]" : "text-blue-600") : isDark ? "text-gray-500" : "text-slate-400"
                      }`}
                    >
                      {new Date(checkin.checkedInAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <div
                      className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarColor(s.id).bg} ${avatarColor(s.id).text}`}
                    >
                      {s.name[0]}
                    </div>
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className={`truncate text-base font-extrabold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}>
                        {s.name}
                      </span>
                      {typeof s.custom_fields?.["급수"] === "string" && (s.custom_fields["급수"] as string).trim() && (
                        <span
                          title="급수"
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold ${
                            isDark ? "bg-[#31353f] text-[#b7c4ff]" : "bg-blue-50 text-blue-600"
                          }`}
                        >
                          {(s.custom_fields["급수"] as string).trim()}
                        </span>
                      )}
                      <span className={`font-mono text-xs ${isDark ? "text-gray-500" : "text-slate-400"}`}>
                        {s.phone_last4}
                      </span>
                      {checkinCount > 1 && (
                        <span
                          title="오늘 여러 번 출석 체크됨"
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${ordinalBadgeClasses(checkinOrdinal, isDark)}`}
                        >
                          {checkinOrdinal}회차
                        </span>
                      )}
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
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedCheckinId(isExpanded ? null : checkin.id);
                      }}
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
                            disabled={cancelingCheckinId === checkin.id}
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
                          <AlertDialogAction onClick={() => cancelCheckin(checkin)}>
                            체크인 취소
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                )}

                {dividers
                  .filter((d) => d.afterCheckinId === checkin.id && d.position === "after")
                  .map((d) => (
                    <div key={d.id} className="group/divider relative my-1.5 flex items-center gap-2 px-1">
                      <div className={`h-px flex-1 ${isDark ? "bg-[#434656]/60" : "bg-slate-300"}`} />
                      <input
                        value={d.label}
                        onChange={(e) => renameDivider(d.id, e.target.value)}
                        placeholder="구간 이름"
                        className={`w-40 shrink-0 bg-transparent text-center text-[11px] font-semibold outline-none placeholder:font-normal ${
                          isDark ? "text-gray-400 placeholder:text-gray-600" : "text-slate-500 placeholder:text-slate-400"
                        }`}
                      />
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          isDark ? "bg-[#0052ff]/20 text-[#b7c4ff]" : "bg-blue-50 text-blue-600"
                        }`}
                      >
                        {segmentCountById.get(d.id) ?? 0}명
                      </span>
                      <div className={`h-px flex-1 ${isDark ? "bg-[#434656]/60" : "bg-slate-300"}`} />
                      <button
                        type="button"
                        title="구분선 삭제"
                        onClick={() => removeDivider(d.id)}
                        className="shrink-0 text-rose-400/60 transition-colors hover:text-rose-400"
                      >
                        <X className="size-3.5 text-rose-400" />
                      </button>
                    </div>
                  ))}

                {draggingCheckinId && draggingCheckinId !== checkin.id ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverGapId(checkin.id);
                    }}
                    onDragLeave={() => setDragOverGapId(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      moveCheckinTo(draggingCheckinId, checkin.checkedInAt, homePresent[i + 1]?.checkin.checkedInAt ?? null);
                    }}
                    className={`my-1 flex h-8 w-full items-center justify-center rounded-lg border border-dashed text-xs font-bold transition-colors ${
                      dragOverGapId === checkin.id
                        ? isDark
                          ? "border-emerald-400 bg-emerald-500/10 text-emerald-300"
                          : "border-emerald-500 bg-emerald-50 text-emerald-600"
                        : isDark
                          ? "border-[#434656]/60 text-gray-500"
                          : "border-slate-300 text-slate-400"
                    }`}
                  >
                    여기로 이동
                  </div>
                ) : draggingCheckinId === checkin.id ? null : quickAddOpen && quickAddStudent ? (
                  <button
                    type="button"
                    onClick={() => insertQuickCheckinAt(checkin.checkedInAt, homePresent[i + 1]?.checkin.checkedInAt ?? null)}
                    disabled={quickAddSaving}
                    className={`my-1 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs font-bold transition-colors disabled:opacity-40 ${
                      isDark
                        ? "border-[#0052ff]/40 text-[#b7c4ff] hover:bg-[#0052ff]/10"
                        : "border-blue-300 text-blue-600 hover:bg-blue-50"
                    }`}
                  >
                    <Plus className="size-3.5" />
                    {quickAddStudent.name} 여기에 추가
                  </button>
                ) : (
                  <button
                    type="button"
                    title="여기에 구분선 추가"
                    onClick={() => insertDividerAfter(checkin.id)}
                    className="group/add relative h-2.5 w-full"
                  >
                    <span
                      className={`absolute inset-x-1 top-1/2 h-px -translate-y-1/2 transition-colors ${
                        isDark ? "group-hover/add:bg-[#434656]/60" : "group-hover/add:bg-slate-300"
                      }`}
                    />
                    <span
                      className={`absolute top-1/2 left-1/2 flex size-4 -translate-x-1/2 -translate-y-1/2 scale-0 items-center justify-center rounded-full bg-[#0052ff] text-white opacity-0 transition-all group-hover/add:scale-100 group-hover/add:opacity-100`}
                    >
                      <Plus className="size-2.5" />
                    </span>
                  </button>
                )}
              </div>
            );
            })}
          </>
        )}
      </div>

      </>
      )}

      {activeTab === "roster" && (
      <>
      <div className="flex items-center justify-between gap-2 pt-4 pb-2">
        <div className="flex items-baseline gap-1.5">
          <span className={`text-2xl font-extrabold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}>
            {rosterFilter === "all" ? "전체" : rosterFilter === "active" ? "재원" : "휴원"}
          </span>
          <span className={`text-2xl font-extrabold ${isDark ? "text-blue-400" : "text-blue-600"}`}>
            {rosterFilter === "all"
              ? list.length
              : list.filter((s) => s.status === rosterFilter).length}
          </span>
          <span className={`text-xs font-medium ${isDark ? "text-gray-400" : "text-slate-500"}`}>명</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSheetSyncOpen(true);
              resetSheetSyncState();
              if (rosterSheetUrl) fetchRosterSheet(rosterSheetUrl);
            }}
            className={`flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-bold transition-colors ${
              isDark ? "bg-[#181b25] text-[#c3c5d9] hover:text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <FileSpreadsheet className="size-4" />
            시트 동기화
          </button>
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
                onClick={() => startEditStudent(s)}
                className={`flex h-11 cursor-pointer items-center justify-between rounded-lg px-3 transition-colors ${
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

        <a
          href="/admin/feedback"
          className={`flex items-center justify-between gap-3 rounded-xl p-4 shadow-sm transition ${
            isDark
              ? "border border-white/[0.06] bg-[#1c1f29] hover:bg-[#232735]"
              : "border border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <div className="flex items-center gap-2">
            <ClipboardList className={`size-5 ${isDark ? "text-[#8ef0b6]" : "text-emerald-600"}`} />
            <div>
              <h3 className={`text-[16px] font-bold ${isDark ? "text-white" : "text-slate-900"}`}>피드백 관리</h3>
              <p className={`text-xs ${isDark ? "text-gray-400" : "text-slate-500"}`}>강사 입력 모아 학부모에게 발송</p>
            </div>
          </div>
          <ChevronRight className={`size-5 ${isDark ? "text-gray-500" : "text-slate-400"}`} />
        </a>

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
          </div>
          <p className={`text-sm leading-relaxed ${isDark ? "text-gray-400" : "text-slate-500"}`}>
            태블릿 브라우저에 띄워둘 전용 출결 화면 링크입니다.{" "}
            {checkinMode === "phone_last4" ? "전화번호 뒷자리 4자리로" : "이름 초성 검색으로"} 즉시 체크됩니다.
          </p>
          <div
            className={`grid grid-cols-2 gap-1 rounded-xl border p-1 ${
              isDark ? "border-white/[0.06] bg-[#0a0e17]" : "border-slate-200 bg-slate-50"
            }`}
          >
            {(
              [
                { mode: "phone_last4" as const, label: "전화번호 뒷 4자리" },
                { mode: "chosung" as const, label: "이름 초성" },
              ]
            ).map((opt) => {
              const selected = checkinMode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  disabled={modeSaving}
                  onClick={() => changeCheckinMode(opt.mode)}
                  className={`rounded-lg py-2 text-sm font-medium transition-all disabled:opacity-60 ${
                    selected
                      ? isDark
                        ? "bg-[#0052ff] font-bold text-white shadow-sm"
                        : "bg-blue-600 font-bold text-white shadow-sm"
                      : isDark
                        ? "text-gray-400 hover:text-white"
                        : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={copyLink}
              className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-bold shadow-sm transition-all active:scale-[0.98] ${
                isDark ? "bg-[#0052ff] text-white" : "bg-blue-600 text-white hover:bg-blue-700"
              }`}
            >
              <Copy className="size-[18px]" />
              {copied ? "복사 완료!" : "키오스크 링크 복사"}
            </button>
            <a
              href={kioskUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex h-11 w-28 shrink-0 items-center justify-center gap-1.5 rounded-lg text-sm font-bold shadow-sm transition-all active:scale-[0.98] ${
                isDark
                  ? "bg-[#262a34] text-[#b7c4ff] hover:bg-[#2d323f]"
                  : "bg-blue-50 text-blue-600 hover:bg-blue-100"
              }`}
            >
              <ExternalLink className="size-[18px]" />
              바로 열기
            </a>
          </div>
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
              추후 공개 예정
            </span>
          </div>
          <div
            className={`flex items-center gap-2.5 rounded-lg p-3 ${
              isDark ? "border border-white/[0.04] bg-[#131926]" : "border border-slate-100 bg-slate-50"
            }`}
          >
            <Zap className={`size-[18px] shrink-0 ${isDark ? "text-amber-300" : "text-amber-500"}`} />
            <span className={`text-sm leading-snug ${isDark ? "text-white" : "text-slate-800"}`}>
              아이 등·하원 터치 시 1초 만에 학부모 카카오톡 알림 전송 (추후 공개 예정)
            </span>
          </div>
        </div>

        {academy.role === "owner" && canManageTeam(academy) && (
          <div
            className={`flex flex-col gap-1 rounded-xl p-2 shadow-sm ${
              isDark ? "border border-white/[0.06] bg-[#1c1f29]" : "border border-slate-200 bg-white"
            }`}
          >
            <h3
              className={`px-2 pt-1.5 pb-1 text-[13px] font-bold tracking-wide uppercase ${isDark ? "text-gray-500" : "text-slate-400"}`}
            >
              학원 관리
            </h3>
            <button
              type="button"
              onClick={() => setTeamManageOpen(true)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                isDark ? "text-gray-300 hover:bg-[#262a34] hover:text-white" : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Users className={`size-[18px] ${isDark ? "text-gray-500" : "text-slate-400"}`} />
              팀원 관리
            </button>
          </div>
        )}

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
          side="right"
          showCloseButton={false}
          className={`w-full gap-0 sm:max-w-md ${
            isDark ? "border-[#293244] bg-[#131823] text-white" : "border-slate-200 bg-white text-slate-900"
          }`}
        >
          {activeStudent && (
            <>
              <div
                className={`flex items-center justify-between border-b px-4 py-3.5 ${
                  isDark ? "border-[#293244]" : "border-slate-200"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveStudent(null)}
                  className={isDark ? "text-[#c3c5d9] hover:text-white" : "text-slate-500 hover:text-slate-900"}
                >
                  <X className="size-5" />
                </button>
                <span className={`text-base font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
                  원생 상세 관리
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <button
                        type="button"
                        className={isDark ? "text-[#c3c5d9] hover:text-white" : "text-slate-500 hover:text-slate-900"}
                      >
                        <MoreVertical className="size-5" />
                      </button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    {canUseAiFeedback(academy) ? (
                      <DropdownMenuItem onClick={() => openComposer(activeStudent, "regular_feedback")}>
                        <Sparkles className="size-4" />
                        메시지 작성
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem disabled>표시할 메뉴가 없어요</DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className="flex flex-col gap-4 overflow-y-auto px-4 py-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`text-2xl font-extrabold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}>
                        {activeStudent.name}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-xs font-bold ${
                          isDark ? "bg-[#262a34] text-[#c3c5d9]" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        #{activeStudent.phone_last4}
                      </span>
                    </div>
                    <span
                      className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
                        activeStudent.status === "paused"
                          ? isDark
                            ? "bg-[#31353f] text-[#c3c5d9]"
                            : "bg-slate-100 text-slate-600"
                          : isDark
                            ? "bg-emerald-500/10 text-emerald-400"
                            : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      <span
                        className={`size-1.5 rounded-full ${
                          activeStudent.status === "paused" ? "bg-slate-400" : "bg-emerald-400"
                        }`}
                      />
                      {activeStudent.status === "paused" ? "휴원생" : "재원생"}
                    </span>
                  </div>
                  <p className={`mt-1 text-sm ${isDark ? "text-[#8d90a2]" : "text-slate-500"}`}>
                    {[classes.find((c) => c.id === editClassId)?.name, editLevel].filter(Boolean).join(" · ") ||
                      "반 미배정"}
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span
                    className={`text-xs font-bold tracking-wide uppercase ${isDark ? "text-[#8d90a2]" : "text-slate-500"}`}
                  >
                    기본 정보
                  </span>
                  <div
                    className={`flex flex-col gap-3 rounded-xl p-3 ${
                      isDark ? "bg-[#0d111a]" : "border border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1">
                          <Label className={`text-sm font-medium ${isDark ? "text-[#c3c5d9]" : "text-slate-700"}`}>
                            학부모 전화번호
                          </Label>
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <button
                                  type="button"
                                  className={`flex size-3.5 items-center justify-center rounded-full border text-[9px] font-bold ${
                                    isDark
                                      ? "border-[#8d90a2] text-[#8d90a2] hover:border-white hover:text-white"
                                      : "border-slate-400 text-slate-400 hover:border-slate-600 hover:text-slate-600"
                                  }`}
                                >
                                  ?
                                </button>
                              }
                            />
                            <TooltipContent>구글시트 명단 동기화로 관리돼요</TooltipContent>
                          </Tooltip>
                        </div>
                        <span className={`text-xs font-medium ${isDark ? "text-blue-400" : "text-blue-600"}`}>
                          키오스크 뒤 4자리 매칭
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-baseline gap-1.5 font-mono text-lg font-bold">
                        {editPhone.split("-").map((part, i, arr) =>
                          i === arr.length - 1 ? (
                            <span
                              key={i}
                              className={`rounded-md px-1.5 ${
                                isDark ? "bg-blue-500/20 text-blue-400" : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {part}
                            </span>
                          ) : (
                            <span key={i} className={isDark ? "text-white" : "text-slate-900"}>
                              {part}
                            </span>
                          )
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex flex-col gap-1.5">
                        <Label className={`text-sm font-medium ${isDark ? "text-[#c3c5d9]" : "text-slate-700"}`}>
                          소속 반
                        </Label>
                        <Select
                          value={editClassId || "none"}
                          onValueChange={(v) => setEditClassId(v === "none" ? "" : (v as string))}
                        >
                          <SelectTrigger
                            className={`w-full ${
                              isDark ? "border-[#333b4e] bg-[#0d111a] text-white" : "border-slate-200 bg-white text-slate-900"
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
                          수련 레벨
                        </Label>
                        <Select
                          value={editLevel || "none"}
                          onValueChange={(v) => setEditLevel(v === "none" ? "" : (v as string))}
                        >
                          <SelectTrigger
                            className={`w-full ${
                              isDark ? "border-[#333b4e] bg-[#0d111a] text-white" : "border-slate-200 bg-white text-slate-900"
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
                  </div>
                </div>

                {(() => {
                  const h = history[activeStudent.id];
                  const currentMonthKey = new Date().toISOString().slice(0, 7);
                  const thisMonthCount = h?.monthly.find((m) => m.month === currentMonthKey)?.count ?? 0;
                  const mostRecent = h?.checkedInAt[0];
                  return (
                    <div className="flex flex-col gap-1.5">
                      <span
                        className={`text-xs font-bold tracking-wide uppercase ${isDark ? "text-[#8d90a2]" : "text-slate-500"}`}
                      >
                        {Number(currentMonthKey.split("-")[1])}월 출결 기록
                      </span>
                      <div
                        className={`flex flex-col gap-3 rounded-xl p-3 ${
                          isDark ? "bg-[#0d111a]" : "border border-slate-200 bg-slate-50"
                        }`}
                      >
                        {h ? (
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <p className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-500"}`}>이번 달 출석</p>
                              <p className={`text-xl font-extrabold ${isDark ? "text-white" : "text-slate-900"}`}>
                                {thisMonthCount}회
                              </p>
                            </div>
                            <div>
                              <p className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-500"}`}>총 출석</p>
                              <p className={`text-xl font-extrabold ${isDark ? "text-white" : "text-slate-900"}`}>
                                {h.total}회
                              </p>
                            </div>
                            <div className="col-span-2">
                              <p className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-500"}`}>최근 출석 확인</p>
                              <p className={`text-sm font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>
                                {mostRecent ? formatRecentCheckin(mostRecent) : "없음"}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <p className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-400"}`}>불러오는 중...</p>
                        )}

                        {!backfillOpen ? (
                          <button
                            type="button"
                            onClick={() => setBackfillOpen(true)}
                            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
                              isDark ? "bg-[#1c1f29] text-[#c3c5d9] hover:text-white" : "bg-white text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            <Plus className="size-3.5" />
                            지난 출결 수동 등록
                          </button>
                        ) : (
                          <div className="flex flex-col gap-2">
                            <p className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-400"}`}>
                              관리자가 직접 추가하는 출석은 학부모님께 알림톡이 가지 않아요.
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              <Input
                                type="date"
                                value={backfillDate}
                                max={todayKstDateString()}
                                onChange={(e) => setBackfillDate(e.target.value)}
                                className={
                                  isDark
                                    ? "border-[#333b4e] bg-[#0d111a] text-white"
                                    : "border-slate-200 bg-white text-slate-900"
                                }
                              />
                              <Input
                                type="time"
                                value={backfillTime}
                                onChange={(e) => setBackfillTime(e.target.value)}
                                className={
                                  isDark
                                    ? "border-[#333b4e] bg-[#0d111a] text-white"
                                    : "border-slate-200 bg-white text-slate-900"
                                }
                              />
                            </div>
                            {backfillError && <p className="text-xs text-rose-500">{backfillError}</p>}
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setBackfillOpen(false)}
                                disabled={backfillSaving}
                                className="flex-1"
                              >
                                취소
                              </Button>
                              <Button
                                type="button"
                                onClick={addBackfillCheckin}
                                disabled={backfillSaving || !backfillDate || !backfillTime}
                                className={`flex-1 text-white ${isDark ? "bg-[#0052ff]" : "bg-blue-600 hover:bg-blue-700"}`}
                              >
                                {backfillSaving ? "추가하는 중..." : "추가하기"}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label className={`text-sm font-medium ${isDark ? "text-[#c3c5d9]" : "text-slate-700"}`}>
                    전체 출결 내역
                  </Label>
                  {history[activeStudent.id] && history[activeStudent.id].monthly.length > 1 && (
                    <Select
                      value={historyMonthFilter ?? history[activeStudent.id].monthly[0].month}
                      onValueChange={(v) => setHistoryMonthFilter(v as string)}
                    >
                      <SelectTrigger
                        className={`h-7 w-28 text-xs ${
                          isDark ? "border-[#333b4e] bg-[#0d111a] text-white" : "border-slate-200 bg-white text-slate-900"
                        }`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {history[activeStudent.id].monthly.map((m) => (
                          <SelectItem key={m.month} value={m.month}>
                            {m.month.replace("-", "년 ")}월
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                {history[activeStudent.id] ? (
                  history[activeStudent.id].monthly.length === 0 ? (
                    <p className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-400"}`}>
                      아직 출결 기록이 없어요
                    </p>
                  ) : (
                    <div
                      className={`flex flex-col gap-1.5 rounded-xl p-3 ${
                        isDark ? "bg-[#0d111a]" : "border border-slate-200 bg-slate-50"
                      }`}
                    >
                      <div className={`flex items-center justify-between text-xs font-semibold ${isDark ? "text-[#b7c4ff]" : "text-blue-600"}`}>
                        <span>총 출석</span>
                        <span>{history[activeStudent.id].total}회</span>
                      </div>
                      {(() => {
                        const selectedMonth = historyMonthFilter ?? history[activeStudent.id].monthly[0].month;
                        const m = history[activeStudent.id].monthly.find((mo) => mo.month === selectedMonth);
                        const days = history[activeStudent.id].checkedInAt
                          .filter((iso) => iso.slice(0, 7) === selectedMonth)
                          .map(kstDayOfMonth)
                          .sort((a, b) => a - b);
                        return (
                          <div>
                            <div
                              className={`flex items-center justify-between text-sm font-semibold ${
                                isDark ? "text-white" : "text-slate-900"
                              }`}
                            >
                              <span>{selectedMonth.replace("-", "년 ")}월</span>
                              <span className={isDark ? "text-[#8d90a2]" : "text-slate-500"}>{m?.count ?? 0}회</span>
                            </div>
                            <p
                              className={`mt-1 overflow-x-auto whitespace-nowrap text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-400"}`}
                            >
                              {days.length > 0 ? days.map((d) => `${d}일`).join(", ") : "출석 기록 없음"}
                            </p>
                          </div>
                        );
                      })()}
                    </div>
                  )
                ) : (
                  <p className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-400"}`}>불러오는 중...</p>
                )}
              </div>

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
            </>
          )}
        </SheetContent>
      </Sheet>


      <Sheet open={teamManageOpen} onOpenChange={setTeamManageOpen}>
        <SheetContent
          className={
            isDark ? "border-[#293244] bg-[#131823] text-white" : "border-slate-200 bg-white text-slate-900"
          }
        >
          <SheetHeader>
            <SheetTitle className={isDark ? "text-white" : "text-slate-900"}>팀원 관리</SheetTitle>
            <SheetDescription className={isDark ? "text-[#8d90a2]" : "text-slate-500"}>
              구글 계정을 등록해두면 그 계정으로 로그인했을 때 자동으로 연결돼요
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-3 px-4 pb-4">
            <div className="flex gap-2">
              <Input
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="부원장님 구글 이메일"
                className={
                  isDark
                    ? "flex-1 border-[#333b4e] bg-[#0d111a] text-white placeholder:text-[#8d90a2]"
                    : "flex-1 border-slate-200 bg-slate-100 text-slate-900 placeholder:text-slate-400"
                }
              />
              <Button
                onClick={inviteMember}
                disabled={inviting}
                className={
                  isDark
                    ? "shrink-0 bg-[#0052ff] text-white hover:bg-blue-600"
                    : "shrink-0 bg-blue-600 text-white hover:bg-blue-700"
                }
              >
                초대하기
              </Button>
            </div>
            {inviteError && (
              <p className="text-xs text-rose-500">
                올바른 이메일을 입력해주세요 (이미 등록된 이메일일 수도 있어요)
              </p>
            )}
            <div
              className={`flex flex-col divide-y rounded-2xl ${
                isDark ? "divide-white/[0.06] bg-[#1c1f29]" : "divide-slate-100 bg-slate-50"
              }`}
            >
              {members.map((m) => (
                <div key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-medium ${isDark ? "text-white" : "text-slate-900"}`}>
                      {m.email}
                    </p>
                    <p className={`text-xs ${isDark ? "text-[#8d90a2]" : "text-slate-400"}`}>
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
                          <button
                            type="button"
                            className={`flex size-7 shrink-0 items-center justify-center rounded-md transition-colors ${
                              isDark ? "text-[#8d90a2] hover:bg-[#262a34] hover:text-white" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            }`}
                          >
                            <X className="size-3.5" />
                          </button>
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
        open={sheetSyncOpen}
        onOpenChange={(open) => {
          setSheetSyncOpen(open);
          if (!open) resetSheetSyncState();
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>구글시트 동기화</SheetTitle>
            <SheetDescription>
              {rosterSheetUrl
                ? "연결된 시트에서 이번 달 탭을 다시 가져와요."
                : "시트는 비공개로 두고, 아래 전용 계정에만 '뷰어'로 공유해주세요."}
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            {sheetHeaders.length === 0 && !sheetResult && (
              <>
                {!rosterSheetUrl && googleServiceAccountEmail && (
                  <div className="flex flex-col gap-1.5 rounded-xl border bg-muted/40 p-3">
                    <Label className="text-xs text-muted-foreground">
                      이 이메일을 시트 공유에 뷰어로 추가해주세요
                    </Label>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 truncate text-xs font-medium text-foreground">
                        {googleServiceAccountEmail}
                      </code>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 shrink-0 rounded-full px-2.5 text-xs"
                        onClick={async () => {
                          await navigator.clipboard.writeText(googleServiceAccountEmail);
                          setSheetEmailCopied(true);
                          setTimeout(() => setSheetEmailCopied(false), 1500);
                        }}
                      >
                        {sheetEmailCopied ? "복사됨" : "복사"}
                      </Button>
                    </div>
                  </div>
                )}
                <div className="flex flex-col gap-1.5">
                  <Label>구글시트 링크</Label>
                  <Input
                    value={sheetUrlInput}
                    onChange={(e) => setSheetUrlInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>탭 이름 패턴</Label>
                  <Input
                    value={sheetTabPattern}
                    onChange={(e) => setSheetTabPattern(e.target.value)}
                    placeholder={DEFAULT_TAB_PATTERN}
                  />
                  <p className="text-xs text-muted-foreground">
                    월별로 탭이 나뉘어 있으면 이번 달 탭을 자동으로 찾아요 (예: {"{yy}년{m}월"}) · 지금 적용되는 이름:{" "}
                    <span className="font-medium text-foreground">
                      {formatTabName(sheetTabPattern || DEFAULT_TAB_PATTERN, new Date())}
                    </span>
                  </p>
                </div>
                {sheetError && (
                  <p className="text-xs text-destructive">{sheetError}</p>
                )}
                <Button
                  onClick={() => fetchRosterSheet()}
                  disabled={sheetFetching || !sheetUrlInput.trim()}
                  className="h-11 rounded-full"
                >
                  {sheetFetching ? "불러오는 중..." : "시트 불러오기"}
                </Button>
              </>
            )}

            {sheetHeaders.length > 0 && !sheetResult && (
              <>
                <p className="text-xs text-muted-foreground">
                  {sheetTabName && (
                    <>
                      <span className="font-medium text-foreground">
                        &ldquo;{sheetTabName}&rdquo;
                      </span>{" "}
                      탭을 불러왔어요 ·{" "}
                    </>
                  )}
                  어떤 컬럼이 이름이고 전화번호인지 확인해주세요.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label>이름 컬럼</Label>
                    <Select
                      value={String(sheetNameCol)}
                      onValueChange={(v) => setSheetNameCol(Number(v))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>{sheetHeaders[sheetNameCol]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {sheetHeaders.map((h, i) => (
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
                      value={String(sheetPhoneCol)}
                      onValueChange={(v) => setSheetPhoneCol(Number(v))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>{sheetHeaders[sheetPhoneCol]}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {sheetHeaders.map((h, i) => (
                          <SelectItem key={i} value={String(i)}>
                            {h}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label>급수 / 레벨 컬럼 (선택)</Label>
                  <Select
                    value={String(sheetLevelCol)}
                    onValueChange={(v) => setSheetLevelCol(Number(v))}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>
                        {sheetLevelCol >= 0 ? sheetHeaders[sheetLevelCol] : "사용 안 함"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="-1">사용 안 함</SelectItem>
                      {sheetHeaders.map((h, i) => (
                        <SelectItem key={i} value={String(i)}>
                          {h}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    선택하면 동기화할 때마다 이 컬럼 값으로 학생의 급수를 갱신해요. 출결 기록은 건드리지 않아요.
                  </p>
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
                      {sheetRows.slice(0, 3).map((r, i) => (
                        <TableRow key={i}>
                          <TableCell>{r[sheetNameCol]}</TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {r[sheetPhoneCol]}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <p className="text-xs text-muted-foreground">
                  총 {sheetRows.length}명 확인됨 · 기존 명단과 전화번호로 비교해서 반영돼요
                </p>

                {sheetError && (
                  <p className="text-xs text-destructive">{sheetError}</p>
                )}

                <div className="flex gap-2">
                  <Button
                    onClick={resetSheetSyncState}
                    disabled={sheetSyncing}
                    variant="outline"
                    className="h-11 rounded-full"
                  >
                    다시 불러오기
                  </Button>
                  <Button
                    onClick={confirmSheetSync}
                    disabled={sheetSyncing}
                    className="h-11 flex-1 rounded-full bg-blue-600 text-white hover:bg-blue-600/90"
                  >
                    {sheetSyncing ? "동기화하는 중..." : "동기화하기"}
                  </Button>
                </div>
              </>
            )}

            {sheetResult && (
              <>
                <p className="text-sm text-foreground">{sheetResult}</p>
                <Button
                  onClick={() => setSheetSyncOpen(false)}
                  className="h-11 rounded-full"
                >
                  닫기
                </Button>
              </>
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
