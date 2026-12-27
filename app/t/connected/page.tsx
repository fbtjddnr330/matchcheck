// 강사 카카오 연결 결과 페이지.
export default async function Connected({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  const { ok, e } = await searchParams;
  const success = ok === "1" && !e;

  const msg = success
    ? "연결 완료!"
    : e === "cancel"
      ? "연결이 취소됐어요"
      : "연결에 실패했어요";
  const sub = success
    ? "이제 피드백 입력 알림을 카톡 '나와의 채팅방'으로 받아요. 이 창은 닫으셔도 됩니다."
    : "원장님께 받은 링크로 다시 시도해 주세요.";

  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        padding: "24px",
        fontFamily:
          "-apple-system, 'Apple SD Gothic Neo', system-ui, sans-serif",
        background: "#f4f7fc",
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 20,
          padding: "32px 24px",
          maxWidth: 360,
          textAlign: "center",
          boxShadow: "0 18px 44px -20px rgba(24,40,80,.3)",
        }}
      >
        <div style={{ fontSize: 44, marginBottom: 12 }}>
          {success ? "✅" : "⚠️"}
        </div>
        <h1 style={{ fontSize: 20, margin: "0 0 10px", fontWeight: 700 }}>
          {msg}
        </h1>
        <p style={{ margin: 0, color: "#6a7486", fontSize: 14, lineHeight: 1.6 }}>
          {sub}
        </p>
      </div>
    </main>
  );
}
