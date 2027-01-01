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

// 사용자가 입력한 이름 검색용(부분매칭). 애칭/조사 꼬리까지 느슨하게. NFC 통일.
function normName(name: string): string {
  return (name ?? "").normalize("NFC").trim().replace(/\s/g, "").replace(/(이|가|야|아)$/, "");
}
// 로스터↔시트 대조용(엄격). 공백만 제거 + NFC 통일. 괄호·이름 끝글자는 그대로 둔다
// ("최세아"를 "최세"로 깨지 않기, "김현준(초3)"과 "김현준(6세)"를 구분 유지).
function normRoster(name: string): string {
  return (name ?? "").normalize("NFC").replace(/\s+/g, "");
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
  const tName = normRoster(student);
  const tAmt = amount == null ? "" : String(amount).replace(/[^0-9]/g, "");
  let raw: string[][];
  try {
    raw = await fetchSheetRaw(sheet.id, sheet.tab);
  } catch {
    return false;
  }
  for (let i = raw.length - 1; i >= 1; i--) {
    const r = raw[i];
    if (normRoster(r[0] ?? "") !== tName) continue;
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

  // YY년M월 → {y, mo}. 방학/체험 등은 null.
  const parseYM = (m: string): { y: number; mo: number } | null => {
    const mm = m.match(/(\d{2})년\s*(\d{1,2})월/);
    return mm ? { y: 2000 + Number(mm[1]), mo: Number(mm[2]) } : null;
  };
  const ymVal = (y: number, mo: number) => y * 12 + mo;
  const fmtYM = (v: number) => { const y = Math.floor((v - 1) / 12); const mo = v - y * 12; return `${String(y).slice(2)}년${mo}월`; };
  const targetYM = parseYM(target);
  const targetVal = targetYM ? ymVal(targetYM.y, targetYM.mo) : null;
  const nowParts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric" }).formatToParts(new Date());
  const curVal = ymVal(Number(nowParts.find((p) => p.type === "year")!.value), Number(nowParts.find((p) => p.type === "month")!.value));

  // 이 결제 행이 '언제까지 커버'하는지: 적용월(E) 기본, 종료날짜(I)·특이사항(J "~N월") 있으면 더 늦은 달로.
  // → 일괄결제(적용월 11월인데 12월·1월까지)를 밀림으로 오판하지 않기 위함.
  const coverUntilOfRow = (r: string[]): number | null => {
    const base = parseYM((r[4] ?? "").replace(/\s/g, ""));
    if (!base) return null;
    let best = ymVal(base.y, base.mo);
    const md = (r[8] ?? "").match(/(\d{1,2})[./](\d{1,2})/); // 종료날짜(I)
    if (md) { const mo = Number(md[1]); const y = mo < base.mo ? base.y + 1 : base.y; best = Math.max(best, ymVal(y, mo)); }
    const wols = [...String(r[9] ?? "").matchAll(/(\d{1,2})\s*월/g)].map((x) => Number(x[1])); // 특이사항(J) '~N월'
    if (wols.length) { const mo = Math.max(...wols); const y = mo < base.mo ? base.y + 1 : base.y; best = Math.max(best, ymVal(y, mo)); }
    return best;
  };

  // 이름별: 가장 늦은 '커버월' + 방학권 여부
  const byName = new Map<string, { coverUntil: number; hasSeason: boolean }>();
  for (const r of rows) {
    const nn = normRoster(r[0] ?? "");
    if (!nn) continue;
    const label = (r[4] ?? "").replace(/\s/g, "");
    const cur = byName.get(nn) ?? { coverUntil: -Infinity, hasSeason: false };
    if (label.includes("방학")) cur.hasSeason = true;
    const cu = coverUntilOfRow(r);
    if (cu != null && cu > cur.coverUntil) cur.coverUntil = cu;
    byName.set(nn, cur);
  }

  const monthRows = rows.filter((r) => (r[4] ?? "").replace(/\s/g, "").includes(target));
  let sum = 0;
  for (const r of monthRows) {
    const d = (r[3] ?? "").replace(/[^0-9]/g, "");
    if (d) sum += Number(d);
  }
  // 재원 한 명씩 4갈래 분류(배타적):
  //  paid       = 조회 적용월까지 결제(이번달 완료)
  //  yetThisMonth = 현재월까진 냈고 조회월만 아직 — 납부기간(25~말일) 중이라 정상
  //  lapsed     = 마지막 결제가 현재월 '이전' → 내야 할 달을 놓침(진짜 밀림)
  //  season     = 방학권(방학 적용월 결제) — 보통 별도 체계라 제외
  //  notInSheet = 시트에 이름이 없음(표기 차이·신규)
  let paidCount = 0;
  const lapsedRaw: { 이름: string; v: number }[] = [];
  let yetThisMonth = 0;
  let seasonCount = 0;
  const notInSheet: string[] = [];
  for (const name of activeNames) {
    const e = byName.get(normRoster(name));
    if (!e || (e.coverUntil === -Infinity && !e.hasSeason)) { notInSheet.push(name); continue; }
    if (e.hasSeason) { seasonCount++; continue; }
    if (targetVal != null && e.coverUntil >= targetVal) { paidCount++; continue; }
    if (e.coverUntil >= curVal) { yetThisMonth++; continue; }
    lapsedRaw.push({ 이름: name, v: e.coverUntil });
  }
  lapsedRaw.sort((a, b) => a.v - b.v);
  const lapsed = lapsedRaw.map((x) => ({ 이름: x.이름, 마지막결제: fmtYM(x.v) }));
  const denom = activeNames.length || 1;

  return {
    적용월: applyMonth,
    재원수: activeNames.length,
    이번달_결제완료: paidCount,
    결제율: `${Math.round((paidCount / denom) * 100)}%`,
    결제_건수: monthRows.length,
    결제_금액합계: `₩${sum.toLocaleString("en-US")}`,
    진짜_밀림_명단: lapsed, // ★실제 챙길 사람: 내야 할 달이 지났는데 안 낸 사람(+마지막 결제월)
    아직_이번달만_안냄: yetThisMonth, // 지난달까진 정상, 이번달 납부기간(25~말일) 중 — 보통 괜찮음
    방학권: seasonCount,
    시트에_이름없음: notInSheet,
    참고: "진짜_밀림_명단만 실제 챙길 대상. '아직_이번달만_안냄'은 정상(월초). 시트 이름이 앱과 다르면 이름없음으로 빠짐.",
  };
}

// 방학특강(방특) 인원·명단 — 결제 시트에서 적용월에 '방학' 들어간 행(선택: 특정 시즌).
export async function listWinterSpecial(academy: Academy, season?: string) {
  const sheet = getPaymentSheet(academy);
  if (!sheet) return { error: "이 학원은 결제 시트가 아직 연결 안 됐어요." };
  let rows: string[][];
  try {
    ({ rows } = await fetchSheetValues(sheet.id, sheet.tab));
  } catch {
    return { error: "결제 시트를 불러오지 못했어요." };
  }
  const key = (season ?? "").replace(/\s/g, "");
  const hit = rows.filter((r) => {
    const m = (r[4] ?? "").replace(/\s/g, "");
    return m.includes("방학") && (!key || m.includes(key));
  });
  const seen = new Set<string>();
  const 명단: { 이름: string; 적용월: string; 금액: string; 횟수: string }[] = [];
  for (const r of hit) {
    const nm = (r[0] ?? "").trim();
    if (!nm || seen.has(nm)) continue;
    seen.add(nm);
    명단.push({ 이름: nm, 적용월: r[4] ?? "", 금액: r[3] ?? "", 횟수: r[6] ?? "" });
  }
  return { 시즌: season || "방학특강(전체)", 인원: 명단.length, 명단 };
}

export type PaymentEntry = {
  student: string;
  pay_type?: string; // 카드/계좌이체
  pay_date?: string; // 비우면 오늘(M/D)
  amount?: string | number;
  apply_month?: string; // 예: 26년12월, 2027겨울방학
  count?: string | number; // 등록횟수
};

// 기존 결제 줄 '정정'. 학생+적용월(+기존금액)으로 딱 한 줄을 특정해서 해당 셀만 덮어쓴다.
// 여러 줄이 맞으면 실행하지 않고 되묻는다(엉뚱한 줄 덮어쓰기 방지).
export type PaymentEdit = {
  student?: string;
  apply_month?: string; // 고칠 줄의 적용월
  old_amount?: string | number; // 같은 적용월 여러 줄일 때 특정용(기존 금액)
  set_amount?: string | number;
  set_count?: string | number;
  set_pay_date?: string;
  set_pay_type?: string;
};
export async function editPayment(academy: Academy, edit: PaymentEdit): Promise<{ ok: boolean; message: string }> {
  const sheet = getPaymentSheet(academy);
  if (!sheet) return { ok: false, message: "이 학원은 결제 시트가 아직 연결 안 됐어요." };
  const sName = normRoster(edit.student ?? "");
  if (!sName) return { ok: false, message: "어느 학생인지 이름이 필요해요." };
  const aMonth = (edit.apply_month ?? "").replace(/\s/g, "");
  const oAmt = edit.old_amount == null ? "" : String(edit.old_amount).replace(/[^0-9]/g, "");

  let raw: string[][];
  try {
    raw = await fetchSheetRaw(sheet.id, sheet.tab);
  } catch {
    return { ok: false, message: "결제 시트를 불러오지 못했어요." };
  }

  const hits: number[] = [];
  for (let i = 1; i < raw.length; i++) {
    const r = raw[i];
    if (normRoster(r[0] ?? "") !== sName) continue;
    if (aMonth && !(r[4] ?? "").replace(/\s/g, "").includes(aMonth)) continue;
    if (oAmt && (r[3] ?? "").replace(/[^0-9]/g, "") !== oAmt) continue;
    hits.push(i);
  }
  if (hits.length === 0) return { ok: false, message: `${edit.student} ${edit.apply_month ?? ""} 결제 줄을 못 찾았어요. 적용월을 정확히 알려주세요.` };
  if (hits.length > 1) return { ok: false, message: `${edit.student} ${edit.apply_month ?? ""} 조건에 ${hits.length}줄이 맞아요. 기존 금액도 알려주시면 딱 집어서 고칠게요.` };

  const idx = hits[0];
  const rowNum = idx + 1;
  // 안전 재확인: 그 줄 이름이 정말 맞는지
  if (normRoster(raw[idx][0] ?? "") !== sName) return { ok: false, message: "대상 줄이 안 맞아요. 다시 확인해 주세요." };

  const changes: string[] = [];
  try {
    if (edit.set_amount != null && String(edit.set_amount).trim() !== "") {
      await updateSheetCell(sheet.id, `'${sheet.tab}'!D${rowNum}`, fmtAmount(edit.set_amount));
      changes.push(`금액 ${fmtAmount(edit.set_amount)}`);
    }
    if (edit.set_count != null && String(edit.set_count).trim() !== "") {
      await updateSheetCell(sheet.id, `'${sheet.tab}'!G${rowNum}`, String(edit.set_count));
      changes.push(`등록횟수 ${edit.set_count}`);
    }
    if (edit.set_pay_date?.trim()) {
      await updateSheetCell(sheet.id, `'${sheet.tab}'!C${rowNum}`, edit.set_pay_date.trim());
      changes.push(`결제일 ${edit.set_pay_date.trim()}`);
    }
    if (edit.set_pay_type?.trim()) {
      await updateSheetCell(sheet.id, `'${sheet.tab}'!B${rowNum}`, edit.set_pay_type.trim());
      changes.push(`수납 ${edit.set_pay_type.trim()}`);
    }
  } catch {
    return { ok: false, message: "수정 중 문제가 생겼어요(권한/통신). 잠시 후 다시." };
  }
  if (changes.length === 0) return { ok: false, message: "바꿀 값이 없어요." };
  return { ok: true, message: `${raw[idx][0]} ${edit.apply_month ?? ""} 수정 완료: ${changes.join(", ")}.` };
}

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
