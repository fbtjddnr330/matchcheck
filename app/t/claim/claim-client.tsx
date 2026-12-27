"use client";

import { useState } from "react";

export default function ClaimClient({
  token,
  teachers,
}: {
  token: string;
  teachers: { id: string; name: string }[];
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function pick(id: string) {
    setBusy(id);
    setErr(null);
    try {
      const r = await fetch("/api/teacher/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ c: token, teacherId: id }),
      });
      const d = await r.json();
      if (d.status === "ok") {
        window.location.href = "/t/feedback";
        return;
      }
      setErr(d.status === "taken" ? "이미 연결된 이름이에요. 원장님께 문의하세요." : "연결에 실패했어요.");
    } catch {
      setErr("연결에 실패했어요.");
    }
    setBusy(null);
  }

  return (
    <div>
      <h1 style={{ fontSize: 21, fontWeight: 800, margin: "4px 0 6px" }}>본인 이름을 선택해 주세요</h1>
      <p style={{ color: "#59616E", fontSize: 13.5, margin: "0 0 20px" }}>
        한 번만 연결하면 다음부턴 바로 들어와요.
      </p>

      {teachers.length === 0 && (
        <p style={{ color: "#59616E", fontSize: 14, lineHeight: 1.7 }}>
          연결 가능한 이름이 없어요. 원장님께 강사 등록을 요청해 주세요.
        </p>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {teachers.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={busy !== null}
            onClick={() => pick(t.id)}
            style={{
              border: "1px solid #E3E6EC",
              background: busy === t.id ? "#E4F8EC" : "#fff",
              color: "#1B2130",
              borderRadius: 14,
              padding: "16px 18px",
              fontSize: 16,
              fontWeight: 700,
              textAlign: "left",
              cursor: "pointer",
              boxShadow: "0 2px 10px -6px rgba(30,34,70,.12)",
            }}
          >
            {busy === t.id ? "연결 중…" : t.name}
          </button>
        ))}
      </div>

      {err && <p style={{ color: "#d33", fontSize: 13, marginTop: 14 }}>{err}</p>}
    </div>
  );
}
