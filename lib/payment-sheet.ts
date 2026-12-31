// 학원별 '결제관리' 구글시트 조회/기록. academy.payment_sheet_url 설정된 학원만 동작(멀티테넌트 격리).
// 컬럼: A이름 B수납형태 C결제일 D금액 E적용월 F알림톡 G등록횟수. 행은 결제일 순으로 아래로 쌓인다.
// 조회=이름으로 찾아 최근순. 기록=맨 아래에 새 행 append(기존 행 안 건드림). 기존 행 '수정'은 아직 미지원.
import type { Academy } from "@/lib/academy-auth";
import { extractSpreadsheetId } from "@/lib/google-sheet";
import { fetchSheetValues, fetchSheetRaw, updateSheetCell, appendSheetRow, SheetAccessError } from "@/lib/google-sheets-api";

export type PaymentSheet = { id: string; tab: string };

export function getPaymentSheet(academy: Academy): PaymentSheet | null {
  if (!academy.payment_sheet_url) return null;
  const id = extractSpreadsheetId(academy.payment_sheet_url);
  if (!id) return null;
  return { id, tab: academy.payment_sheet_tab || "시트1" };
}

function normName(name: string): string {
  return name.trim().replace(/\s/g, "").replace(/(이|가|야|아)$/, "");
}
function kstMonthDay(): string {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }).formatToParts(new Date());
  const m = p.find((x) => x.type === "month")!.value;
  const d = p.find((x) => x.type === "day")!.value;
  return `${m}/${d}`;
}
function fmtAmount(v: string | number | undefined): string {
  if (v == null || v === "") return "";
  if (typeof v === "number") return `₩${v.toLocaleString("en-US")}`;
  const s = String(v).trim();
  if (s.startsWith("₩")) return s;
  const digits = s.replace(/[^0-9]/g, "");
  return digits ? `₩${Number(digits).toLocaleString("en-US")}` : s;
}

export type PaymentRow = { 이름: string; 수납형태: string; 결제일: string; 금액: string; 적용월: string; 등록횟수: string };

// 이름으로 결제 내역 조회(최근순). 없으면 빈 배열.
export async function findPayments(academy: Academy, name: string): Promise<{ 결과: string; 내역: PaymentRow[] } | { error: string }> {
  const sheet = getPaymentSheet(academy);
  if (!sheet) return { error: "이 학원은 결제 시트가 아직 연결 안 됐어요." };
  const target = normName(name);
  if (!target) return { error: "학생 이름이 필요해요." };

  let rows: string[][];
  try {
    ({ rows } = await fetchSheetValues(sheet.id, sheet.tab));
  } catch (e) {
    if (e instanceof SheetAccessError && e.code === "no_access") return { error: "결제 시트 접근 권한이 없어요(서비스계정에 공유 필요)." };
    return { error: "결제 시트를 불러오지 못했어요." };
  }

  const matched = rows
    .filter((r) => normName(r[0] ?? "").includes(target))
    .map((r) => ({ 이름: r[0] ?? "", 수납형태: r[1] ?? "", 결제일: r[2] ?? "", 금액: r[3] ?? "", 적용월: r[4] ?? "", 등록횟수: r[6] ?? "" }))
    .reverse() // 아래로 쌓이므로 최근순
    .slice(0, 15);

  if (matched.length === 0) return { 결과: `'${name}' 결제 내역을 못 찾았어요.`, 내역: [] };
  return { 결과: `${matched.length}건 찾음(최근순)`, 내역: matched };
}

function kstStamp(): string {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g("month")}/${g("day")} ${g("hour")}:${g("minute")}`;
}

// 알림톡 보낸 뒤, 그 결제 줄 F칸(알림톡 발송)에 표시 → 시트에서 중복발송 방지. 이름+금액으로 '가장 아래' 매칭 줄.
// best-effort: 실패해도 알림톡 자체는 이미 나갔으므로 조용히 넘어간다.
export async function markPaymentAlimtalkSent(academy: Academy, student: string, amount?: string | number): Promise<boolean> {
  const sheet = getPaymentSheet(academy);
  if (!sheet) return false;
  const tName = normName(student);
  const tAmt = amount == null ? "" : String(amount).replace(/[^0-9]/g, "");
  let raw: string[][];
  try {
    raw = await fetchSheetRaw(sheet.id, sheet.tab);
  } catch {
    return false;
  }
  for (let i = raw.length - 1; i >= 1; i--) {
    const r = raw[i];
    if (normName(r[0] ?? "") !== tName) continue;
    if (tAmt && (r[3] ?? "").replace(/[^0-9]/g, "") !== tAmt) continue;
    const rowNum = i + 1; // 시트 행번호(1-base)
    try {
      await updateSheetCell(sheet.id, `'${sheet.tab}'!F${rowNum}`, `알림톡 발송 ✓ (앱) ${kstStamp()}`);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

// 적용월 기준 결제 현황 집계. 재원 명단(activeNames)과 대조해 결제율 + '기록 없는' 명단.
// ⚠️ '기록 없음'은 선납·형제합산·방학권 적용월 때문에 곧 미납이 아님 → 독촉 전 교차확인용.
export async function getPaymentSummary(academy: Academy, applyMonth: string, activeNames: string[]) {
  const sheet = getPaymentSheet(academy);
  if (!sheet) return { error: "이 학원은 결제 시트가 아직 연결 안 됐어요." };
  const target = (applyMonth || "").replace(/\s/g, "");
  if (!target) return { error: "어느 적용월인지 알려주세요(예: 27년1월)." };

  let rows: string[][];
  try {
    ({ rows } = await fetchSheetValues(sheet.id, sheet.tab));
  } catch {
    return { error: "결제 시트를 불러오지 못했어요." };
  }

  // 이름(정규화)별 행 모으기 — 교차확인용
  const byName = new Map<string, { month: string; hasAmount: boolean }[]>();
  for (const r of rows) {
    const nn = normName(r[0] ?? "");
    if (!nn) continue;
    const arr = byName.get(nn) ?? [];
    arr.push({ month: (r[4] ?? "").replace(/\s/g, ""), hasAmount: !!(r[3] ?? "").replace(/[^0-9]/g, "") });
    byName.set(nn, arr);
  }

  const monthRows = rows.filter((r) => (r[4] ?? "").replace(/\s/g, "").includes(target));
  let sum = 0;
  for (const r of monthRows) {
    const d = (r[3] ?? "").replace(/[^0-9]/g, "");
    if (d) sum += Number(d);
  }

  // 재원 한 명씩 분류: 이 달 결제됨 / 방학권 등 커버 / 진짜 미납 의심 / 시트에 이름 없음
  const paid: string[] = [];
  const seasonCovered: string[] = [];
  const unpaidSuspect: string[] = [];
  const notInSheet: string[] = [];
  for (const name of activeNames) {
    const rws = byName.get(normName(name));
    if (!rws || rws.length === 0) { notInSheet.push(name); continue; }
    if (rws.some((x) => x.month.includes(target))) { paid.push(name); continue; }
    if (rws.some((x) => x.month.includes("방학"))) { seasonCovered.push(name); continue; }
    unpaidSuspect.push(name);
  }
  const denom = activeNames.length || 1;

  return {
    적용월: applyMonth,
    재원수: activeNames.length,
    결제완료: paid.length,
    결제율: `${Math.round((paid.length / denom) * 100)}%`,
    결제_건수: monthRows.length,
    결제_금액합계: `₩${sum.toLocaleString("en-US")}`,
    미납_의심_명단: unpaidSuspect, // 평소 월결제인데 이 달 기록이 없음 — 실제 챙길 대상
    방학권등_아마커버: seasonCovered, // 방학 적용월 결제가 있어 정규 안 내도 될 수 있음
    시트에_이름없음: notInSheet, // 이름 표기 차이·신규 등으로 매칭 안 됨(집계서 빠짐)
    참고: "미납_의심_명단이 실제로 챙길 사람. 방학권등은 보통 괜찮음. 납부기간이 매달 25~말일이라 월초엔 결제율이 낮은 게 정상.",
  };
}

export type PaymentEntry = {
  student: string;
  pay_type?: string; // 카드/계좌이체
  pay_date?: string; // 비우면 오늘(M/D)
  amount?: string | number;
  apply_month?: string; // 예: 26년12월, 2027겨울방학
  count?: string | number; // 등록횟수
};

// 새 결제 한 건을 맨 아래에 추가.
export async function appendPayment(academy: Academy, p: PaymentEntry): Promise<{ ok: boolean; message: string }> {
  const sheet = getPaymentSheet(academy);
  if (!sheet) return { ok: false, message: "이 학원은 결제 시트가 아직 연결 안 됐어요." };
  if (!p.student?.trim()) return { ok: false, message: "학생 이름이 비어 있어요." };

  const row = [
    p.student.trim(),
    p.pay_type ?? "",
    p.pay_date?.trim() || kstMonthDay(),
    fmtAmount(p.amount),
    p.apply_month ?? "",
    "", // F 알림톡 발송(체크박스) 비움
    p.count == null ? "" : String(p.count),
  ];
  try {
    await appendSheetRow(sheet.id, sheet.tab, row);
  } catch (e) {
    if (e instanceof SheetAccessError && e.code === "no_access") return { ok: false, message: "결제 시트 쓰기 권한이 없어요(서비스계정에 '편집자' 공유 필요)." };
    return { ok: false, message: "결제 기록에 실패했어요. 잠시 후 다시 시도해 주세요." };
  }
  const amt = fmtAmount(p.amount);
  return { ok: true, message: `${p.student.trim()} ${p.apply_month ? p.apply_month + " " : ""}${amt || "결제"} 결제관리 시트에 추가했어요${p.pay_type ? ` (${p.pay_type})` : ""}.` };
}
