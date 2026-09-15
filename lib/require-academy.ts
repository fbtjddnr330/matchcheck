import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { getAcademyForUser, type Academy, type AcademyRole } from "@/lib/academy-auth";

type RequireAcademyResult =
  | {
      ok: true;
      supabase: ReturnType<typeof supabaseAdmin>;
      academy: Academy;
      role: AcademyRole;
      userEmail: string | null;
    }
  | { ok: false; response: NextResponse };

export async function requireAcademy(): Promise<RequireAcademyResult> {
  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ status: "unauthorized" }, { status: 401 }),
    };
  }

  const supabase = supabaseAdmin();
  const result = await getAcademyForUser(supabase, user.id, user.email ?? null);
  if (!result) {
    return {
      ok: false,
      response: NextResponse.json({ status: "invalid" }, { status: 404 }),
    };
  }

  return {
    ok: true,
    supabase,
    academy: result.academy,
    role: result.role,
    userEmail: user.email ?? null,
  };
}
