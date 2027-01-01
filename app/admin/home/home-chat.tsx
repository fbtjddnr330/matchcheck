"use client";

import { useRef, useState } from "react";

type WriteAction = {
  kind: "absence" | "status" | "class" | "note" | "payment";
  student?: string;
  label?: string;
  date?: string;
  reason?: string;
  makeup_date?: string;
  status?: string;
  content?: string;
  add_classes?: string[];
  remove_classes?: string[];
  pay_type?: string;
  pay_date?: string;
  amount?: string | number;
  apply_month?: string;
  count?: string | number;
};
type Reply = { summary?: string; evidence?: string; draft: string; action?: WriteAction };
type Alim = { student?: string; amount?: string | number; pay_date?: string };
type EditPayload = Record<string, unknown>;
type Msg = { role: "user" | "assistant"; content?: string; reply?: Reply; alimtalk?: Alim; edit?: EditPayload };

const EXECUTABLE = new Set(["absence", "status", "class", "note", "payment"]);
const GREEN = "#03B254";
const GREEN_INK = "#0A7D41";

const CopyIcon = () => (
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </svg>
);

export default function HomeChat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [actState, setActState] = useState<Record<number, "idle" | "busy" | "done" | "err">>({});
  const [actMsg, setActMsg] = useState<Record<number, string>>({});
  const [alimState, setAlimState] = useState<Record<number, "idle" | "busy" | "done" | "err">>({});
  const [alimMsg, setAlimMsg] = useState<Record<number, string>>({});
  const [editState, setEditState] = useState<Record<number, "idle" | "busy" | "done" | "err">>({});
  const [editMsg, setEditMsg] = useState<Record<number, string>>({});
  const boxRef = useRef<HTMLDivElement>(null);

  function scrollDown() {
    setTimeout(() => boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: "smooth" }), 50);
  }

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...messages, { role: "user", content: q }];
    setMessages(next);
    setV("");
    setBusy(true);
    try {
      const r = await fetch("/api/admin/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map((m) => ({ role: m.role, content: m.content ?? m.reply?.draft ?? "" })) }),
      });
      const d = await r.json();
      if (d.type === "reply" && d.reply) {
        const reply = d.reply as Reply;
        setMessages((m) => [...m, { role: "assistant", reply, content: [reply.summary, reply.draft].filter(Boolean).join("\n\n") }]);
      } else if (d.type === "edit" && d.edit) {
        setMessages((m) => [...m, { role: "assistant", content: d.message ?? "이렇게 수정할까요?", edit: d.edit }]);
      } else {
        setMessages((m) => [...m, { role: "assistant", content: d.answer ?? "답을 못 받았어요.", alimtalk: d.alimtalk }]);
      }
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "연결에 실패했어요. 잠시 후 다시." }]);
    } finally {
      setBusy(false);
      scrollDown();
    }
  }

  function copyDraft(i: number, draft: string) {
    navigator.clipboard?.writeText(draft).then(() => {
      setCopied(i);
      setTimeout(() => setCopied((c) => (c === i ? null : c)), 1600);
    });
  }

  async function runAction(i: number, action: WriteAction) {
    if (actState[i] === "busy" || actState[i] === "done") return;
    setActState((s) => ({ ...s, [i]: "busy" }));
    try {
      const r = await fetch("/api/admin/chat/act", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const d = await r.json();
      if (d.ok) {
        setActState((s) => ({ ...s, [i]: "done" }));
        setMessages((m) => [...m, { role: "assistant", content: `✅ ${d.message}` }]);
      } else {
        setActState((s) => ({ ...s, [i]: "err" }));
        setActMsg((s) => ({ ...s, [i]: d.message ?? "기록하지 못했어요." }));
      }
    } catch {
      setActState((s) => ({ ...s, [i]: "err" }));
      setActMsg((s) => ({ ...s, [i]: "기록 중 문제가 생겼어요." }));
    } finally {
      scrollDown();
    }
  }

  async function runAlimtalk(i: number, action: { student?: string; pay_date?: string; amount?: string | number }) {
    if (alimState[i] === "busy" || alimState[i] === "done") return;
    setAlimState((s) => ({ ...s, [i]: "busy" }));
    try {
      const r = await fetch("/api/admin/chat/alimtalk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student: action.student, pay_date: action.pay_date, amount: action.amount }),
      });
      const d = await r.json();
      if (d.ok) {
        setAlimState((s) => ({ ...s, [i]: "done" }));
        setMessages((m) => [...m, { role: "assistant", content: `📨 ${d.message}` }]);
      } else {
        setAlimState((s) => ({ ...s, [i]: "err" }));
        setAlimMsg((s) => ({ ...s, [i]: d.message ?? "알림톡을 못 보냈어요." }));
      }
    } catch {
      setAlimState((s) => ({ ...s, [i]: "err" }));
      setAlimMsg((s) => ({ ...s, [i]: "알림톡 발송 중 문제가 생겼어요." }));
    } finally {
      scrollDown();
    }
  }

  async function runEdit(i: number, edit: EditPayload) {
    if (editState[i] === "busy" || editState[i] === "done") return;
    setEditState((s) => ({ ...s, [i]: "busy" }));
    try {
      const r = await fetch("/api/admin/chat/act", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: { kind: "payment_edit", ...edit } }),
      });
      const d = await r.json();
      if (d.ok) {
        setEditState((s) => ({ ...s, [i]: "done" }));
        setMessages((m) => [...m, { role: "assistant", content: `✅ ${d.message}` }]);
      } else {
        setEditState((s) => ({ ...s, [i]: "err" }));
        setEditMsg((s) => ({ ...s, [i]: d.message ?? "수정하지 못했어요." }));
      }
    } catch {
      setEditState((s) => ({ ...s, [i]: "err" }));
      setEditMsg((s) => ({ ...s, [i]: "수정 중 문제가 생겼어요." }));
    } finally {
      scrollDown();
    }
  }

  return (
    <div className="w-full">
      {messages.length > 0 && (
        <div ref={boxRef} className="mb-3 max-h-[52vh] overflow-y-auto rounded-2xl border border-[#E8EDE9] bg-white p-4">
          <div className="flex flex-col gap-3">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="self-end max-w-[85%]">
                  <div className="whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed" style={{ background: GREEN, color: "#fff", borderBottomRightRadius: 6 }}>
                    {m.content}
                  </div>
                </div>
              ) : m.reply ? (
                <ReplyCard key={i} i={i} reply={m.reply} copied={copied === i} onCopy={() => copyDraft(i, m.reply!.draft)} actState={actState[i] ?? "idle"} actMsg={actMsg[i]} onAct={() => runAction(i, m.reply!.action!)} alimState={alimState[i] ?? "idle"} alimMsg={alimMsg[i]} onAlim={() => runAlimtalk(i, m.reply!.action!)} />
              ) : (
                <div key={i} className="self-start flex max-w-[92%] flex-col gap-1.5">
                  <div className="whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed" style={{ background: "#F4F6F8", color: "#2a333d", borderBottomLeftRadius: 6 }}>
                    {m.content}
                  </div>
                  {m.edit && (
                    <div className="flex items-center gap-2">
                      {(editState[i] ?? "idle") === "done" ? (
                        <span className="text-[11px] font-extrabold" style={{ color: GREEN_INK }}>✅ 수정됨</span>
                      ) : (
                        <button
                          onClick={() => runEdit(i, m.edit!)}
                          disabled={(editState[i] ?? "idle") === "busy"}
                          className="whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50"
                          style={{ background: (editState[i] ?? "idle") === "err" ? "#B4541C" : "#9A6700" }}
                        >
                          {(editState[i] ?? "idle") === "busy" ? "수정 중…" : (editState[i] ?? "idle") === "err" ? "다시 수정" : "✏️ 수정하기"}
                        </button>
                      )}
                      {(editState[i] ?? "idle") === "err" && editMsg[i] && <span className="text-[11px] text-[#B4541C]">{editMsg[i]}</span>}
                    </div>
                  )}
                  {m.alimtalk && (
                    <div className="flex items-center gap-2">
                      {(alimState[i] ?? "idle") === "done" ? (
                        <span className="text-[11px] font-extrabold" style={{ color: GREEN_INK }}>📨 알림톡 발송됨</span>
                      ) : (
                        <button
                          onClick={() => runAlimtalk(i, m.alimtalk!)}
                          disabled={(alimState[i] ?? "idle") === "busy"}
                          className="whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50"
                          style={{ background: (alimState[i] ?? "idle") === "err" ? "#B4541C" : GREEN }}
                        >
                          {(alimState[i] ?? "idle") === "busy" ? "보내는 중…" : (alimState[i] ?? "idle") === "err" ? "다시 보내기" : "📨 학부모 알림톡 보내기"}
                        </button>
                      )}
                      {(alimState[i] ?? "idle") === "err" && alimMsg[i] && <span className="text-[11px] text-[#B4541C]">{alimMsg[i]}</span>}
                    </div>
                  )}
                </div>
              )
            )}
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
        style={{ borderColor: GREEN, boxShadow: "0 14px 34px -16px rgba(3,178,84,.4)" }}
      >
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="무엇이든 물어보세요 — 학부모 문자 붙여넣으면 답장까지 뽑아드려요"
          className="flex-1 bg-transparent text-[#161C24] outline-none placeholder:text-[#9AA3AC]"
          style={{ fontSize: 16 }}
          disabled={busy}
        />
        <button type="submit" aria-label="보내기" disabled={busy} className="grid h-10 w-10 flex-none place-items-center rounded-full text-lg text-white disabled:opacity-50" style={{ background: GREEN }}>↑</button>
      </form>
    </div>
  );
}

function ReplyCard({
  i, reply, copied, onCopy, actState, actMsg, onAct, alimState, alimMsg, onAlim,
}: {
  i: number;
  reply: Reply;
  copied: boolean;
  onCopy: () => void;
  actState: "idle" | "busy" | "done" | "err";
  actMsg?: string;
  onAct: () => void;
  alimState: "idle" | "busy" | "done" | "err";
  alimMsg?: string;
  onAlim: () => void;
}) {
  const a = reply.action;
  const executable = a && EXECUTABLE.has(a.kind);
  void i;
  return (
    <div className="self-start w-full max-w-[94%]">
      <div className="flex flex-col gap-3 rounded-2xl p-3.5" style={{ background: "#F4F6F8", borderBottomLeftRadius: 6 }}>
        {reply.summary && (
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-extrabold text-[#5B6670]">📝 요약</span>
            <div className="text-[13.5px] leading-relaxed text-[#2a333d]">{reply.summary}</div>
          </div>
        )}
        {reply.evidence && (
          <>
            <div className="h-px bg-[#E4E9EC]" />
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-extrabold text-[#5B6670]">📊 근거</span>
              <div className="text-[12.5px] leading-relaxed text-[#5B6670]">{reply.evidence}</div>
            </div>
          </>
        )}

        <div className="rounded-xl border border-[#E4E9EC] bg-white p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-extrabold" style={{ color: GREEN_INK }}>💬 답장 초안</span>
            <button
              onClick={onCopy}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold text-white"
              style={{ background: copied ? GREEN_INK : GREEN }}
            >
              <CopyIcon />
              {copied ? "복사됨" : "복사"}
            </button>
          </div>
          <div className="whitespace-pre-line text-[13.5px] leading-relaxed text-[#161C24]">{reply.draft}</div>
        </div>

        {a && (
          <div className="flex flex-col gap-2 rounded-xl border p-2.5" style={{ background: "#FEF6E0", borderColor: "#F3DFA6" }}>
            <div className="flex items-start gap-2">
              <div className="flex-1 text-[12px] leading-relaxed" style={{ color: "#9A6700" }}>
                <b>할 일</b> — {a.label ?? "기록 필요"}
                {actState === "err" && actMsg && <div className="mt-1 text-[#B4541C]">{actMsg}</div>}
                {alimState === "err" && alimMsg && <div className="mt-1 text-[#B4541C]">{alimMsg}</div>}
              </div>
              <div className="flex flex-none items-center gap-1.5">
                {executable && actState !== "done" && (
                  <button
                    onClick={onAct}
                    disabled={actState === "busy"}
                    className="whitespace-nowrap rounded-full border bg-white px-3 py-1.5 text-[11px] font-extrabold disabled:opacity-50"
                    style={{ color: "#9A6700", borderColor: "#F3DFA6" }}
                  >
                    {actState === "busy" ? "기록 중…" : actState === "err" ? "다시" : "기록하기"}
                  </button>
                )}
                {actState === "done" && <span className="whitespace-nowrap text-[11px] font-extrabold" style={{ color: GREEN_INK }}>✅ 기록됨</span>}
                {/* 결제는 기록 후 알림톡 보내기 2단계 */}
                {a.kind === "payment" && actState === "done" && alimState !== "done" && (
                  <button
                    onClick={onAlim}
                    disabled={alimState === "busy"}
                    className="whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50"
                    style={{ background: alimState === "err" ? "#B4541C" : GREEN }}
                  >
                    {alimState === "busy" ? "보내는 중…" : alimState === "err" ? "다시 보내기" : "📨 알림톡 보내기"}
                  </button>
                )}
                {a.kind === "payment" && alimState === "done" && <span className="whitespace-nowrap text-[11px] font-extrabold" style={{ color: GREEN_INK }}>📨 발송됨</span>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
