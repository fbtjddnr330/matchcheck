type TemplateType =
  | "first_checkin"
  | "absence_streak"
  | "special_day"
  | "regular_feedback";

// gemini-flash-latest가 트래픽 급증으로 503을 반환하는 경우가 있어,
// 안정적으로 동작해온 고정 버전을 2차 폴백으로 둔다.
const MODELS = ["gemini-flash-latest", "gemini-3.6-flash"];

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
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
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

function formatFeedbackText(text: string): string {
  const stripped = stripMarkdown(text);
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
  studentName: string;
  templateType: TemplateType;
  keyword: string;
  daysSince?: number;
}) {
  const { studentName, templateType, keyword, daysSince } = input;

  switch (templateType) {
    case "first_checkin":
      return `${studentName} 학생이 학원에 처음 체크인했습니다.${
        keyword ? ` 강사가 남긴 메모: "${keyword}"` : ""
      }`;
    case "absence_streak":
      return `${studentName} 학생이 ${daysSince ?? "여러"}일째 학원에 나오지 않고 있습니다. 걱정과 안부를 담아 다시 나오도록 부드럽게 독려하는 메시지가 필요합니다.${
        keyword ? ` 강사가 남긴 메모: "${keyword}"` : ""
      }`;
    case "special_day":
      return `${studentName} 학생의 특별한 날을 맞아 축하/응원하는 메시지가 필요합니다. 특별한 날: "${keyword}"`;
    case "regular_feedback":
      return `${studentName} 학생에 대한 정기 피드백 메시지가 필요합니다. 강사가 남긴 이번 메모: "${keyword}"`;
  }
}

const COMMON_RULES = `
공통 규칙:
- 학생 이름은 문장에서 최대 2번까지만 사용하고, "우리 아이" 같은 소유 표현은 쓰지 마세요.
- "오늘"처럼 당일 작성을 전제하는 표현은 쓰지 마세요 (피드백이 며칠 후에 작성될 수 있습니다) — "이번 수업에서는" 같은 표현을 쓰세요.
- 이전 기록과 비교해 달라진 점이 있을 때만 자연스럽게 언급하고, 없으면 억지로 비교하지 마세요.
- 메모에 없는 구체적 기술명, 수치, 에피소드는 절대 지어내지 마세요.
- 약점이나 부족한 부분은 지적이 아니라 성장 과정으로 자연스럽게 녹여서 표현하세요.
`.trim();

const DEFAULT_FORMAT_RULES = `
형식 규칙:
- 2~4문장으로 작성하고, 문장마다 줄바꿈하세요.
- 이모지, 해시태그, 마크다운 기호는 쓰지 마세요.
- 인사말 없이 바로 본문으로 시작하세요.
`.trim();

function buildHistoryBlock(history?: { date: string; note: string }[]) {
  if (!history || history.length === 0) return "";
  const lines = history.map((h) => `- ${h.date}: ${h.note}`).join("\n");
  return `\n\n과거 기록(오래된 순, 참고용):\n${lines}`;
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
  const situation = buildSituation(input);
  const historyBlock = buildHistoryBlock(input.history);

  if (input.promptTemplate) {
    const prompt = `${input.promptTemplate}\n\n${COMMON_RULES}\n\n상황: ${situation}${historyBlock}\n\n메시지 본문만 출력하세요. 따옴표, 설명, 제목 없이 본문 텍스트만 반환하세요.`;
    const text = await callGemini(prompt);
    return stripMarkdown(text);
  }

  const prompt = `당신은 "${input.academyName}" 학원의 강사입니다. 따뜻한 톤으로 학부모에게 보낼 피드백 문자를 작성하세요.

${COMMON_RULES}

${DEFAULT_FORMAT_RULES}

상황: ${situation}${historyBlock}

메시지 본문만 출력하세요. 따옴표, 설명, 제목 없이 본문 텍스트만 반환하세요.`;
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
