"use client";

import { useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; content: string };

export default function HomeChat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next = [...messages, { role: "user" as const, content: q }];
    setMessages(next);
    setV("");
    setBusy(true);
    try {
      const r = await fetch("/api/admin/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const d = await r.json();
      setMessages((m) => [...m, { role: "assistant", content: d.answer ?? "답을 못 받았어요." }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "연결에 실패했어요. 잠시 후 다시." }]);
    } finally {
      setBusy(false);
      setTimeout(() => boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: "smooth" }), 50);
    }
  }

  return (
    <div className="w-full">
      {messages.length > 0 && (
        <div ref={boxRef} className="mb-3 max-h-[46vh] overflow-y-auto rounded-2xl border border-[#E8EDE9] bg-white p-4">
          <div className="flex flex-col gap-3">
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "self-end max-w-[85%]" : "self-start max-w-[92%]"}>
                <div
                  className="whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed"
                  style={
                    m.role === "user"
                      ? { background: "#03B254", color: "#fff", borderBottomRightRadius: 6 }
                      : { background: "#F4F6F8", color: "#2a333d", borderBottomLeftRadius: 6 }
                  }
                >
                  {m.content}
                </div>
              </div>
            ))}
            {busy && (
              <div className="self-start rounded-2xl bg-[#F4F6F8] px-3.5 py-2.5 text-[14px] text-[#9AA3AC]" style={{ borderBottomLeftRadius: 6 }}>
                생각 중…
              </div>
            )}
          </div>
        </div>
      )}

      <form
        onSubmit={(e) => { e.preventDefault(); void send(v); }}
        className="flex items-center gap-3 rounded-2xl border-[1.5px] bg-white p-4 pl-5"
        style={{ borderColor: "#03B254", boxShadow: "0 14px 34px -16px rgba(3,178,84,.4)" }}
      >
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="무엇이든 물어보세요 — 예) 오늘 수요일 몇 명 왔어?"
          className="flex-1 bg-transparent text-[#161C24] outline-none placeholder:text-[#9AA3AC]"
          style={{ fontSize: 16 }}
          disabled={busy}
        />
        <button type="submit" aria-label="보내기" disabled={busy} className="grid h-10 w-10 flex-none place-items-center rounded-full text-lg text-white disabled:opacity-50" style={{ background: "#03B254" }}>↑</button>
      </form>
    </div>
  );
}
