import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { DEFAULT_TAB_PATTERN } from "@/lib/google-sheet";

type IncomingStudent = { name: string; phone: string };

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
    }));

  if (incoming.length === 0) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data: existing, error: existingError } = await supabase
    .from("students")
    .select("id, name, phone_full, status")
    .eq("academy_id", academy.id);

  if (existingError) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  const existingByPhone = new Map(
    (existing ?? []).filter((s) => s.phone_full).map((s) => [s.phone_full, s])
  );
  const incomingPhones = new Set(incoming.map((s) => s.phone_full));

  const toInsert = incoming
    .filter((s) => !existingByPhone.has(s.phone_full))
    .map((s) => ({
      academy_id: academy.id,
      name: s.name,
      phone_last4: s.phone_last4,
      phone_full: s.phone_full,
      status: "active",
    }));

  const toUpdate = incoming.filter((s) => {
    const match = existingByPhone.get(s.phone_full);
    return match && match.name !== s.name;
  });

  let insertedStudents: { id: string; name: string; phone_last4: string; phone_full: string }[] =
    [];
  if (toInsert.length > 0) {
    const { data, error } = await supabase
      .from("students")
      .insert(toInsert)
      .select("id, name, phone_last4, phone_full");
    if (error) return NextResponse.json({ status: "error" }, { status: 500 });
    insertedStudents = data ?? [];
  }

  const updatedStudents: { id: string; name: string }[] = [];
  for (const s of toUpdate) {
    const match = existingByPhone.get(s.phone_full)!;
    await supabase.from("students").update({ name: s.name }).eq("id", match.id);
    updatedStudents.push({ id: match.id, name: s.name });
  }

  // 이번 달 탭에 없는 기존 원생은 완전히 지우지 않고 휴원 처리 (출결 기록은 유지,
  // 나중에 다시 명단에 나타나면 아래에서 자동으로 재원 처리됨)
  const toPauseIds = (existing ?? [])
    .filter((s) => s.status === "active" && s.phone_full && !incomingPhones.has(s.phone_full))
    .map((s) => s.id);
  const toReactivateIds = (existing ?? [])
    .filter((s) => s.status === "paused" && s.phone_full && incomingPhones.has(s.phone_full))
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
    updatedStudents,
    pausedIds: toPauseIds,
    reactivatedIds: toReactivateIds,
  });
}
