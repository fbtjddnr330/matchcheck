// 강사 이름 선택 화면 (카카오 로그인 후, 미연결일 때).
import { verifyToken } from "@/lib/sign";
import { supabaseAdmin } from "@/lib/supabase-admin";
import ClaimClient from "./claim-client";

export const dynamic = "force-dynamic";

export default async function ClaimPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const { c } = await searchParams;
  const p = verifyToken<{ k: string; a: string }>(c);

  const shell = (node: React.ReactNode) => (
    <main style={{ minHeight: "100dvh", background: "#fff", color: "#1B2130", fontFamily: "-apple-system,'Apple SD Gothic Neo','Pretendard',system-ui,sans-serif" }}>
      <div style={{ maxWidth: 440, margin: "0 auto", padding: "28px 20px" }}>{node}</div>
    </main>
  );

  if (!p?.k || !p?.a) {
    return shell(
      <p style={{ color: "#59616E", textAlign: "center", padding: "40px 0", lineHeight: 1.7 }}>
        링크가 만료됐어요.<br />단톡방 링크로 다시 로그인해 주세요.
      </p>
    );
  }

  const db = supabaseAdmin();
  const { data: teachers } = await db
    .from("teachers")
    .select("id, name")
    .eq("academy_id", p.a)
    .is("kakao_id", null)
    .order("name");

  return shell(
    <ClaimClient token={c!} teachers={(teachers ?? []).map((t) => ({ id: t.id, name: t.name }))} />
  );
}
