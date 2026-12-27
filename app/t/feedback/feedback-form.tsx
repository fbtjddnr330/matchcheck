"use client";

import { useEffect, useRef, useState } from "react";
import type { TaskStudent } from "@/lib/feedback-data";

/* 네이버 초록 · 흰 바탕 팔레트 */
const C = {
  bg: "#FFFFFF",
  surface2: "#F5F6F8",
  ink: "#14181F",
  muted: "#59616E", // 대비 강화(기존 #8B91A1 너무 연함)
  line: "#E3E6EC",
  accent: "#03B254", // 흰 글씨 대비 위해 브랜드 초록을 살짝 진하게
  accentText: "#06924A",
  accentWeak: "#E4F8EC",
  halo: "rgba(3,178,84,.16)",
  warn: "#D9680B",
};

export default function FeedbackForm({
  tasks,
  token,
}: {
  tasks: TaskStudent[];
  token: string;
}) {
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState(0);
  const [mode, setMode] = useState<"monthly" | "grading">("monthly");

  if (tasks.length === 0) return <Centered emoji="🎉" title="오늘 입력할 학생이 없어요" sub="원장님이 학생을 지정하면 알림이 와요." />;
  if (idx >= tasks.length)
    return (
      <Centered
        emoji="💛"
        title="채영 선생님 덕분이에요"
        sub={`선생님이 남겨주신 이야기로 오늘 ${tasks[0].name} 같은 아이들이 집에 가서 엄마랑 하하호호 이야기꽃을 피워요 🌸 학부모님들이 정말 기뻐하신답니다.`}
        strong="오늘도 고맙습니다!"
      />
    );

  const task = tasks[idx];
  return (
    <StudentFlow
      key={task.studentId}
      task={task}
      token={token}
      mode={mode}
      setMode={setMode}
      index={idx}
      total={tasks.length}
      onComplete={() => {
        setDone((d) => d + 1);
        setIdx((i) => i + 1);
        setMode("monthly");
      }}
      onSkip={() => setIdx((i) => i + 1)}
    />
  );
}

function StudentFlow({
  task,
  token,
  mode,
  setMode,
  index,
  total,
  onComplete,
  onSkip,
}: {
  task: TaskStudent;
  token: string;
  mode: "monthly" | "grading";
  setMode: (m: "monthly" | "grading") => void;
  index: number;
  total: number;
  onComplete: () => void;
  onSkip: () => void;
}) {
  const [step, setStep] = useState(0); // monthly: 0=아이이야기, 1=수업
  const [child, setChild] = useState(task.childNote ?? "");
  const [lesson, setLesson] = useState(task.lessonNote ?? "");
  const [miss, setMiss] = useState<Record<string, number>>(() =>
    Object.fromEntries(task.skills.map((s) => [s.id, s.latestMiss ?? 0]))
  );
  const [conn, setConn] = useState<boolean | null>(task.connectionOk);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function post(payload: object) {
    setSaving(true);
    setErr(null);
    try {
      const r = await fetch("/api/teacher/feedback/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, studentId: task.studentId, ...payload }),
      });
      const d = await r.json();
      if (d.status !== "ok") throw new Error(d.status);
      onComplete();
    } catch {
      setErr("저장에 실패했어요. 잠시 후 다시 시도해 주세요.");
      setSaving(false);
    }
  }

  const header = (
    <Header
      name={task.name}
      index={index}
      total={total}
      track={task.track}
      level={task.level}
      mode={mode}
      setMode={setMode}
      progress={mode === "grading" ? 1 : (step + 1) / 2}
      stepLabel={mode === "grading" ? null : step}
    />
  );

  /* ── 급수 평가 ── */
  if (mode === "grading") {
    const passed = task.skills.filter((s) => (miss[s.id] ?? 0) <= s.pass_threshold).length;
    const promotable = task.skills.length > 0 && passed === task.skills.length && conn === true;
    return (
      <Screen
        header={header}
        nav={
          <Nav>
            <Primary disabled={saving} onClick={() => post({ mode: "grading", miss, connectionOk: conn })}>
              {saving ? "저장 중…" : "저장 →"}
            </Primary>
          </Nav>
        }
      >
        <div style={{ padding: "10px 22px 4px" }}>
          <p style={{ fontSize: 12.5, color: C.muted, margin: "0 0 10px" }}>
            노래 32박자씩 연결 · 기술당 통과 기준은 아래 표시
          </p>
          {task.skills.length === 0 ? (
            <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.6 }}>
              이 학생의 트랙/급수가 아직 설정 안 됐어요. 원장님께 알려 주세요.
            </p>
          ) : (
            <>
              {task.skills.map((s) => {
                const n = miss[s.id] ?? 0;
                const ok = n <= s.pass_threshold;
                return (
                  <div key={s.id} style={styles.skillRow}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 700 }}>{s.skill_name}</div>
                      <div style={{ fontSize: 11, color: C.muted }}>기준 ≤ {s.pass_threshold}</div>
                    </div>
                    <span style={{ fontSize: 16, color: ok ? C.accent : C.warn, marginRight: 2 }}>
                      {ok ? "✅" : "⚠️"}
                    </span>
                    <Stepper value={n} onChange={(v) => setMiss((m) => ({ ...m, [s.id]: v }))} />
                  </div>
                );
              })}
              <div style={styles.connRow}>
                <span style={{ fontSize: 13.5, fontWeight: 700 }}>기술 연결</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <Toggle on={conn === true} onClick={() => setConn(true)}>됨</Toggle>
                  <Toggle on={conn === false} onClick={() => setConn(false)}>아직</Toggle>
                </div>
              </div>
              <div style={{ fontSize: 13, fontWeight: promotable ? 800 : 500, color: promotable ? C.accentText : C.muted, marginTop: 10 }}>
                {passed}/{task.skills.length} 통과{promotable ? " · 승급 가능 ⭐" : ""}
              </div>
            </>
          )}
        </div>
        {err && <Err>{err}</Err>}
        <Nav>
          <Primary disabled={saving} onClick={() => post({ mode: "grading", miss, connectionOk: conn })}>
            {saving ? "저장 중…" : "저장 →"}
          </Primary>
        </Nav>
      </Screen>
    );
  }

  /* ── 월별: step 0 아이 이야기 ── */
  if (step === 0) {
    return (
      <Screen
        header={header}
        nav={
          <Nav>
            <Primary onClick={() => setStep(1)}>다음 →</Primary>
            <Skip onClick={() => setStep(1)}>건너뛰기</Skip>
          </Nav>
        }
      >
        <VoiceStep
          q="오늘 아이 어땠나요?"
          sub="컨디션 · 기분 · 한 말 · 일화 (선택)"
          value={child}
          onChange={setChild}
          examples={[
            "학교에서 친구랑 피구했다며 기분 좋아했어요",
            "첫눈 온다며 설레하며 등원했어요",
          ]}
        />
      </Screen>
    );
  }

  /* ── 월별: step 1 수업 ── */
  return (
    <Screen
      header={header}
      nav={
        <Nav>
          <Primary disabled={saving} onClick={() => post({ mode: "monthly", childNote: child, lessonNote: lesson })}>
            {saving ? "저장 중…" : index + 1 < total ? "저장하고 다음 →" : "저장하고 끝내기"}
          </Primary>
          <Skip onClick={() => setStep(0)}>← 이전</Skip>
        </Nav>
      }
    >
      <VoiceStep
        q="수업 어땠나요?"
        sub="뭘 했고 · 좋았던 점 · 더 볼 점"
        value={lesson}
        onChange={setLesson}
        examples={[
          "2단뛰기 10개 처음 성공, 엇걸어는 더 연습",
          "엑스자 12개 성공했어요",
        ]}
      />
      {err && <Err>{err}</Err>}
    </Screen>
  );
}

/* ───── 음성 입력 스텝 ───── */
function VoiceStep({
  q,
  sub,
  value,
  onChange,
  examples,
}: {
  q: string;
  sub: string;
  value: string;
  onChange: (v: string) => void;
  examples: string[];
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recRef = useRef<any>(null);
  const [rec, setRec] = useState(false);
  const [canWebMic, setCanWebMic] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    setCanWebMic(!!window.isSecureContext && !!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      try { recRef.current?.stop(); } catch { /* noop */ }
    };
  }, []);

  function toggleMic() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!window.isSecureContext || !SR) {
      ref.current?.focus(); // http/LAN·미지원 → 키보드 마이크 사용
      return;
    }
    if (rec) { try { recRef.current?.stop(); } catch { /* noop */ } return; }
    const r = new SR();
    r.lang = "ko-KR";
    r.interimResults = true;
    r.continuous = true;
    let base = value ? value + " " : "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onresult = (e: any) => {
      let finalT = "", interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalT += t; else interim += t;
      }
      if (finalT) { base += finalT; onChange(base); }
      else onChange(base + interim);
    };
    r.onend = () => setRec(false);
    r.onerror = () => setRec(false);
    recRef.current = r;
    try { r.start(); setRec(true); } catch { /* noop */ }
  }

  return (
    <div style={{ padding: "14px 20px 6px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <h2 style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-0.02em", margin: 0 }}>{q}</h2>
      <p style={{ fontSize: 12.5, color: C.muted, margin: "5px 0 0" }}>{sub}</p>

      <button type="button" onClick={toggleMic} style={styles.halo} aria-label="말하기">
        <span style={{ ...styles.mic, ...(rec ? { background: "#E5484D", boxShadow: "0 16px 30px -12px #E5484D" } : {}) }}>🎙️</span>
      </button>
      <div style={styles.talk}>
        {rec ? "듣는 중… (다시 눌러 멈춤)" : canWebMic ? "눌러서 바로 말하기" : "눌러서 키보드 마이크로 말하기"}
      </div>

      <textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="여기에 말하거나 입력… (키보드 🎤 로 말해도 돼요)"
        style={styles.textarea}
      />

      {!value && (
        <>
          <div style={{ fontSize: 11.5, color: C.muted, fontWeight: 600, margin: "11px 0 6px" }}>이렇게 말해보세요</div>
          {examples.map((e, i) => (
            <div key={i} style={styles.ex}>&ldquo;{e}&rdquo;</div>
          ))}
        </>
      )}
    </div>
  );
}

/* ───── 공통 조각 ───── */
function Screen({ header, children, nav }: { header: React.ReactNode; children: React.ReactNode; nav?: React.ReactNode }) {
  return (
    <div style={styles.phone}>
      {header}
      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>{children}</div>
      {nav}
    </div>
  );
}

function Header({
  name, index, total, track, level, mode, setMode, progress, stepLabel,
}: {
  name: string; index: number; total: number;
  track: "junior" | "demo" | null; level: number | null;
  mode: "monthly" | "grading"; setMode: (m: "monthly" | "grading") => void;
  progress: number; stepLabel: number | null;
}) {
  return (
    <div style={{ padding: "12px 18px 0" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontWeight: 800, fontSize: 16, flex: 1 }}>
          {name}
          <span style={{ fontSize: 12, color: C.muted, fontWeight: 600, marginLeft: 8 }}>
            {mode === "grading"
              ? `${track === "junior" ? "주니어" : track === "demo" ? "시범단" : "트랙?"} ${level ? `${level}급` : ""}`
              : stepLabel === 0 ? "아이 이야기" : "수업"}
          </span>
        </div>
        <div style={styles.pill}>{index + 1}/{total}</div>
      </div>
      <div style={{ ...styles.prog, marginTop: 8 }}><i style={{ display: "block", height: "100%", width: `${progress * 100}%`, background: C.accent, borderRadius: 99 }} /></div>
      <div style={{ ...styles.modes, marginTop: 8 }}>
        <button type="button" onClick={() => setMode("monthly")} style={modeBtn(mode === "monthly")}>월별 피드백</button>
        <button type="button" onClick={() => setMode("grading")} style={modeBtn(mode === "grading")}>급수 평가</button>
      </div>
    </div>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div style={styles.stepper}>
      <button type="button" style={styles.stepBtn} onClick={() => onChange(Math.max(0, value - 1))} aria-label="줄이기">−</button>
      <span style={styles.stepVal}>{value}</span>
      <button type="button" style={styles.stepBtn} onClick={() => onChange(Math.min(99, value + 1))} aria-label="늘리기">＋</button>
    </div>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} style={{
      border: `1px solid ${on ? C.accent : C.line}`, background: on ? C.accent : "#fff",
      color: on ? "#fff" : C.muted, borderRadius: 10, padding: "7px 14px", fontSize: 13.5, fontWeight: 700,
    }}>{children}</button>
  );
}

function Nav({ children }: { children: React.ReactNode }) {
  return <div style={styles.nav}>{children}</div>;
}
function Primary({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button type="button" onClick={onClick} disabled={disabled} style={{ ...styles.primary, opacity: disabled ? 0.6 : 1 }}>{children}</button>;
}
function Skip({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} style={styles.skip}>{children}</button>;
}
function Err({ children }: { children: React.ReactNode }) {
  return <p style={{ color: "#d33", fontSize: 13, textAlign: "center", margin: "6px 16px 0" }}>{children}</p>;
}
function Centered({ emoji, title, sub, strong }: { emoji: string; title: string; sub: string; strong?: string }) {
  return (
    <div style={{ ...styles.phone, justifyContent: "center", alignItems: "center", textAlign: "center", padding: "40px 28px" }}>
      <div style={{ fontSize: 50 }}>{emoji}</div>
      <h1 style={{ fontSize: 21, fontWeight: 800, margin: "14px 0 10px" }}>{title}</h1>
      <p style={{ color: C.muted, fontSize: 13.5, lineHeight: 1.7, margin: 0 }}>
        {sub}{strong && <><br /><b style={{ color: C.ink }}>{strong}</b></>}
      </p>
    </div>
  );
}

const modeBtn = (on: boolean): React.CSSProperties => ({
  flex: 1,
  border: `1px solid ${on ? C.accent : C.line}`,
  background: on ? C.accent : "#fff",
  color: on ? "#fff" : C.muted,
  borderRadius: 11,
  padding: "9px 0",
  font: "inherit",
  fontSize: 13,
  fontWeight: 700,
  cursor: "pointer",
});

const styles: Record<string, React.CSSProperties> = {
  phone: { background: C.bg, height: "100dvh", display: "flex", flexDirection: "column", color: C.ink },
  av: { width: 34, height: 34, borderRadius: 11, background: C.accentWeak, color: C.accentText, display: "grid", placeItems: "center", fontWeight: 800, fontSize: 12.5 },
  pill: { fontSize: 12, fontWeight: 700, color: C.muted, background: "#fff", border: `1px solid ${C.line}`, padding: "4px 11px", borderRadius: 99 },
  prog: { height: 7, background: "#EEF0F4", borderRadius: 99, marginTop: 14, overflow: "hidden" },
  modes: { display: "flex", gap: 6, marginTop: 14 },
  av2: {},
  bd: {},
  halo: { margin: "14px 0 0", width: 86, height: 86, borderRadius: "50%", background: C.halo, display: "grid", placeItems: "center", border: "none", cursor: "pointer" },
  mic: { width: 56, height: 56, borderRadius: "50%", background: C.accent, color: "#fff", display: "grid", placeItems: "center", fontSize: 22, boxShadow: `0 12px 24px -12px ${C.accent}` },
  talk: { marginTop: 10, display: "inline-flex", alignItems: "center", gap: 7, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 99, padding: "7px 14px", fontSize: 12.5, fontWeight: 700, boxShadow: "0 2px 10px -5px rgba(30,34,70,.1)" },
  textarea: { width: "100%", marginTop: 10, border: `1.5px solid ${C.accent}`, background: "#fff", borderRadius: 14, padding: "11px 13px", font: "inherit", fontSize: 14, lineHeight: 1.55, resize: "none", minHeight: 54, boxSizing: "border-box", color: C.ink, textAlign: "left" },
  ex: { width: "100%", background: C.surface2, border: `1px solid ${C.line}`, borderRadius: 12, padding: "8px 12px", fontSize: 12, color: C.muted, marginBottom: 5, lineHeight: 1.45, textAlign: "left" },
  skillRow: { display: "flex", alignItems: "center", gap: 8, padding: "10px 0", borderTop: `1px solid ${C.surface2}` },
  stepper: { display: "flex", alignItems: "center", gap: 3, background: C.surface2, borderRadius: 12, padding: 4 },
  stepBtn: { width: 38, height: 38, border: "none", borderRadius: 9, background: "#fff", fontSize: 20, fontWeight: 600, cursor: "pointer", boxShadow: "0 1px 2px rgba(0,0,0,.06)" },
  stepVal: { minWidth: 30, textAlign: "center", fontSize: 18, fontWeight: 800, fontVariantNumeric: "tabular-nums" },
  connRow: { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, paddingTop: 12, borderTop: `1px solid ${C.surface2}` },
  nav: { margin: "12px 12px 14px", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 22, boxShadow: "0 10px 26px -16px rgba(30,34,70,.22)", padding: 14 },
  primary: { width: "100%", border: "none", background: C.accent, color: "#fff", fontSize: 15.5, fontWeight: 800, padding: 15, borderRadius: 15, cursor: "pointer", letterSpacing: "-0.01em" },
  skip: { width: "100%", border: "none", background: "transparent", color: C.muted, fontSize: 13.5, fontWeight: 600, padding: "12px 0 0", cursor: "pointer" },
};
