import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

function startOfTodayKstIso() {
  const now = new Date();
  const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const kstMidnightUtc = Date.UTC(
    kstNow.getUTCFullYear(),
    kstNow.getUTCMonth(),
    kstNow.getUTCDate()
  );
  return new Date(kstMidnightUtc - 9 * 60 * 60 * 1000).toISOString();
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const supabase = supabaseAdmin();

  const { data: academy } = await supabase
    .from("academies")
    .select("id")
    .eq("slug", slug)
    .single();

  if (!academy) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { data: checkins } = await supabase
    .from("checkins")
    .select("checked_in_at, students(name)")
    .eq("academy_id", academy.id)
    .gte("checked_in_at", startOfTodayKstIso())
    .order("checked_in_at", { ascending: true });

  return NextResponse.json({
    status: "ok",
    checkins: (checkins ?? []).map((c) => ({
      checkedInAt: c.checked_in_at,
      name: (c.students as unknown as { name: string } | null)?.name ?? "알 수 없음",
    })),
  });
}
