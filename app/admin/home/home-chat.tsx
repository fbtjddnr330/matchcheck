"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type WriteAction = {
  kind: "absence" | "status" | "class" | "note" | "payment" | "payment_edit" | "pending_add" | "pending_confirm";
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

const EXECUTABLE = new Set(["absence", "status", "class", "note", "payment", "payment_edit"]);

// 세이지 스튜디오 팔레트
const ACC = "#0D9488";
const ACC_DK = "#0A6F66";
const INK = "#1c2a23";
const SUB = "#8f8a79";
const LINE = "#E9E3D7";
const BUBBLE = "#F1ECE2";
const AM_WASH = "#F6EFDF";
const AM_LINE = "#E8D9B8";
const AM_INK = "#8A5A1E";

const SUGGESTIONS = ["27년1월 결제율", "오늘 몇 명 와?", "미납 누구", "미확인 입금"];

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
  const sp = useSearchParams();
  const router = useRouter();
  const lastAsk = useRef<string | null>(null);

  // 홈 신호 카드에서 넘어온 질문(?ask=...)을 자동으로 물어본다.
  useEffect(() => {
    const q = sp.get("ask");
    if (!q) { lastAsk.current = null; return; }
    if (q !== lastAsk.current) {
      lastAsk.current = q;
      void send(q);
      router.replace("/admin/home");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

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
      const r = await fetch("/api/admin/chat/act", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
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
      const r = await fetch("/api/admin/chat/alimtalk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ student: action.student, pay_date: action.pay_date, amount: action.amount }) });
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
      const r = await fetch("/api/admin/chat/act", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: { kind: "payment_edit", ...edit } }) });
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

  const st = (o: Record<number, "idle" | "busy" | "done" | "err">, i: number) => o[i] ?? "idle";

  return (
    <div className="w-full text-left">
      {/* 검색창(입력) 위로 */}
      <form
        onSubmit={(e) => { e.preventDefault(); void send(v); }}
        className="flex items-center gap-3 rounded-2xl bg-white p-4 pl-5"
        style={{ border: `1.5px solid ${ACC}`, boxShadow: "0 16px 36px -22px rgba(18,99,74,.45)" }}
      >
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="무엇이든 물어보세요 — 학부모 문자 붙여넣으면 답장까지"
          className="flex-1 bg-transparent outline-none"
          style={{ fontSize: 16, color: INK }}
          disabled={busy}
        />
        <button type="submit" aria-label="보내기" disabled={busy} className="grid h-10 w-10 flex-none place-items-center rounded-full text-lg text-white disabled:opacity-50" style={{ background: ACC }}>↑</button>
      </form>

      {messages.length === 0 && (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => void send(s)} className="rounded-full px-3.5 py-2 text-[12.5px] font-semibold" style={{ background: "#EDE8DD", color: "#5a6d62" }}>
              {s}
            </button>
          ))}
        </div>
      )}

      {messages.length > 0 && (
        <div ref={boxRef} className="mt-3 max-h-[54vh] overflow-y-auto rounded-2xl p-4" style={{ background: "#fff", border: `1px solid ${LINE}` }}>
          <div className="flex flex-col gap-3">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="self-end max-w-[85%]">
                  <div className="whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed text-white" style={{ background: ACC, borderBottomRightRadius: 6 }}>{m.content}</div>
                </div>
              ) : m.reply ? (
                <ReplyCard key={i} reply={m.reply} copied={copied === i} onCopy={() => copyDraft(i, m.reply!.draft)} actState={st(actState, i)} actMsg={actMsg[i]} onAct={() => runAction(i, m.reply!.action!)} alimState={st(alimState, i)} alimMsg={alimMsg[i]} onAlim={() => runAlimtalk(i, m.reply!.action!)} />
              ) : (
                <div key={i} className="self-start flex max-w-[92%] flex-col gap-1.5">
                  <div className="whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed" style={{ background: BUBBLE, color: "#2a332c", borderBottomLeftRadius: 6 }}>{m.content}</div>
                  {m.edit && (
                    <div className="flex items-center gap-2">
                      {st(editState, i) === "done" ? (
                        <span className="text-[11px] font-extrabold" style={{ color: ACC }}>✅ 수정됨</span>
                      ) : (
                        <button onClick={() => runEdit(i, m.edit!)} disabled={st(editState, i) === "busy"} className="whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50" style={{ background: st(editState, i) === "err" ? "#A8443C" : AM_INK }}>
                          {st(editState, i) === "busy" ? "수정 중…" : st(editState, i) === "err" ? "다시 수정" : "✏️ 수정하기"}
                        </button>
                      )}
                      {st(editState, i) === "err" && editMsg[i] && <span className="text-[11px]" style={{ color: "#A8443C" }}>{editMsg[i]}</span>}
                    </div>
                  )}
                  {m.alimtalk && (
                    <div className="flex items-center gap-2">
                      {st(alimState, i) === "done" ? (
                        <span className="text-[11px] font-extrabold" style={{ color: ACC }}>📨 알림톡 발송됨</span>
                      ) : (
                        <button onClick={() => runAlimtalk(i, m.alimtalk!)} disabled={st(alimState, i) === "busy"} className="whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50" style={{ background: st(alimState, i) === "err" ? "#A8443C" : ACC }}>
                          {st(alimState, i) === "busy" ? "보내는 중…" : st(alimState, i) === "err" ? "다시 보내기" : "📨 학부모 알림톡 보내기"}
                        </button>
                      )}
                      {st(alimState, i) === "err" && alimMsg[i] && <span className="text-[11px]" style={{ color: "#A8443C" }}>{alimMsg[i]}</span>}
                    </div>
                  )}
                </div>
              )
            )}
            {busy && (
              <div className="self-start rounded-2xl px-3.5 py-2.5 text-[14px]" style={{ background: BUBBLE, color: SUB, borderBottomLeftRadius: 6 }}>생각 중…</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ReplyCard({
  reply, copied, onCopy, actState, actMsg, onAct, alimState, alimMsg, onAlim,
}: {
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
  return (
    <div className="self-start w-full max-w-[94%]">
      <div className="flex flex-col gap-3 rounded-2xl p-3.5" style={{ background: BUBBLE, borderBottomLeftRadius: 6 }}>
        {reply.summary && (
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-extrabold" style={{ color: SUB }}>📝 요약</span>
            <div className="text-[13.5px] leading-relaxed" style={{ color: "#2a332c" }}>{reply.summary}</div>
          </div>
        )}
        {reply.evidence && (
          <>
            <div className="h-px" style={{ background: LINE }} />
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-extrabold" style={{ color: SUB }}>📊 근거</span>
              <div className="text-[12.5px] leading-relaxed" style={{ color: SUB }}>{reply.evidence}</div>
            </div>
          </>
        )}

        <div className="rounded-xl bg-white p-3" style={{ border: `1px solid ${LINE}` }}>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-extrabold" style={{ color: ACC }}>💬 답장 초안</span>
            <button onClick={onCopy} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold text-white" style={{ background: copied ? ACC_DK : ACC }}>
              <CopyIcon />{copied ? "복사됨" : "복사"}
            </button>
          </div>
          <div className="whitespace-pre-line text-[13.5px] leading-relaxed" style={{ color: INK }}>{reply.draft}</div>
        </div>

        {a && (
          <div className="flex flex-col gap-2 rounded-xl p-2.5" style={{ background: AM_WASH, border: `1px solid ${AM_LINE}` }}>
            <div className="flex items-start gap-2">
              <div className="flex-1 text-[12px] leading-relaxed" style={{ color: AM_INK }}>
                <b>할 일</b> — {a.label ?? "기록 필요"}
                {actState === "err" && actMsg && <div className="mt-1" style={{ color: "#A8443C" }}>{actMsg}</div>}
              </div>
              <div className="flex flex-none items-center gap-1.5">
                {executable && actState !== "done" && (
                  <button onClick={onAct} disabled={actState === "busy"} className="whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-[11px] font-extrabold disabled:opacity-50" style={{ color: AM_INK, border: `1px solid ${AM_LINE}` }}>
                    {actState === "busy" ? "기록 중…" : actState === "err" ? "다시" : "기록하기"}
                  </button>
                )}
                {actState === "done" && <span className="whitespace-nowrap text-[11px] font-extrabold" style={{ color: ACC }}>✅ 기록됨</span>}
                {a.kind === "payment" && actState === "done" && alimState !== "done" && (
                  <button onClick={onAlim} disabled={alimState === "busy"} className="whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-50" style={{ background: alimState === "err" ? "#A8443C" : ACC }}>
                    {alimState === "busy" ? "보내는 중…" : alimState === "err" ? "다시 보내기" : "📨 알림톡 보내기"}
                  </button>
                )}
                {a.kind === "payment" && alimState === "done" && <span className="whitespace-nowrap text-[11px] font-extrabold" style={{ color: ACC }}>📨 발송됨</span>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
