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

// 결제완료 알림톡. 템플릿 "결제완료 알림"(승인됨) 사용. 다음결제일은 보통 "매달 25~말일" 고정.
const PAYMENT_TEMPLATE_ID = process.env.SOLAPI_PAYMENT_TEMPLATE_ID || "KA01TP260430131644392YKeG1qlYsFs";
export async function sendPaymentAlimtalk(params: {
  to: string;
  studentName: string;
  payDate: string;
  amount: string; // 숫자+콤마(원·₩ 없이), 예 "144,000"
  nextDate: string;
}) {
  await getClient().send({
    to: params.to,
    from: process.env.SOLAPI_SENDER_PHONE,
    text: `${params.studentName} 학부모님, 교육비 결제가 정상 처리되었습니다. 결제일 ${params.payDate} / 결제금액 ${params.amount}원 / 다음 결제 예정일 ${params.nextDate}`,
    kakaoOptions: {
      pfId: process.env.SOLAPI_PFID!,
      templateId: PAYMENT_TEMPLATE_ID,
      variables: {
        "#{학생이름}": params.studentName,
        "#{결제일}": params.payDate,
        "#{결제금액}": params.amount,
        "#{다음결제일}": params.nextDate,
      },
    },
  });
}

// 피드백 메시지 발송. v1 은 LMS(장문문자)로 보냄 — 알림톡 템플릿 심사(3~5일)를 안 기다려도 됨.
// 나중에 피드백 전용 알림톡 템플릿이 승인되면 SOLAPI_FEEDBACK_TEMPLATE_ID 로 kakaoOptions 추가.
export async function sendFeedbackMessage(params: { to: string; text: string }) {
  await getClient().send({
    to: params.to,
    from: process.env.SOLAPI_SENDER_PHONE,
    text: params.text,
  });
}

export function describeSolapiError(err: unknown): string {
  const data = (err as { response?: { data?: unknown } })?.response?.data as
    | {
        failedMessageList?: { statusMessage?: string }[];
        errorMessage?: string;
        message?: string;
      }
    | undefined;
  const message =
    data?.failedMessageList?.[0]?.statusMessage ||
    data?.errorMessage ||
    data?.message ||
    (err as Error)?.message ||
    "";

  if (/잔액|포인트|balance|deposit/i.test(message)) return "솔라피 잔액 부족";
  if (/api ?key|인증|unauthorized/i.test(message)) return "인증 오류";
  if (/network|timeout|econn/i.test(message)) return "통신 오류";
  if (/template/i.test(message)) return "템플릿 오류";
  return message ? message.slice(0, 40) : "발송 실패";
}
