// 강사 피드백 입력 페이지. 접속: 카카오 로그인 세션 쿠키 또는 ?s=<서명토큰>(테스트).
import { teacherAuth } from "@/lib/teacher-session";
import { currentCycle } from "@/lib/grading";
import { loadRoster } from "@/lib/feedback-data";
import FeedbackForm from "./feedback-form";

export const metadata = { title: "수업 피드백" };
export const dynamic = "force-dynamic";

export default async function TeacherFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ s?: string; e?: string }>;
}) {
  const { s } = await searchParams;
  const auth = await teacherAuth(s);

  if (!auth) {
    return (
      <Shell>
        <p style={{ color: "#59616E", padding: "48px 28px", textAlign: "center", lineHeight: 1.8 }}>
          로그인이 필요해요.<br />단톡방의 링크로 <b>카카오 로그인</b> 후 들어와 주세요.
        </p>
      </Shell>
    );
  }

  const cycle = currentCycle();
  const tasks = await loadRoster(auth.academyId, cycle);

  return (
    <Shell>
      <FeedbackForm tasks={tasks} token={s ?? ""} />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main
      style={{
        minHeight: "100dvh",
        background: "#FFFFFF",
        fontFamily:
          "-apple-system, 'Apple SD Gothic Neo', 'Pretendard', system-ui, sans-serif",
        color: "#1B2130",
      }}
    >
      <div style={{ maxWidth: 480, margin: "0 auto" }}>{children}</div>
    </main>
  );
}
