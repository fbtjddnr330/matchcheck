import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser } from "@/lib/academy-auth";
import { generatePromptTemplateFromExamples } from "@/lib/gemini";

export async function POST(req: NextRequest) {
  const { examples } = await req.json();

  if (
    !Array.isArray(examples) ||
    examples.filter((e) => typeof e === "string" && e.trim()).length < 2
  ) {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }

  const cleanExamples = examples
    .filter((e): e is string => typeof e === "string" && e.trim().length > 0)
    .map((e) => e.trim());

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

  try {
    const promptTemplate = await generatePromptTemplateFromExamples(cleanExamples);
    await supabase
      .from("academies")
      .update({
        prompt_template: promptTemplate,
        example_messages: cleanExamples.join("\n---\n"),
      })
      .eq("id", result.academy.id);

    return NextResponse.json({ status: "ok", promptTemplate });
  } catch {
    return NextResponse.json({ status: "error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const { promptTemplate } = await req.json();

  if (typeof promptTemplate !== "string" || !promptTemplate.trim()) {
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
  if (!result) {
    return NextResponse.json({ status: "invalid" }, { status: 404 });
  }

  await supabase
    .from("academies")
    .update({ prompt_template: promptTemplate.trim(), example_messages: null })
    .eq("id", result.academy.id);

  return NextResponse.json({ status: "ok" });
}

export async function DELETE() {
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

  await supabase
    .from("academies")
    .update({ prompt_template: null, example_messages: null })
    .eq("id", result.academy.id);

  return NextResponse.json({ status: "ok" });
}
