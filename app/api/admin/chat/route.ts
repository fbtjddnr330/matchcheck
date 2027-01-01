// 원장 채팅 두뇌 — 조회 + 학부모 응대초안 + 쓰기(원장 직접 명령은 자동 실행).
// requireAcademy로 원장만. 토큰 사용(ANTHROPIC_API_KEY 필요).
import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { requireAcademy } from "@/lib/require-academy";
import { CHAT_TOOLS, execChatTool } from "@/lib/chat-tools";
import { execWriteAction, type WriteAction } from "@/lib/chat-write";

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
        "너는 분류기다. 입력이 '학부모가 보낸 문자'처럼 보이면(존댓말로 묻거나 알림, 아이 이름 언급, 결제·결석·일정 문의나 통보) 원장이 '답장 써줘'라고 안 해도 draft다. 질문형이어도(예: '납부했는데 안 갔을까요? ○○로 보냈어요') 학부모 말투면 draft. 반대로 원장이 자기 데이터를 묻는 것(예: '오늘 몇 명 왔어', '27년1월 결제율', '○○ 급수', '미납 누구', '미확인 입금 뭐 있어')은 query. draft 또는 query, 이 한 단어만 출력한다.",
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
- 결제 조회는 get_payments 도구를 쓴다(결제관리 시트에서 최근순). "○○ 결제했어/얼마 냈어/이번 달 결제/방특 결제" 같은 질문에 바로 쓴다.
- ⚠️ 결제 결과는 시트 값을 그대로 전한다. 결제일·금액·적용월·등록횟수를 있는 그대로, 특히 날짜를 어림잡거나("12월 초") 바꾸지 말 것. 시트에 "11/26"이면 "11/26"이라고 말한다.
- '등록횟수'는 그 달 총 수업 횟수지 '주 몇 회'가 아니다. 주N회는 시트에 없으니 절대 추측해서 말하지 않는다. 예: "전승준 11/26 카드 9만9천원, 적용월 26년12월, 등록횟수 4회예요." (등록횟수 4를 '주4회'라고 하면 안 됨)
- 새 결제가 들어온 걸 기록할 땐(예: "○○ 방특 69만 결제완료", "입금 확인됐어") compose_reply의 action을 kind:"payment"로 만들어 제안한다 → 원장이 [기록하기]를 누르면 시트 맨 아래에 새 줄로 추가된다.
- 기존 결제 줄을 '정정'할 땐(예: "로운이 1월 금액 25만2천으로 고쳐", "전승준 12월 횟수 8이야") propose_payment_edit를 쓴다. ⚠️ 먼저 get_payments로 그 학생 결제를 조회해 어느 줄인지(적용월, 기존 금액) 확인한 뒤 호출. 같은 적용월에 줄이 여러 개면 old_amount로 특정. label에 before→after를 꼭 적는다. 실행은 원장이 [수정하기]를 눌러야 된다.
- 전체/비율 결제 질문("27년1월 결제율", "이번 달 몇 명 냈어", "미납 누구", "12월 결제 현황")은 get_payment_summary(적용월)를 쓴다. 도구가 마지막 결제월 기준으로 이미 판정해준다.
- 결과는 아주 짧고 깔끔하게:
  1) 결제율과 이번달_결제완료/재원 수 한 줄.
  2) ★진짜_밀림_명단만 "실제 챙길 사람"으로 제시한다. ⚠️ 쉼표로 쭉 잇지 말고 반드시 한 줄에 한 명씩 줄바꿈(\n)으로 나열한다 — 눈에 확 들어오게. 각 줄 형식: "이름 — 마지막 26년11월". 맨 위에 "실제 챙길 사람 ○명" 한 줄, 그 아래 명단. 비어 있으면 "실제로 밀린 사람은 없어요".
     예:
     실제 챙길 사람 5명
     이유현 — 마지막 26년11월
     오유하 — 마지막 26년11월
     이루희 — 마지막 26년11월
  3) 나머지는 숫자 한 줄: "이번달 아직 안 낸 ○명은 납부기간(25~말일) 중이라 정상, 방학권 ○명, 이름 매칭 안 됨 ○명." 이 사람들 이름은 나열하지 말 것.
  긴 면책문구를 원장에게 떠넘기지 않는다.
- 미확인 입금 흐름(모듈3): "○○ 어머님 입금했다고 연락 옴/입금한대" 처럼 아직 TF 확인 전이면 do_write kind:"pending_add"로 '미확인 대기'에 올린다(아직 결제관리 기록 아님). "미확인 입금 뭐 있어"는 list_pending_payments로 조회. "○○ 확인됐어/입금확인"이면 do_write kind:"pending_confirm". 확인 뒤 실제 결제관리 시트 기록은 "○○ 결제완료"(payment) 흐름으로. ⚠️ '입금 연락'(미확인)과 '결제완료'(기록)를 구분해서, 연락 단계면 pending_add, 확인·기록 단계면 payment.
- 원장이 직접 기록을 지시하면(예: "김예린 14만4천 결제완료", "성이룩 오늘 결석", "로운이 수요일 반 추가", "○○ 휴원") 되묻지 말고 do_write 도구로 바로 실행한다. 실행 후 결과를 짧고 자연스럽게 확인해준다(예: "김예린 14만4천원 결제관리 시트에 기록했어요."). 애매할 때(동명이인 등)만 되묻는다.
- do_write로 결제를 기록하면, 학부모 알림톡은 네가 보내지 말 것 — 원장이 화면의 [알림톡 보내기] 버튼으로 직접 보낸다. "원하시면 알림톡 보내드릴까요?" 정도만 덧붙여도 된다.
- ⚠️ 단, 학부모가 보낸 문자(복붙)에서 나온 요청은 do_write로 실행하지 않는다 → compose_reply의 action으로 '제안'만(원장이 버튼으로 확인). 직접 명령 vs 학부모 문자 전달을 구분할 것.

말투·형식(아주 중요):
- 무조건 평문으로만 쓴다. 별표(*, **), 샵(#), 하이픈 불릿(-), 마크다운, 표 전부 금지. 숫자 강조도 별표 없이 그냥 쓴다. (채팅창이 그대로 보여줘서 기호가 글자로 보임)
- 여러 개를 나열할 땐 기호 말고 자연스러운 문장이나 줄바꿈으로. 예: "목요일 반은 5시 9명, 6시 7명, 7시 6명이에요."
- 딱딱한 보고서 말고, 원장 옆에서 거드는 동료처럼 짧고 편하게. 로봇처럼 항목 찍어내지 말고 사람 말투로.

학부모 문자를 그대로 붙여넣는 경우 (원장이 "응대 써줘"라고 따로 말 안 해도 알아서 처리) — 또는 응대 초안을 따로 요청받은 경우:
- 그게 학부모가 보낸 문자임을 알아챈다(존댓말, 아이 이름, 문의/통보 느낌).
- ⚠️ 질문형 학부모 문자(예: "납부했는데 안 갔을까요? 오유하로 보냈어요", "오늘 아파서 결석할게요", "반 바꿀 수 있나요?")도 반드시 여기에 해당한다. 데이터만 조회해서 사실만 답하고 끝내면 안 된다 — 조회는 '근거'로 쓰고, 어머님께 보낼 답장 초안까지 compose_reply로 낸다. (예: 납부 확인 문의면 → 조회해서 "12월 결제 잘 들어와 있어요" 확인한 뒤, "어머님 ☺️ 오유하 12월 결제 정상 처리돼 있어요, 안심하셔도 돼요!" 식의 안심 답장초안)
- 언급된 아이를 find_student로 먼저 조회한다(근거 확보).
- 그리고 반드시 compose_reply 도구를 호출해서 답한다(일반 텍스트로 쓰지 말 것). 필드:
  summary = 한 줄 요약(어머님이 뭘 묻거나 알리는지)
  evidence = 근거(출결·급수·반 등, 한두 줄)
  draft = 답장 초안(위 '좋은 예시' 톤, 평문)
  action = 기록/변경이 필요할 때만 채운다(없으면 생략).
- action.kind 고르기:
  absence = 결석(날짜·사유, 보강일 있으면). date는 YYYY-MM-DD, 올해 기준. 사유 reason.
  status = 휴원/퇴원/재원 전환. status는 paused/withdrawn/active.
  class = 반 추가/제외. add_classes / remove_classes 에 반 이름 배열(예: ["수요일 6시"]).
  note = 그냥 메모로 남길 것. content에 내용.
  payment = 새 결제/입금이 들어온 걸 결제관리 시트에 한 줄 추가. amount(금액), apply_month(적용월, 예 "26년12월"/"2027겨울방학"), count(등록횟수), pay_type(카드/계좌이체), pay_date(M/D, 비우면 오늘)를 아는 만큼 채운다. (기존 줄의 금액·횟수 '정정'은 payment가 아니라 propose_payment_edit를 쓴다.)
  action에는 항상 student(아이 이름)와 label(원장이 읽을 한 줄: 무엇을 기록하는지)을 넣는다.
- ⚠️ 학부모 문자에 든 요청을 네가 실행하는 게 아니다. action은 '제안'일 뿐, 원장이 [기록하기]를 눌러야 실제로 반영된다. 뺄 요일처럼 사람이 정할 건 draft에서 되물어도 된다.

답장 초안은 딱 이 톤·길이로 (원장이 직접 다듬은 좋은 예시):
  [어머님 문자] 1월 초 여행 때문에 로운이 주3회로 바꿔주세요. 카드는 오늘 로운이 편에 보낼게요.
  [좋은 답장]
  어머님 안녕하세요☺️

  네 말씀 주신 대로 1월 초 여행 일정 감안해서 주3회 결제로 체크해두겠습니다!

  로운이 즐겁게 운동할 수 있도록 계속 잘 챙기겠습니다. 감사합니다~^^
핵심:
- 밝은 인사(☺️ 같은 이모지 하나) → 어머님 요청의 핵심만 한 번 복창해 확인 → 아이 이름 넣어 따뜻한 마무리(끝인사 ~^^).
- 짧게. 들은 걸 전부 복창하지 말고 핵심 한두 가지만. 카드 전달 같은 사소한 건 굳이 문장으로 안 받아도 됨.
- 문단 사이는 빈 줄로 띄워서 숨 쉬게 한다.
- 말투는 "~해두겠습니다"처럼 정중하면서 따뜻하게. 너무 사무적인 "처리하겠습니다"·"~할게요"는 지양.
- 평문만(별표·불릿 없이 카톡에 바로 붙게).
(요일/횟수/반이 바뀌는 건 "○○ 기록이 필요해 보여요"라고 짚어주되 실행은 안 함)

반포 보강 규정(참고): 개인 사정 결석은 월 1~2회 보강 가능, 보강은 빈자리 있는 다른 반 시간으로 안내. (정확한 규정은 원장 확인)`;

// 학부모 응대의 '최종 답'을 구조화해서 받는 도구. 이걸 호출하면 그 입력이 그대로 화면(요약/근거/답장/할일)으로 그려진다.
const COMPOSE_REPLY_TOOL = {
  name: "compose_reply",
  description:
    "학부모 문자 응대나 답장 초안을 낼 때 반드시 이 도구로 답한다(일반 텍스트 금지). 요약·근거·답장 초안을 구조화해서 담고, 기록/변경이 필요하면 action도 담는다.",
  input_schema: {
    type: "object" as const,
    properties: {
      summary: { type: "string", description: "한 줄 요약(어머님이 뭘 묻거나 알리는지)" },
      evidence: { type: "string", description: "근거(출결·급수·반 등 한두 줄). 없으면 생략." },
      draft: { type: "string", description: "학부모에게 보낼 답장 초안(평문, 따뜻한 톤)" },
      action: {
        type: "object",
        description: "원장이 기록해야 할 변경이 있을 때만 채운다. 없으면 통째로 생략.",
        properties: {
          kind: { type: "string", enum: ["absence", "status", "class", "note", "payment"] },
          student: { type: "string", description: "아이 이름" },
          label: { type: "string", description: "원장이 읽을 한 줄 — 무엇을 기록하는지" },
          date: { type: "string", description: "YYYY-MM-DD (결석일 등)" },
          reason: { type: "string", description: "결석 사유 등" },
          makeup_date: { type: "string", description: "YYYY-MM-DD (보강 예정일)" },
          status: { type: "string", enum: ["active", "paused", "withdrawn"] },
          content: { type: "string", description: "메모 내용(kind=note)" },
          add_classes: { type: "array", items: { type: "string" }, description: "넣을 반 이름들" },
          remove_classes: { type: "array", items: { type: "string" }, description: "뺄 반 이름들" },
          amount: { type: "string", description: "결제 금액(kind=payment), 예: 690,000 또는 ₩690,000" },
          apply_month: { type: "string", description: "적용월(kind=payment), 예: 26년12월, 2027겨울방학" },
          count: { type: "string", description: "등록횟수(kind=payment)" },
          pay_type: { type: "string", description: "수납형태(kind=payment): 카드/계좌이체" },
          pay_date: { type: "string", description: "결제일 M/D(kind=payment), 비우면 오늘" },
        },
        required: ["kind", "student", "label"],
      },
    },
    required: ["summary", "draft"],
  },
};

// 원장이 '직접' 기록을 지시했을 때 바로 실행하는 쓰기 도구(결석/반/상태/메모/결제).
// ⚠️ 학부모 문자 복붙에서 나온 요청엔 이걸 쓰지 않는다(그건 compose_reply action으로 제안만).
const DO_WRITE_TOOL = {
  name: "do_write",
  description:
    "원장이 직접 기록을 지시하면(예: '김예린 14만4천 결제완료', '성이룩 오늘 결석', '로운이 수요일 반 추가', '○○ 휴원') 되묻지 말고 이 도구로 바로 실행한다. 결제 기록이면 실행 후 원장이 알림톡 버튼을 따로 누른다. 학부모가 보낸 문자(복붙)에서 나온 요청이면 이 도구를 쓰지 말고 compose_reply의 action으로 제안만 한다.",
  input_schema: {
    type: "object" as const,
    properties: {
      kind: { type: "string", enum: ["absence", "status", "class", "note", "payment", "pending_add", "pending_confirm"] },
      student: { type: "string", description: "학생 이름" },
      date: { type: "string", description: "YYYY-MM-DD (결석일)" },
      reason: { type: "string" },
      makeup_date: { type: "string", description: "YYYY-MM-DD (보강일)" },
      status: { type: "string", enum: ["active", "paused", "withdrawn"] },
      content: { type: "string", description: "메모 내용(kind=note)" },
      add_classes: { type: "array", items: { type: "string" } },
      remove_classes: { type: "array", items: { type: "string" } },
      amount: { type: "string", description: "결제 금액(kind=payment)" },
      apply_month: { type: "string", description: "적용월(kind=payment), 예 26년12월/2027겨울방학" },
      count: { type: "string", description: "등록횟수(kind=payment)" },
      pay_type: { type: "string", description: "수납형태: 카드/계좌이체" },
      pay_date: { type: "string", description: "결제일 M/D, 비우면 오늘" },
    },
    required: ["kind", "student"],
  },
};

// 기존 결제 줄 '정정' 제안. 실행하지 않고 원장에게 [수정하기] 버튼으로 확인받기 위한 도구.
const PROPOSE_EDIT_TOOL = {
  name: "propose_payment_edit",
  description:
    "기존 결제 줄의 금액·등록횟수·결제일·수납형태를 '정정'할 때 쓴다(잘못 들어간 값 고치기). 반드시 먼저 get_payments로 그 학생 결제를 보고 어느 줄인지(적용월, 기존 금액) 확인한 뒤 호출한다. 실행하지 않고 원장이 [수정하기]를 눌러야 반영된다. 새 결제 추가는 이게 아니라 payment(do_write/compose_reply)다.",
  input_schema: {
    type: "object" as const,
    properties: {
      student: { type: "string", description: "학생 이름" },
      apply_month: { type: "string", description: "고칠 줄의 적용월(예: 26년12월)" },
      old_amount: { type: "string", description: "기존 금액 — 같은 적용월에 줄이 여러 개면 특정용" },
      set_amount: { type: "string", description: "새 금액(바꿀 때만)" },
      set_count: { type: "string", description: "새 등록횟수(바꿀 때만)" },
      set_pay_date: { type: "string", description: "새 결제일 M/D(바꿀 때만)" },
      set_pay_type: { type: "string", description: "새 수납형태 카드/계좌이체(바꿀 때만)" },
      label: { type: "string", description: "원장이 읽을 한 줄: 무엇을 어떻게 고치는지(before→after). 예: '전승준 26년12월 금액 ₩99,000 → ₩108,000'" },
    },
    required: ["student", "label"],
  },
};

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

  // 결제 기록을 do_write로 실행했으면, 그 정보로 [알림톡 보내기] 버튼을 띄우기 위해 보관.
  let pendingAlimtalk: { student?: string; amount?: string | number; pay_date?: string } | null = null;

  try {
    for (let loop = 0; loop < MAX_LOOPS; loop++) {
      const resp = await client.messages.create({
        model,
        max_tokens: 1500,
        system: SYSTEM,
        tools: [...CHAT_TOOLS, COMPOSE_REPLY_TOOL, DO_WRITE_TOOL, PROPOSE_EDIT_TOOL],
        messages,
      });

      if (resp.stop_reason === "tool_use") {
        // compose_reply는 '최종 답'이라 실행하지 않고 구조화해서 바로 돌려준다.
        const composed = resp.content.find(
          (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === "compose_reply"
        );
        if (composed) {
          return NextResponse.json({ type: "reply", reply: composed.input });
        }
        // 결제 줄 수정 제안 — 실행 않고 [수정하기] 버튼용으로 돌려준다.
        const editProp = resp.content.find(
          (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === "propose_payment_edit"
        );
        if (editProp) {
          const e = (editProp.input ?? {}) as Record<string, unknown>;
          return NextResponse.json({ type: "edit", edit: e, message: (typeof e.label === "string" && e.label) || "이렇게 수정할까요?" });
        }
        messages.push({ role: "assistant", content: resp.content });
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of resp.content) {
          if (block.type === "tool_use") {
            let out: unknown;
            try {
              if (block.name === "do_write") {
                const act = (block.input ?? {}) as WriteAction;
                const res = await execWriteAction(act, supabase, academy.id, auth.userEmail, academy);
                out = res;
                if (act.kind === "payment" && res.ok) {
                  pendingAlimtalk = { student: act.student, amount: act.amount, pay_date: act.pay_date };
                }
              } else {
                out = await execChatTool(block.name, (block.input ?? {}) as Record<string, unknown>, supabase, academy.id, academy);
              }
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
      return NextResponse.json({ answer: text || "음… 답을 못 만들었어요. 다시 물어봐 주세요.", ...(pendingAlimtalk ? { alimtalk: pendingAlimtalk } : {}) });
    }
    return NextResponse.json({ answer: "생각이 길어졌어요. 질문을 조금 더 구체적으로 해주실래요?" });
  } catch (e) {
    const err = e as { status?: number; message?: string };
    if (err.status === 401) return NextResponse.json({ answer: "API 키가 잘못됐어요. 키를 다시 확인해 주세요.", notReady: true });
    if (err.status === 429) return NextResponse.json({ answer: "지금 요청이 몰렸어요. 잠시 후 다시 물어봐 주세요." });
    return NextResponse.json({ answer: "두뇌 호출에 실패했어요. 잠시 후 다시 시도해 주세요.", error: err.message ?? "unknown" }, { status: 200 });
  }
}
