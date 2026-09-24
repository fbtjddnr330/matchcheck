import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";

type IncomingStudent = {
  name: string;
  phone: string;
  className?: string;
  level?: string;
};

function last4(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.slice(-4);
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

function parseClassToken(token: string): string | null {
  const t = token.trim();
  const m = t.match(/^([월화수목금토일])\s*(\d+)$/);
  if (m) return `${DAY_LABELS[m[1]]} ${m[2]}시`;
  return t || null;
}

export async function POST(req: NextRequest) {
  const { academyId, students } = await req.json();

  if (typeof academyId !== "string" || !Array.isArray(students)) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();

  if (!user) {
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  const supabase = supabaseAdmin();

  const result = await getAcademyForUser(supabase, user.id, user.email ?? null);
  if (!result || result.academy.id !== academyId) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }
  const { academy } = result;

  const incoming = (students as IncomingStudent[]).filter(
    (s) => s.name?.trim() && last4(s.phone ?? "").length === 4
  );

  if (incoming.length === 0) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const classNamesPerStudent = incoming.map((s) =>
    (s.className ?? "")
      .split(",")
      .map((t) => parseClassToken(t))
      .filter((t): t is string => !!t)
  );
  const uniqueClassNames = [...new Set(classNamesPerStudent.flat())];

  const classIdByName = new Map<string, string>();
  if (uniqueClassNames.length > 0) {
    const { data: insertedClasses, error: classError } = await supabase
      .from("classes")
      .insert(
        uniqueClassNames.map((name, i) => ({
          academy_id: academy.id,
          name,
          sort_order: i,
        }))
      )
      .select("id, name");
    if (classError) {
      return NextResponse.json({ status: "error" }, { status: 500 });
    }
    for (const c of insertedClasses ?? []) classIdByName.set(c.name, c.id);
  }

  const levelValues = incoming
    .map((s) => s.level?.trim())
    .filter((v): v is string => !!v);
  if (levelValues.length > 0) {
    const options = [...new Set(levelValues)];
    await supabase.from("academy_field_defs").insert({
      academy_id: academy.id,
      key: "급수",
      label: "급수",
      field_type: "select",
      options,
      sort_order: 0,
    });
  }

  const rows = incoming.map((s) => {
    const level = s.level?.trim();
    return {
      academy_id: academy.id,
      name: s.name.trim(),
      phone_last4: last4(s.phone),
      phone_full: s.phone.replace(/\D/g, ""),
      custom_fields: level ? { 급수: level } : {},
    };
  });

  const { data: insertedStudents, error } = await supabase
    .from("students")
    .insert(rows)
    .select("id");

  if (error || !insertedStudents) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  const studentClassRows = insertedStudents.flatMap((row, i) =>
    classNamesPerStudent[i]
      .map((name) => classIdByName.get(name))
      .filter((id): id is string => !!id)
      .map((classId) => ({ student_id: row.id, class_id: classId }))
  );
  if (studentClassRows.length > 0) {
    await supabase.from("student_classes").insert(studentClassRows);
  }

  await supabase
    .from("academies")
    .update({ student_count: rows.length })
    .eq("id", academy.id);

  await supabase
    .from("events")
    .insert({ type: "signup_completed", academy_id: academy.id });

  return NextResponse.json({ status: "ok", count: rows.length });
}
