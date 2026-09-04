import { SolapiMessageService } from "solapi";
import { formatKstDateTime } from "@/lib/kst";

let client: SolapiMessageService | null = null;

function getClient() {
  if (!client) {
    client = new SolapiMessageService(
      process.env.SOLAPI_API_KEY!,
      process.env.SOLAPI_API_SECRET!
    );
  }
  return client;
}

export async function sendCheckinAlimtalk(params: {
  to: string;
  studentName: string;
  checkedInAt: string;
}) {
  const { date, time } = formatKstDateTime(params.checkedInAt);

  await getClient().send({
    to: params.to,
    from: process.env.SOLAPI_SENDER_PHONE,
    text: `${params.studentName} 학생 출석했습니다.`,
    kakaoOptions: {
      pfId: process.env.SOLAPI_PFID!,
      templateId: process.env.SOLAPI_TEMPLATE_ID!,
      variables: {
        "#{학생이름}": params.studentName,
        "#{출석날짜}": date,
        "#{출석시간}": time,
      },
    },
  });
}
