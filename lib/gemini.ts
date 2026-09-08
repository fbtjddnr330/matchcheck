type TemplateType =
  | "first_checkin"
  | "absence_streak"
  | "special_day"
  | "regular_feedback";

// 무료 티어 일일 요청 한도(RPD)는 모델별로 독립적으로 집계된다.
// 서로 다른 모델을 여러 개 순서대로 시도하면, 한 모델의 한도가 소진돼도
// 다음 모델의 한도로 계속 무료로 요청을 처리할 수 있다.
const MODELS = [
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-flash-latest",
  "gemini-3.6-flash",
];

async function requestGemini(model: string, prompt: string, apiKey: string) {
  return fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
        },
      }),
    }
  );
}

async function callGemini(prompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY가 설정되지 않았습니다");
  }

  let lastStatus = 0;
  for (const model of MODELS) {
    const res = await requestGemini(model, prompt, apiKey);
    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text ?? "")
        .join("");
      if (typeof text === "string" && text.trim()) {
        return text.trim();
      }
      continue;
    }
    lastStatus = res.status;
  }

  throw new Error(`Gemini API 오류: ${lastStatus}`);
}

function stripMarkdown(text: string): string {
  return text.replace(/[*#`]/g, "").trim();
}

const META_LABEL_RE =
  /^(paragraph|step|section|섹션|단락|문단)\s*\d*\s*[:：.\-)]/i;

function stripMetaLabels(text: string): string {
  return text
    .split("\n")
    .filter((line) => !META_LABEL_RE.test(line.trim()))
    .join("\n")
    .trim();
}

function formatFeedbackText(text: string): string {
  const stripped = stripMetaLabels(stripMarkdown(text));
  const lines = stripped
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (
    lines.length > 1 &&
    /^(안녕하세요|반갑습니다|안녕하십니까)/.test(lines[0])
  ) {
    lines.shift();
  }

  return lines.join("\n");
}

function buildSituation(input: {
  templateType: TemplateType;
  keyword: string;
  daysSince?: number;
}) {
  const { templateType, keyword, daysSince } = input;

  switch (templateType) {
    case "first_checkin":
      return `학생이 학원에 처음 체크인했습니다.${
        keyword ? ` 강사가 남긴 메모: "${keyword}"` : ""
      }`;
    case "absence_streak":
      return `학생이 ${daysSince ?? "여러"}일째 학원에 나오지 않고 있습니다. 걱정과 안부를 담아 다시 나오도록 부드럽게 독려하는 메시지가 필요합니다.${
        keyword ? ` 강사가 남긴 메모: "${keyword}"` : ""
      }`;
    case "special_day":
      return `학생의 특별한 날을 맞아 축하/응원하는 메시지가 필요합니다. 특별한 날: "${keyword}"`;
    case "regular_feedback":
      return `정기 피드백 메시지가 필요합니다. 강사가 남긴 이번 메모: "${keyword}"`;
  }
}

function buildCommonRules(studentName: string) {
  return `
학생 이름은 전체 문장에서 최대 2번까지만 사용하세요. 그 외에는 "학생", "친구" 같은 표현이나 주어 생략으로 자연스럽게 대체하고, "우리 아이"/"우리 ${studentName}이" 같은 소유 표현은 쓰지 마세요.
이 피드백은 수업 당일이 아니라 며칠 지난 뒤에 작성될 수도 있습니다. "오늘" 같은 당일 표현은 쓰지 말고, "이번 수업에서는"/"최근 수업에서는" 식으로 표현하세요.
실제 날씨나 계절을 알 수 없으니 "쌀쌀해진 날씨에", "더위에" 같은 날씨·계절 인사는 절대 넣지 마세요.
이전 기록과 비교해 달라진 점이 있을 때만 자연스럽게 언급하고, 억지로 지어내지 마세요.
마무리에는 다음 계획을 짧게 담되, 메모에 없으면 일반적인 격려로 마무리하세요.
메모에 없는 구체적 기술명, 수치, 에피소드는 절대 지어내지 마세요.
부족한 부분은 지적이 아니라 성장 과정의 흐름으로 자연스럽게 녹여서 표현하세요.
"ㅋㅋ" 같은 웃음 표현은 실제로 웃기거나 유쾌한 내용일 때만 아주 가끔 쓰고, 상황과 안 맞으면 절대 습관적으로 넣지 마세요.
"Paragraph 1", "Step 2", "섹션", "단락" 같은 구조 설명이나 메타 표시는 절대 포함하지 말고, 학부모에게 바로 보낼 완성된 문자 내용만 출력하세요.
`.trim();
}

const DEFAULT_FORMAT_RULES = `
형식 규칙:
- 2~4문장으로 작성하고, 문장마다 줄바꿈하세요.
- 이모지, 해시태그, 마크다운 기호는 쓰지 마세요.
- 인사말 없이 바로 본문으로 시작하세요.
`.trim();

function buildContextBlock(input: {
  studentName: string;
  templateType: TemplateType;
  keyword: string;
  daysSince?: number;
  history?: { date: string; note: string }[];
}) {
  const lines = [
    `학생 이름: ${input.studentName}`,
    `상황: ${buildSituation(input)}`,
  ];
  if (input.history && input.history.length > 0) {
    const historyLines = input.history.map((h) => `- ${h.date}: ${h.note}`).join("\n");
    lines.push(`이전 수업 기록 (오래된 순):\n${historyLines}`);
  }
  return lines.join("\n");
}

export async function generateFeedbackMessage(input: {
  studentName: string;
  academyName: string;
  templateType: TemplateType;
  keyword: string;
  daysSince?: number;
  promptTemplate?: string | null;
  history?: { date: string; note: string }[];
}): Promise<string> {
  const contextBlock = buildContextBlock(input);
  const commonRules = buildCommonRules(input.studentName);

  if (input.promptTemplate) {
    const prompt = `${input.promptTemplate}

${commonRules}
마크다운 기호(*, #, \` 등)는 사용하지 마세요.

${contextBlock}

위 내용을 바탕으로 학부모에게 보낼 피드백 문자를 작성해 주세요. 문자 메시지로 바로 보낼 수 있는 완성된 내용만 출력하세요.`;
    const text = await callGemini(prompt);
    return stripMetaLabels(stripMarkdown(text));
  }

  const prompt = `당신은 "${input.academyName}" 학원의 강사입니다. 따뜻한 톤으로 학부모에게 보낼 피드백 문자를 작성하세요.

${commonRules}

${DEFAULT_FORMAT_RULES}

${contextBlock}

위 내용을 바탕으로 학부모에게 보낼 피드백 문자를 작성해 주세요. 문자 메시지로 바로 보낼 수 있는 완성된 내용만 출력하세요.`;
  const text = await callGemini(prompt);
  return formatFeedbackText(text);
}

export async function generatePromptTemplateFromExamples(
  examples: string[]
): Promise<string> {
  const exampleBlock = examples
    .map((e, i) => `[예시 ${i + 1}]\n${e}`)
    .join("\n\n");

  const prompt = `다음은 학원 원장님/강사가 실제로 학부모에게 보낸 피드백 문자 예시들입니다.

${exampleBlock}

각 예시의 말투, 어휘 선택, 문장 길이, 인사말 유무, 이모지 사용 여부, 줄바꿈 형식 등을 분석해서, 앞으로 비슷한 스타일의 피드백 메시지를 생성할 때 AI에게 줄 지시문(prompt)을 작성해주세요. 지시문만 출력하고 다른 설명은 붙이지 마세요.`;

  const text = await callGemini(prompt);
  return stripMarkdown(text);
}
