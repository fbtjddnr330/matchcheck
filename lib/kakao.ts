// 카카오 '나에게 보내기'(talk/memo) + 로그인 토큰 관리.
// 매치AI(matchai-hub)의 _lib.js 카카오 블록을 매치케어(TS/Supabase)로 포팅.
// 용도: 강사가 카카오 로그인(talk_message 동의) → 피드백 입력 알림을 강사 '나와의 채팅방'으로 발송.
// env: KAKAO_REST_KEY, KAKAO_CLIENT_SECRET(선택), TOKEN_KEY(토큰 암호화), KAKAO_ADMIN_KEY(연결끊기 웹훅, 선택)
// 주의: 링크 버튼이 눌리려면 카카오 앱 [제품 링크 관리 > 웹 도메인]에 서비스 도메인이 등록돼 있어야 함.

import crypto from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";

const KAKAO_AUTH = "https://kauth.kakao.com/oauth/authorize";
const KAKAO_TOKEN = "https://kauth.kakao.com/oauth/token";

export type KakaoTokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  refresh_token_expires_in?: number;
};

function restKey(): string {
  const k = process.env.KAKAO_REST_KEY;
  if (!k) throw new Error("KAKAO_REST_KEY 가 설정되지 않았습니다");
  return k;
}

async function kakaoForm(
  url: string,
  data: Record<string, string>,
  token?: string
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(url, {
    method: "POST",
    headers,
    body: new URLSearchParams(data),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`kakao ${r.status} ${JSON.stringify(j)}`);
  return j;
}

async function kakaoGet(url: string, token: string) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`kakao ${r.status} ${JSON.stringify(j)}`);
  return j;
}

// ---------- 로그인 ----------

export function buildAuthUrl(
  redirectUri: string,
  state: string,
  opts?: { requestMessageScope?: boolean }
) {
  const params = new URLSearchParams({
    client_id: restKey(),
    redirect_uri: redirectUri,
    response_type: "code",
    state,
  });
  // 처음 로그인은 기본 스코프, 메시지 동의가 빠졌으면 again 으로 talk_message 만 다시 요청
  if (opts?.requestMessageScope) params.set("scope", "talk_message");
  return `${KAKAO_AUTH}?${params.toString()}`;
}

function tokenRequest(extra: Record<string, string>): Promise<KakaoTokenResponse> {
  const data: Record<string, string> = { client_id: restKey(), ...extra };
  if (process.env.KAKAO_CLIENT_SECRET)
    data.client_secret = process.env.KAKAO_CLIENT_SECRET;
  return kakaoForm(KAKAO_TOKEN, data) as Promise<KakaoTokenResponse>;
}

export function exchangeCode(code: string, redirectUri: string) {
  return tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
  });
}

export const kakaoMe = (accessToken: string) =>
  kakaoGet("https://kapi.kakao.com/v2/user/me", accessToken);

// talk_message 가 agreed 여야 '나에게 보내기' 가능
export async function kakaoAgreedScopes(accessToken: string): Promise<string[]> {
  const j = await kakaoGet(
    "https://kapi.kakao.com/v2/user/scopes",
    accessToken
  );
  return (j.scopes || [])
    .filter((s: { agreed?: boolean }) => s.agreed)
    .map((s: { id: string }) => s.id);
}

// ---------- 토큰 암호화 (AES-256-GCM) ----------
// TOKEN_KEY 가 없으면 평문 저장(개발용). 'enc1:' 접두사로 암호화 여부 구분.
// ⚠️ TOKEN_KEY 를 바꾸거나 지우면 저장된 토큰을 못 풀어 알림이 끊김 — 절대 바꾸지 말 것.
function tokKey(): Buffer | null {
  const k = process.env.TOKEN_KEY;
  return k
    ? crypto.createHash("sha256").update("kakao-token:" + k).digest()
    : null;
}

export function encTok(v: string | null | undefined): string | null {
  if (!v) return v ?? null;
  const k = tokKey();
  if (!k || String(v).startsWith("enc1:")) return v;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", k, iv);
  const ct = Buffer.concat([c.update(String(v), "utf8"), c.final()]);
  return (
    "enc1:" +
    Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64url")
  );
}

export function decTok(v: string | null | undefined): string | null {
  if (!v || !String(v).startsWith("enc1:")) return v ?? null;
  const k = tokKey();
  if (!k) throw new Error("TOKEN_KEY 없음: 암호화된 카카오 토큰을 풀 수 없습니다");
  const b = Buffer.from(String(v).slice(5), "base64url");
  const d = crypto.createDecipheriv("aes-256-gcm", k, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

// ---------- 강사 토큰 저장/조회 ----------

export async function saveTeacherTokens(params: {
  teacherId: string;
  academyId: string;
  kakaoId: string;
  tokens: KakaoTokenResponse;
  scopes: string[];
}) {
  const now = Date.now();
  const { tokens } = params;
  const row: Record<string, unknown> = {
    teacher_id: params.teacherId,
    academy_id: params.academyId,
    kakao_id: params.kakaoId,
    access_token: encTok(tokens.access_token),
    expires_at: new Date(now + tokens.expires_in * 1000).toISOString(),
    scopes: params.scopes,
    updated_at: new Date().toISOString(),
  };
  if (tokens.refresh_token) {
    row.refresh_token = encTok(tokens.refresh_token);
    row.refresh_expires_at = new Date(
      now + (tokens.refresh_token_expires_in ?? 0) * 1000
    ).toISOString();
  }
  await supabaseAdmin()
    .from("teacher_kakao_tokens")
    .upsert(row, { onConflict: "teacher_id" });
}

// 강사 액세스 토큰 꺼내기 (만료 10분 전이면 갱신 후 저장). 토큰 없으면 null.
export async function teacherAccessToken(
  teacherId: string
): Promise<string | null> {
  const { data: row } = await supabaseAdmin()
    .from("teacher_kakao_tokens")
    .select("*")
    .eq("teacher_id", teacherId)
    .maybeSingle();
  if (!row) return null;

  const at = decTok(row.access_token);
  const rt = decTok(row.refresh_token);
  if (new Date(row.expires_at).getTime() - Date.now() > 10 * 60 * 1000) {
    return at;
  }
  if (!rt) return at; // 갱신 토큰 없으면 있는 거라도 반환
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: rt });
  const patch: Record<string, unknown> = {
    access_token: encTok(t.access_token),
    expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (t.refresh_token) {
    patch.refresh_token = encTok(t.refresh_token);
    patch.refresh_expires_at = new Date(
      Date.now() + (t.refresh_token_expires_in ?? 0) * 1000
    ).toISOString();
  }
  await supabaseAdmin()
    .from("teacher_kakao_tokens")
    .update(patch)
    .eq("teacher_id", teacherId);
  return t.access_token;
}

// ---------- 나에게 보내기 ----------
// buttons: [{title, url}] 최대 2개. 주면 button(단일) 대신 씀.
export async function sendMemo(
  accessToken: string,
  opts: {
    text: string;
    url: string;
    button?: string;
    buttons?: { title: string; url: string }[];
  }
) {
  const template: Record<string, unknown> = {
    object_type: "text",
    text: opts.text.slice(0, 200),
    link: { web_url: opts.url, mobile_web_url: opts.url },
  };
  if (opts.buttons?.length) {
    template.buttons = opts.buttons.slice(0, 2).map((b) => ({
      title: b.title,
      link: { web_url: b.url, mobile_web_url: b.url },
    }));
  } else {
    template.button_title = opts.button ?? "입력하러 가기";
  }
  return kakaoForm(
    "https://kapi.kakao.com/v2/api/talk/memo/default/send",
    { template_object: JSON.stringify(template) },
    accessToken
  );
}
