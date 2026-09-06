type TemplateType =
  | "first_checkin"
  | "absence_streak"
  | "special_day"
  | "regular_feedback";

function buildContext(input: {
  studentName: string;
  templateType: TemplateType;
  keyword: string;
  daysSince?: number;
}) {
  const { studentName, templateType, keyword, daysSince } = input;

  switch (templateType) {
    case "first_checkin":
      return `${studentName} 학생이 오늘 학원에 처음 체크인했습니다.${
        keyword ? ` 원장님이 남긴 메모: "${keyword}"` : ""
      }`;
    case "absence_streak":
      return `${studentName} 학생이 ${daysSince ?? "여러"}일째 학원에 나오지 않고 있습니다. 걱정과 안부를 담아 다시 나오도록 부드럽게 독려하는 메시지가 필요합니다.${
        keyword ? ` 원장님이 남긴 메모: "${keyword}"` : ""
      }`;
    case "special_day":
      return `${studentName} 학생의 특별한 날을 맞아 축하/응원하는 메시지가 필요합니다. 특별한 날: "${keyword}"`;
    case "regular_feedback":
      return `${studentName} 학생에 대한 정기 피드백 메시지가 필요합니다. 원장님이 남긴 학생 근황/메모: "${keyword}"`;
  }
}

const INSTRUCTION_FOOTER = `
위 내용을 바탕으로 학부모에게 보낼 문자 메시지 초안을 한국어로 작성하세요.
- 학원 원장님이 학부모에게 직접 보내는 것처럼 따뜻하지만 담백한 톤으로 작성하세요.
- 2~4문장, 200자 이내로 작성하세요 (문자메시지 길이).
- 주어진 이름/메모/일수 외의 사실은 절대 지어내지 마세요 (성적, 사건, 구체적 에피소드 등을 임의로 창작하지 마세요).
- 이모지는 과도하게 쓰지 마세요.
- 홍보성 문구나 광고성 표현은 쓰지 마세요.
- 메시지 본문만 출력하세요. 따옴표, 설명, 제목 없이 본문 텍스트만 반환하세요.
`.trim();

export async function generateFeedbackMessage(input: {
  studentName: string;
  templateType: TemplateType;
  keyword: string;
  daysSince?: number;
}): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY가 설정되지 않았습니다");
  }

  const prompt = `${buildContext(input)}\n\n${INSTRUCTION_FOOTER}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${apiKey}`,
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

  if (!res.ok) {
    throw new Error(`Gemini API 오류: ${res.status}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Gemini 응답에서 메시지를 찾을 수 없습니다");
  }

  return text.trim();
}
