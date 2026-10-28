import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { DEFAULT_TAB_PATTERN } from "@/lib/google-sheet";

type IncomingStudent = { name: string; phone: string; level?: string };
type ExistingRow = {
  id: string;
  name: string;
  phone_full: string | null;
  status: string;
  custom_fields: Record<string, string | boolean> | null;
};

function last4(phone: string) {
  return phone.replace(/\D/g, "").slice(-4);
}

export async function POST(req: NextRequest) {
  const { url, tabPattern, nameCol, phoneCol, students } = await req.json();

  if (
    typeof url !== "string" ||
    typeof nameCol !== "number" ||
    typeof phoneCol !== "number" ||
    !Array.isArray(students)
  ) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  const pattern = typeof tabPattern === "string" && tabPattern.trim() ? tabPattern : DEFAULT_TAB_PATTERN;

  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) {
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  const supabase = supabaseAdmin();
  const result = await getAcademyForUser(supabase, user.id, user.email ?? null);
  if (!result) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }
  const { academy } = result;

  const incoming = (students as IncomingStudent[])
    .filter((s) => s.name?.trim() && last4(s.phone ?? "").length === 4)
    .map((s) => ({
      name: s.name.trim(),
      phone_full: s.phone.replace(/\D/g, ""),
      phone_last4: last4(s.phone),
      level: s.level?.trim() || undefined,
    }));

  if (incoming.length === 0) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data: existing, error: existingError } = await supabase
    .from("students")
    .select("id, name, phone_full, status, custom_fields")
    .eq("academy_id", academy.id);

  if (existingError) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  // Group by phone (not a 1:1 Map) so siblings sharing a household phone number
  // are each tracked as their own row instead of collapsing onto a single match.
  const incomingByPhone = new Map<string, typeof incoming>();
  for (const s of incoming) {
    const list = incomingByPhone.get(s.phone_full) ?? [];
    list.push(s);
    incomingByPhone.set(s.phone_full, list);
  }
  const existingByPhone = new Map<string, ExistingRow[]>();
  for (const s of (existing ?? []) as ExistingRow[]) {
    if (!s.phone_full) continue;
    const list = existingByPhone.get(s.phone_full) ?? [];
    list.push(s);
    existingByPhone.set(s.phone_full, list);
  }

  const consumedExistingIds = new Set<string>();
  const toInsert: {
    academy_id: string;
    name: string;
    phone_last4: string;
    phone_full: string;
    status: string;
    custom_fields: Record<string, string>;
  }[] = [];
  const toUpdate: { id: string; name?: string; custom_fields?: Record<string, string | boolean> }[] = [];

  // 급수(레벨)는 기존 custom_fields(픽업여부·반배정 등)를 덮어쓰지 않도록 항상 머지해서 넣는다.
  function levelUpdate(match: ExistingRow, level: string | undefined) {
    if (!level) return undefined;
    const merged = { ...(match.custom_fields ?? {}), 급수: level };
    if ((match.custom_fields ?? {})["급수"] === level) return undefined;
    return merged;
  }

  for (const [phone, incomingGroup] of incomingByPhone) {
    const remaining = [...(existingByPhone.get(phone) ?? [])];
    const unmatched: typeof incoming = [];

    for (const inc of incomingGroup) {
      const exactIdx = remaining.findIndex((e) => e.name === inc.name);
      if (exactIdx !== -1) {
        const match = remaining[exactIdx];
        consumedExistingIds.add(match.id);
        remaining.splice(exactIdx, 1);
        const custom_fields = levelUpdate(match, inc.level);
        if (custom_fields) toUpdate.push({ id: match.id, custom_fields });
      } else {
        unmatched.push(inc);
      }
    }

    for (const inc of unmatched) {
      const match = remaining.shift();
      if (match) {
        consumedExistingIds.add(match.id);
        const custom_fields = levelUpdate(match, inc.level);
        toUpdate.push({ id: match.id, name: inc.name, ...(custom_fields ? { custom_fields } : {}) });
      } else {
        toInsert.push({
          academy_id: academy.id,
          name: inc.name,
          phone_last4: inc.phone_last4,
          phone_full: inc.phone_full,
          status: "active",
          custom_fields: inc.level ? { 급수: inc.level } : {},
        });
      }
    }
  }

  let insertedStudents: {
    id: string;
    name: string;
    phone_last4: string;
    phone_full: string;
    custom_fields: Record<string, string> | null;
  }[] = [];
  if (toInsert.length > 0) {
    const { data, error } = await supabase
      .from("students")
      .insert(toInsert)
      .select("id, name, phone_last4, phone_full, custom_fields");
    if (error) return NextResponse.json({ status: "error" }, { status: 500 });
    insertedStudents = data ?? [];
  }

  for (const u of toUpdate) {
    const payload: { name?: string; custom_fields?: Record<string, string | boolean> } = {};
    if (u.name) payload.name = u.name;
    if (u.custom_fields) payload.custom_fields = u.custom_fields;
    if (Object.keys(payload).length > 0) {
      await supabase.from("students").update(payload).eq("id", u.id);
    }
  }

  // 이번 달 탭에 없는 기존 원생은 완전히 지우지 않고 휴원 처리 (출결 기록은 유지,
  // 나중에 다시 명단에 나타나면 아래에서 자동으로 재원 처리됨)
  const toPauseIds = (existing ?? [])
    .filter((s) => s.status === "active" && !consumedExistingIds.has(s.id))
    .map((s) => s.id);
  const toReactivateIds = (existing ?? [])
    .filter((s) => s.status === "paused" && consumedExistingIds.has(s.id))
    .map((s) => s.id);

  if (toPauseIds.length > 0) {
    await supabase.from("students").update({ status: "paused" }).in("id", toPauseIds);
  }
  if (toReactivateIds.length > 0) {
    await supabase.from("students").update({ status: "active" }).in("id", toReactivateIds);
  }

  const { count } = await supabase
    .from("students")
    .select("id", { count: "exact", head: true })
    .eq("academy_id", academy.id);

  const { error: academyUpdateError } = await supabase
    .from("academies")
    .update({
      student_count: count,
      roster_sheet_url: url,
      roster_sheet_tab_pattern: pattern,
      roster_sheet_name_col: nameCol,
      roster_sheet_phone_col: phoneCol,
    })
    .eq("id", academy.id);
  if (academyUpdateError) {
    console.error("roster-sheet sync: failed to save academy settings", academyUpdateError);
  }

  return NextResponse.json({
    status: "ok",
    added: toInsert.length,
    updated: toUpdate.length,
    unchanged: incoming.length - toInsert.length - toUpdate.length,
    paused: toPauseIds.length,
    reactivated: toReactivateIds.length,
    insertedStudents,
    updatedStudents: toUpdate,
    pausedIds: toPauseIds,
    reactivatedIds: toReactivateIds,
  });
}
