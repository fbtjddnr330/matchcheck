import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { template, keyword, message } = await req.json();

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

  const update: Record<string, string | null> = {};
  if (template !== undefined) update.draft_template = template;
  if (keyword !== undefined) update.draft_keyword = keyword;
  if (message !== undefined) update.draft_message = message;

  await supabase
    .from("students")
    .update(update)
    .eq("id", id)
    .eq("academy_id", result.academy.id);

  return NextResponse.json({ status: "ok" });
}
