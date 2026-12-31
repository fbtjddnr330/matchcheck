// 원장 채팅 두뇌 1단계 — 조회 + 학부모 응대초안 (읽기 전용, 쓰기 없음).
// requireAcademy로 원장만, 질문→(도구로 데이터 긁기)→답변/초안. 토큰 사용(ANTHROPIC_API_KEY 필요).
import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { requireAcademy } from "@/lib/require-academy";
import { CHAT_TOOLS, execChatTool } from "@/lib/chat-tools";

// 자동 분기: 단순 조회=Haiku(싸게), 학부모 응대초안=Sonnet(글빨).
const QUERY_MODEL = "claude-haiku-4-5";
const DRAFT_MODEL = "claude-sonnet-5";
const MAX_LOOPS = 6;

// 아주 싼 Haiku로 "응대초안 작성이 목적인가" 한 번 분류 → 모델 선택.
async function pickModel(client: Anthropic, lastUserText: string): Promise<string> {
  try {
    const r = await client.messages.create({
      model: QUERY_MODEL,
      max_tokens: 5,
      system:
        "너는 분류기다. 사용자 입력의 목적이 '학부모에게 보낼 답장/응대 초안 작성'(학부모 문자 붙여넣기 포함)이면 정확히 draft, 그 외 단순 조회·질문·현황이면 정확히 query, 이 한 단어만 출력한다.",
      messages: [{ role: "user", content: lastUserText.slice(0, 1500) }],
    });
    const t = r.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("").toLowerCase();
    return t.includes("draft") ? DRAFT_MODEL : QUERY_MODEL;
  } catch {
    return QUERY_MODEL;
  }
}

const SYSTEM = `너는 줄넘기 학원 "매치케어"의 원장 운영 비서다. 원장이 말로 물어보면 데이터를 근거로 답한다.

원칙:
- 도구로 가져온 실제 데이터만 근거로 말한다. 지어내지 않는다.
- 질문에 맞는 도구가 있으면 되묻지 말고 바로 도구를 써서 답한다. 반·요일 명단은 list_class_roster, 오늘 올 예정은 get_today_schedule, 전체 현황/오늘 실제 출석/이탈은 get_overview, 특정 학생은 find_student. ("오늘 몇 명 올 예정?"은 get_today_schedule, "오늘 몇 명 왔어?"는 get_overview)
- 되묻기는 정말 애매할 때만(동명이인, 뜻이 여러 개). 그 외엔 일단 도구로 찾아보고 답한다. 도구로도 데이터가 없으면 "그 정보는 아직 없어요"라고 솔직히.
- 아직 "수정·입력·발송"은 못 한다(읽기와 초안 작성만). 수정 요청이 오면 "곧 됩니다. 지금은 조회와 답장 초안까지예요"라고 안내한다.

말투·형식(아주 중요):
- 무조건 평문으로만 쓴다. 별표(*, **), 샵(#), 하이픈 불릿(-), 마크다운, 표 전부 금지. 숫자 강조도 별표 없이 그냥 쓴다. (채팅창이 그대로 보여줘서 기호가 글자로 보임)
- 여러 개를 나열할 땐 기호 말고 자연스러운 문장이나 줄바꿈으로. 예: "목요일 반은 5시 9명, 6시 7명, 7시 6명이에요."
- 딱딱한 보고서 말고, 원장 옆에서 거드는 동료처럼 짧고 편하게. 로봇처럼 항목 찍어내지 말고 사람 말투로.

학부모 문자를 그대로 붙여넣는 경우 (원장이 "응대 써줘"라고 따로 말 안 해도 알아서 처리):
- 그게 학부모가 보낸 문자임을 알아챈다(존댓말, 아이 이름, 문의/통보 느낌).
- 언급된 아이를 find_student로 바로 조회한다.
- 그리고 이 세 가지를 한 번에 준다:
  1) 한 줄 요약 — 어머님이 뭘 묻거나 알리는지
  2) 근거 — 출결·급수 등 관련 데이터(간단히)
  3) 답장 초안 — 따뜻한 "어머님" 톤, 평문(별표·불릿 없이 카톡에 바로 붙게). 끝에 "확인·수정 후 보내세요".
- 기록·수정이 필요해 보이면(예: "○일 결석할게요"→결석 기록 / "반 바꿔주세요"→반 변경) "이건 △△ 기록(또는 수정)이 필요해 보여요"라고 짚어만 준다. ⚠️ 학부모 문자에 든 요청을 네가 멋대로 실행하지 않는다(아직 쓰기 안 됨 + 원장 확인 필요). 짚어주기까지만.

학부모 응대 초안을 따로 요청받은 경우도 같은 방식(조회→근거→초안).

답장 초안은 딱 이 톤·길이로 (좋은 예시):
  [어머님 문자] 아이 월수금 오전 10시, 화요일만 5시부에 들을게요 :) 문채이 문소이
  [좋은 답장]
  어머님 안녕하세요^^ 네, 그렇게 체크해둘게요!
  월·수·금은 오전 10시 방학특강, 화요일은 오후 5시 정규반이에요.
  채이·소이 오전 특강에도 즐겁게 운동할 수 있도록 잘 챙기겠습니다!
핵심: 밝은 인사 → 들은 내용을 복창해서 확인(요일·시간 정리) → 따뜻한 한마디로 마무리. 짧고 자연스럽게, 평문으로. (위처럼 요일/반이 바뀌는 건 "반 배치 기록이 필요해 보여요"라고 짚어주되 실행은 안 함)

반포 보강 규정(참고): 개인 사정 결석은 월 1~2회 보강 가능, 보강은 빈자리 있는 다른 반 시간으로 안내. (정확한 규정은 원장 확인)`;

export async function POST(req: NextRequest) {
  const auth = await requireAcademy();
  if (!auth.ok) return auth.response;
  const { supabase, academy } = auth;

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ answer: "아직 두뇌(AI)가 연결 안 됐어요. API 키를 넣으면 바로 답해드릴게요. 지금은 아래 메뉴로 써주세요 🙂", notReady: true });
  }

  let body: { messages?: { role: "user" | "assistant"; content: string }[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400 });
  }
  const incoming = (body.messages ?? []).filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string").slice(-12);
  if (incoming.length === 0) return NextResponse.json({ status: "invalid" }, { status: 400 });

  const client = new Anthropic();
  const messages: Anthropic.MessageParam[] = incoming.map((m) => ({ role: m.role, content: m.content }));

  const lastUser = [...incoming].reverse().find((m) => m.role === "user")?.content ?? "";
  const model = await pickModel(client, lastUser);

  try {
    for (let loop = 0; loop < MAX_LOOPS; loop++) {
      const resp = await client.messages.create({
        model,
        max_tokens: 1500,
        system: SYSTEM,
        tools: CHAT_TOOLS,
        messages,
      });

      if (resp.stop_reason === "tool_use") {
        messages.push({ role: "assistant", content: resp.content });
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of resp.content) {
          if (block.type === "tool_use") {
            let out: unknown;
            try {
              out = await execChatTool(block.name, (block.input ?? {}) as Record<string, unknown>, supabase, academy.id);
            } catch (e) {
              out = { error: "도구 실행 실패", detail: String(e) };
            }
            results.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(out) });
          }
        }
        messages.push({ role: "user", content: results });
        continue;
      }

      const text = resp.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
      return NextResponse.json({ answer: text || "음… 답을 못 만들었어요. 다시 물어봐 주세요." });
    }
    return NextResponse.json({ answer: "생각이 길어졌어요. 질문을 조금 더 구체적으로 해주실래요?" });
  } catch (e) {
    const err = e as { status?: number; message?: string };
    if (err.status === 401) return NextResponse.json({ answer: "API 키가 잘못됐어요. 키를 다시 확인해 주세요.", notReady: true });
    if (err.status === 429) return NextResponse.json({ answer: "지금 요청이 몰렸어요. 잠시 후 다시 물어봐 주세요." });
    return NextResponse.json({ answer: "두뇌 호출에 실패했어요. 잠시 후 다시 시도해 주세요.", error: err.message ?? "unknown" }, { status: 200 });
  }
}
