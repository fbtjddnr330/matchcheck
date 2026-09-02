import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) {
    return NextResponse.json({ status: "unauthorized" }, { status: 401 });
  }

  const supabase = supabaseAdmin();
  const { data: academy } = await supabase
    .from("academies")
    .select("id")
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!academy) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  await supabase
    .from("students")
    .delete()
    .eq("id", id)
    .eq("academy_id", academy.id);

  return NextResponse.json({ status: "ok" });
}
