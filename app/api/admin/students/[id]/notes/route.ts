import { NextRequest, NextResponse } from "next/server";
import { requireAcademy } from "@/lib/require-academy";

const CATEGORIES = ["internal", "parent"] as const;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  const { data } = await supabase
    .from("student_notes")
    .select("id, category, author_email, content, created_at")
    .eq("student_id", id)
    .eq("academy_id", academy.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({ status: "ok", notes: data ?? [] });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy, userEmail } = auth;

  const { category, content } = await req.json();
  if (
    !CATEGORIES.includes(category) ||
    typeof content !== "string" ||
    !content.trim()
  ) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const { data: student } = await supabase
    .from("students")
    .select("id")
    .eq("id", id)
    .eq("academy_id", academy.id)
    .maybeSingle();

  if (!student) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  const { data, error } = await supabase
    .from("student_notes")
    .insert({
      academy_id: academy.id,
      student_id: id,
      category,
      author_email: userEmail,
      content: content.trim(),
    })
    .select("id, category, author_email, content, created_at")
    .single();

  if (error) {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }

  return NextResponse.json({ status: "ok", note: data });
}
