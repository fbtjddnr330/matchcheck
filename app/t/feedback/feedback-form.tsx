"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { TaskStudent } from "@/lib/feedback-data";

/* 네이버 초록 · 흰 바탕 */
const C = {
  bg: "#FFFFFF",
  surface2: "#F5F6F8",
  ink: "#14181F",
  muted: "#59616E",
  line: "#E3E6EC",
  accent: "#03B254",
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
  const [rows, setRows] = useState<TaskStudent[]>(tasks);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((r) => r.studentId === selectedId) ?? null;

  // 폰 뒤로가기(스와이프): 상세가 열려있으면 앱 밖으로 나가지 말고 명단으로 돌아가게.
  useEffect(() => {
    const onPop = () => setSelectedId(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  function openStudent(id: string) {
    window.history.pushState({ d: 1 }, "");
    setSelectedId(id);
  }

  if (rows.length === 0)
    return <Centered emoji="🙂" title="학생 명단이 없어요" sub="원장님이 명단을 등록하면 여기 떠요." />;

  if (selected) {
    return (
      <StudentDetail
        key={selected.studentId}
        task={selected}
        token={token}
        onBack={() => window.history.back()}
        onSaved={(patch) => {
          setRows((rs) => rs.map((r) => (r.studentId === selected.studentId ? { ...r, ...patch } : r)));
          window.history.back();
        }}
        onPatch={(patch) =>
          setRows((rs) => rs.map((r) => (r.studentId === selected.studentId ? { ...r, ...patch } : r)))
        }
      />
    );
  }
  return <RosterList rows={rows} onPick={openStudent} />;
}

/* ───── 명단 리스트 ───── */
function RosterList({ rows, onPick }: { rows: TaskStudent[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const filtered = useMemo(
    () => (q.trim() ? rows.filter((r) => r.name.includes(q.trim())) : rows),
    [q, rows]
  );
  const attendees = filtered.filter((r) => r.checkedToday);
  const others = filtered.filter((r) => !r.checkedToday);

  return (
    <div style={{ ...styles.phone, background: C.surface2 }}>
      <div style={{ padding: "18px 18px 12px", background: C.bg, borderBottom: `1px solid ${C.line}` }}>
        <div style={{ fontWeight: 800, fontSize: 18 }}>피드백 입력</div>
        <div style={{ fontSize: 12.5, color: C.muted, margin: "3px 0 12px" }}>
          전달받은 학생을 찾아 탭하세요
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="🔍 이름 검색"
          style={styles.search}
        />
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "4px 14px 24px" }}>
        {attendees.length > 0 && (
          <Group label={`오늘 출석 · ${attendees.length}명`}>
            {attendees.map((r) => <RosterRow key={r.studentId} r={r} onPick={onPick} />)}
          </Group>
        )}
        {others.length > 0 && (
          <Group label="그 외 전체 명단">
            {others.map((r) => <RosterRow key={r.studentId} r={r} onPick={onPick} />)}
          </Group>
        )}
        {filtered.length === 0 && (
          <p style={{ color: C.muted, fontSize: 14, textAlign: "center", padding: "30px 0" }}>검색 결과가 없어요</p>
        )}
      </div>
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ fontSize: 11.5, fontWeight: 700, color: C.muted, letterSpacing: ".03em", margin: "0 4px 7px" }}>{label}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>{children}</div>
    </div>
  );
}

function RosterRow({ r, onPick }: { r: TaskStudent; onPick: (id: string) => void }) {
  const done = r.state === "drafted" || r.state === "sent";
  return (
    <button type="button" onClick={() => onPick(r.studentId)} style={styles.rosterRow}>
      <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
        <div style={{ fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
          {r.name}
          {r.checkedToday && <span style={styles.dot} />}
        </div>
        <div style={{ fontSize: 12, color: C.muted, marginTop: 1 }}>
          {trackLabel(r.track)} {r.level ? `${r.level}급` : "급수 미설정"}
        </div>
      </div>
      {r.reviewNote ? (
        <span style={{ fontSize: 11.5, fontWeight: 700, color: "#B0770C", background: "#FBEEDC", borderRadius: 8, padding: "5px 9px", whiteSpace: "nowrap" }}>다시 써주세요</span>
      ) : done ? (
        <span style={{ fontSize: 12.5, fontWeight: 700, color: C.accentText }}>
          {r.state === "sent" ? "완료" : "입력됨"}
        </span>
      ) : (
        <span style={styles.inputChip}>입력 ›</span>
      )}
    </button>
  );
}

/* ───── 학생 상세 입력 ───── */
function StudentDetail({
  task,
  token,
  onBack,
  onSaved,
  onPatch,
}: {
  task: TaskStudent;
  token: string;
  onBack: () => void;
  onSaved: (patch: Partial<TaskStudent>) => void;
  onPatch: (patch: Partial<TaskStudent>) => void;
}) {
  const [gtrack, setGtrack] = useState(task.track);
  const [glevel, setGlevel] = useState(task.level);
  const [mode, setMode] = useState<"monthly" | "grading">("monthly");
  const [step, setStep] = useState(0);
  const [child, setChild] = useState(task.childNote ?? "");
  const [lesson, setLesson] = useState(task.lessonNote ?? "");
  const [miss, setMiss] = useState<Record<string, number>>(() =>
    Object.fromEntries(task.skills.map((s) => [s.id, s.latestMiss ?? 0]))
  );
  const [conn, setConn] = useState<boolean | null>(task.connectionOk);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const canReset = task.state === "drafted";

  async function resetFeedback() {
    setResetting(true);
    setErr(null);
    try {
      const r = await fetch("/api/teacher/feedback/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, studentId: task.studentId }),
      });
      const d = await r.json();
      if (d.status === "ok") onSaved({ state: "none", childNote: null, lessonNote: null });
      else { setErr(d.status === "already_sent" ? "이미 발송돼 초기화할 수 없어요." : "초기화 실패"); setResetting(false); }
    } catch {
      setErr("초기화 실패. 잠시 후 다시.");
      setResetting(false);
    }
  }

  async function post(payload: object, patch: Partial<TaskStudent>) {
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
      onSaved({ state: "drafted", ...patch });
    } catch {
      setErr("저장에 실패했어요. 잠시 후 다시.");
      setSaving(false);
    }
  }

  const header = <Header mode={mode} setMode={setMode} onBack={onBack} />;
  const nameChip = (
    <NameChip
      name={task.name}
      track={gtrack}
      level={glevel}
      studentId={task.studentId}
      token={token}
      onGraded={(t, l) => { setGtrack(t); setGlevel(l); onPatch({ track: t, level: l }); }}
    />
  );
  const detailTop = task.reviewNote ? (
    <div style={{ width: "100%" }}>
      <div style={{ background: "#FBEEDC", border: "1px solid #F0D9B0", borderRadius: 12, padding: "9px 12px", fontSize: 12, color: "#8A5A00", lineHeight: 1.5, marginBottom: 10, textAlign: "left" }}>
        <b style={{ fontWeight: 800 }}>원장 코멘트</b> · {task.reviewNote}
      </div>
      {nameChip}
    </div>
  ) : nameChip;
  const resetBtn = !canReset ? null : confirmReset ? (
    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
      <button type="button" onClick={() => setConfirmReset(false)} style={styles.gradeCancel}>취소</button>
      <button type="button" onClick={resetFeedback} disabled={resetting} style={{ ...styles.gradeCancel, color: "#d33", borderColor: "#f0c9c9" }}>
        {resetting ? "초기화 중…" : "네, 초기화"}
      </button>
    </div>
  ) : (
    <button type="button" onClick={() => setConfirmReset(true)} style={{ ...styles.skip, color: "#b9929a" }}>이 아이 피드백 초기화</button>
  );

  if (mode === "grading") {
    const passed = task.skills.filter((s) => (miss[s.id] ?? 0) <= s.pass_threshold).length;
    const promotable = task.skills.length > 0 && passed === task.skills.length && conn === true;
    return (
      <Screen header={header} nav={<Nav><Primary disabled={saving} onClick={() => post({ mode: "grading", miss, connectionOk: conn }, {})}>{saving ? "저장 중…" : "저장"}</Primary>{resetBtn}</Nav>}>
        <div style={{ padding: "16px 20px 4px" }}>
          <div style={{ marginBottom: 12 }}>{detailTop}</div>
          <p style={{ fontSize: 12.5, color: C.muted, margin: "0 0 8px" }}>노래 32박자씩 연결 · 기술당 통과 기준 표시</p>
          {task.skills.length === 0 ? (
            <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.6 }}>클럽/급수가 아직 설정 안 됐어요. 원장님께 알려 주세요.</p>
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
                    <span style={{ fontSize: 16, color: ok ? C.accent : C.warn, marginRight: 2 }}>{ok ? "✅" : "⚠️"}</span>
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
      </Screen>
    );
  }

  if (step === 0) {
    return (
      <Screen header={header} nav={<Nav><Primary onClick={() => setStep(1)}>다음 →</Primary><Skip onClick={() => setStep(1)}>건너뛰기</Skip>{resetBtn}</Nav>}>
        <VoiceStep q="오늘 아이 어땠나요?" below={detailTop} value={child} onChange={setChild}
          examples={[
            "\"집에서 연습했어요\" 하며 선생님한테 제일 먼저 자랑했어요",
            "급수 테스트를 기대하며 설레는 얼굴로 등원했어요",
            "친구가 성공하니까 같이 손뼉 치며 축하해줬어요",
            "줄에 자꾸 걸려도 \"한 번만 더요!\" 하며 포기 안 했어요",
          ]} />
      </Screen>
    );
  }
  return (
    <Screen header={header} nav={
      <Nav>
        <Primary disabled={saving} onClick={() => post({ mode: "monthly", childNote: child, lessonNote: lesson }, { childNote: child, lessonNote: lesson })}>{saving ? "저장 중…" : "저장"}</Primary>
        <Skip onClick={() => setStep(0)}>← 이전</Skip>
        {resetBtn}
      </Nav>
    }>
      <VoiceStep q="수업 어땠나요?" below={detailTop} value={lesson} onChange={setLesson}
        examples={[
          "2단뛰기 어제보다 세 개 더! 될 때까지 혼자 연습했어요",
          "쌩쌩이 처음 성공한 순간 \"선생님 저 됐어요!\" 하며 뿌듯해했어요",
          "엇걸어뛰기는 아직 어려워하지만 자세가 눈에 띄게 안정됐어요",
          "친구들 앞에서 시범 보이며 자신감이 부쩍 늘었어요",
        ]} />
      {err && <Err>{err}</Err>}
    </Screen>
  );
}

/* ───── 음성 입력 스텝 (웹 음성인식 + 키보드 폴백) ───── */
function VoiceStep({ q, below, value, onChange, examples }: { q: string; below?: React.ReactNode; value: string; onChange: (v: string) => void; examples: string[] }) {
  const [ex] = useState(() => examples[Math.floor(Math.random() * examples.length)] ?? examples[0] ?? "");
  const ref = useRef<HTMLTextAreaElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recRef = useRef<any>(null);
  const [rec, setRec] = useState(false);
  const [canWebMic, setCanWebMic] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    setCanWebMic(!!window.isSecureContext && !!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => { try { recRef.current?.stop(); } catch { /* noop */ } };
  }, []);

  function toggleMic() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!window.isSecureContext || !SR) { ref.current?.focus(); return; }
    if (rec) { try { recRef.current?.stop(); } catch { /* noop */ } return; }
    const r = new SR();
    r.lang = "ko-KR"; r.interimResults = true; r.continuous = true;
    let base = value ? value + " " : "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onresult = (e: any) => {
      let finalT = "", interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalT += t; else interim += t;
      }
      if (finalT) { base += finalT; onChange(base); } else onChange(base + interim);
    };
    r.onend = () => setRec(false);
    r.onerror = () => setRec(false);
    recRef.current = r;
    try { r.start(); setRec(true); } catch { /* noop */ }
  }

  return (
    <div style={{ padding: "16px 16px 6px", display: "flex", flexDirection: "column", height: "100%" }}>
      {below}
      <div style={{ position: "relative", flex: 1, marginTop: 14, display: "flex", minHeight: 160 }}>
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={q}
          style={styles.letter}
        />
        {rec && (
          <div style={styles.recBadge}><span style={styles.recDot} />듣는 중</div>
        )}
        <button type="button" onClick={toggleMic} style={styles.letterMic} aria-label="말하기">🎙️</button>
      </div>
      {!value && <p style={styles.exHint}>예) {ex}</p>}
    </div>
  );
}

/* ───── 공통 ───── */
function Screen({ header, children, nav }: { header: React.ReactNode; children: React.ReactNode; nav?: React.ReactNode }) {
  return (
    <div style={styles.phone}>
      {header}
      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>{children}</div>
      {nav}
    </div>
  );
}

function Header({ mode, setMode, onBack }: {
  mode: "monthly" | "grading"; setMode: (m: "monthly" | "grading") => void; onBack: () => void;
}) {
  return (
    <div style={{ padding: "12px 16px 0" }}>
      <button type="button" onClick={onBack} style={styles.back}>← 목록</button>
      <div style={{ ...styles.modes, marginTop: 10 }}>
        <button type="button" onClick={() => setMode("monthly")} style={modeBtn(mode === "monthly")}>월별 피드백</button>
        <button type="button" onClick={() => setMode("grading")} style={modeBtn(mode === "grading")}>급수 평가</button>
      </div>
    </div>
  );
}

/* 이름 + 급수 클럽칩(탭하면 수정) — 본문 상단에 표시 */
function NameChip({ name, track, level, studentId, token, onGraded }: {
  name: string; track: "junior" | "demo" | "athlete" | null; level: number | null;
  studentId: string; token: string; onGraded: (t: "junior" | "demo" | "athlete", l: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontWeight: 800, fontSize: 19, letterSpacing: "-0.02em" }}>{name}</span>
        <button type="button" onClick={() => setEditing((v) => !v)} style={styles.gradeChip}>
          {track === "junior" ? "주니어 클럽" : track === "demo" ? "시범단 클럽" : track === "athlete" ? "선수단 클럽" : "클럽?"} {level ? `${level}급` : "급수?"} ✎
        </button>
      </div>
      {editing && (
        <GradeEdit
          studentId={studentId}
          token={token}
          track={track}
          level={level}
          onClose={() => setEditing(false)}
          onSaved={(t, l) => { onGraded(t, l); setEditing(false); }}
        />
      )}
    </div>
  );
}

function GradeEdit({ studentId, token, track, level, onClose, onSaved }: {
  studentId: string; token: string; track: "junior" | "demo" | "athlete" | null; level: number | null;
  onClose: () => void; onSaved: (t: "junior" | "demo" | "athlete", l: number) => void;
}) {
  const [t, setT] = useState<"junior" | "demo" | "athlete">(track ?? "junior");
  const [l, setL] = useState(level ?? 10);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setBusy(true); setErr(null);
    try {
      const r = await fetch(`/api/teacher/students/${studentId}/grade`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, gradeTrack: t, level: l }),
      });
      const d = await r.json();
      if (d.status !== "ok") throw new Error(d.status);
      onSaved(t, l);
    } catch {
      setErr("저장 실패. 잠시 후 다시.");
      setBusy(false);
    }
  }

  return (
    <div style={styles.gradeEdit}>
      <div style={{ fontSize: 12, fontWeight: 700, color: C.muted }}>클럽</div>
      <div style={{ display: "flex", gap: 6 }}>
        <Toggle on={t === "junior"} onClick={() => setT("junior")}>주니어</Toggle>
        <Toggle on={t === "demo"} onClick={() => setT("demo")}>시범단</Toggle>
        <Toggle on={t === "athlete"} onClick={() => setT("athlete")}>선수단</Toggle>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600 }}>급수</span>
        <div style={styles.stepper}>
          <button type="button" style={styles.stepBtn} onClick={() => setL(Math.max(1, l - 1))} aria-label="줄이기">−</button>
          <span style={styles.stepVal}>{l}</span>
          <button type="button" style={styles.stepBtn} onClick={() => setL(Math.min(10, l + 1))} aria-label="늘리기">＋</button>
        </div>
      </div>
      <p style={{ fontSize: 11, color: C.muted, margin: "4px 0 0", lineHeight: 1.5 }}>고치면 관리자 시트에도 같이 반영돼요.</p>
      {err && <p style={{ color: "#d33", fontSize: 12, margin: "4px 0 0" }}>{err}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button type="button" onClick={onClose} style={styles.gradeCancel}>취소</button>
        <button type="button" onClick={save} disabled={busy} style={{ ...styles.gradeSave, opacity: busy ? 0.6 : 1 }}>{busy ? "저장 중…" : "저장"}</button>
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
  return <button type="button" onClick={onClick} style={{ border: `1px solid ${on ? C.accent : C.line}`, background: on ? C.accent : "#fff", color: on ? "#fff" : C.muted, borderRadius: 10, padding: "7px 14px", fontSize: 13.5, fontWeight: 700 }}>{children}</button>;
}
function Nav({ children }: { children: React.ReactNode }) { return <div style={styles.nav}>{children}</div>; }
function Primary({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button type="button" onClick={onClick} disabled={disabled} style={{ ...styles.primary, opacity: disabled ? 0.6 : 1 }}>{children}</button>;
}
function Skip({ children, onClick }: { children: React.ReactNode; onClick: () => void }) { return <button type="button" onClick={onClick} style={styles.skip}>{children}</button>; }
function Err({ children }: { children: React.ReactNode }) { return <p style={{ color: "#d33", fontSize: 13, textAlign: "center", margin: "6px 16px 0" }}>{children}</p>; }
function Centered({ emoji, title, sub }: { emoji: string; title: string; sub: string }) {
  return (
    <div style={{ ...styles.phone, justifyContent: "center", alignItems: "center", textAlign: "center", padding: "40px 28px" }}>
      <div style={{ fontSize: 48 }}>{emoji}</div>
      <h1 style={{ fontSize: 20, fontWeight: 800, margin: "14px 0 10px" }}>{title}</h1>
      <p style={{ color: C.muted, fontSize: 13.5, lineHeight: 1.7, margin: 0 }}>{sub}</p>
    </div>
  );
}
function trackLabel(t: "junior" | "demo" | "athlete" | null) { return t === "junior" ? "주니어 클럽" : t === "demo" ? "시범단 클럽" : t === "athlete" ? "선수단 클럽" : "클럽?"; }

const modeBtn = (on: boolean): React.CSSProperties => ({
  flex: 1, border: `1px solid ${on ? C.accent : C.line}`, background: on ? C.accent : "#fff",
  color: on ? "#fff" : C.muted, borderRadius: 11, padding: "9px 0", font: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer",
});

const styles: Record<string, React.CSSProperties> = {
  phone: { background: C.bg, height: "100dvh", display: "flex", flexDirection: "column", color: C.ink },
  search: { width: "100%", border: `1px solid ${C.line}`, background: C.surface2, borderRadius: 12, padding: "11px 13px", font: "inherit", fontSize: 16, boxSizing: "border-box", color: C.ink },
  rosterRow: { display: "flex", alignItems: "center", gap: 10, width: "100%", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 13, padding: "12px 14px", cursor: "pointer", boxShadow: "0 1px 4px -2px rgba(30,34,70,.08)" },
  dot: { width: 7, height: 7, borderRadius: "50%", background: C.accent, display: "inline-block" },
  inputChip: { fontSize: 13, fontWeight: 700, color: "#fff", background: C.accent, borderRadius: 99, padding: "6px 12px", whiteSpace: "nowrap" },
  back: { border: "none", background: "transparent", color: C.muted, fontSize: 13.5, fontWeight: 600, cursor: "pointer", padding: "4px 2px" },
  modes: { display: "flex", gap: 6 },
  halo: { margin: "14px 0 0", width: 86, height: 86, borderRadius: "50%", background: C.halo, display: "grid", placeItems: "center", border: "none", cursor: "pointer" },
  mic: { width: 56, height: 56, borderRadius: "50%", background: C.accent, color: "#fff", display: "grid", placeItems: "center", fontSize: 22, boxShadow: `0 12px 24px -12px ${C.accent}` },
  talk: { marginTop: 10, display: "inline-flex", alignItems: "center", gap: 7, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 99, padding: "7px 14px", fontSize: 12.5, fontWeight: 700, boxShadow: "0 2px 10px -5px rgba(30,34,70,.1)" },
  textarea: { width: "100%", marginTop: 10, border: `1.5px solid ${C.accent}`, background: "#fff", borderRadius: 14, padding: "11px 13px", font: "inherit", fontSize: 16, lineHeight: 1.55, resize: "none", minHeight: 54, boxSizing: "border-box", color: C.ink, textAlign: "left" },
  ex: { width: "100%", background: C.surface2, border: `1px solid ${C.line}`, borderRadius: 12, padding: "8px 12px", fontSize: 12, color: C.muted, marginBottom: 5, lineHeight: 1.45, textAlign: "left" },
  skillRow: { display: "flex", alignItems: "center", gap: 8, padding: "10px 0", borderTop: `1px solid ${C.surface2}` },
  stepper: { display: "flex", alignItems: "center", gap: 3, background: C.surface2, borderRadius: 12, padding: 4 },
  stepBtn: { width: 38, height: 38, border: "none", borderRadius: 9, background: "#fff", fontSize: 20, fontWeight: 600, cursor: "pointer", boxShadow: "0 1px 2px rgba(0,0,0,.06)" },
  stepVal: { minWidth: 30, textAlign: "center", fontSize: 18, fontWeight: 800, fontVariantNumeric: "tabular-nums" },
  connRow: { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, paddingTop: 12, borderTop: `1px solid ${C.surface2}` },
  nav: { margin: "12px 12px 14px", background: "#fff", border: `1px solid ${C.line}`, borderRadius: 22, boxShadow: "0 10px 26px -16px rgba(30,34,70,.22)", padding: 14 },
  primary: { width: "100%", border: "none", background: C.accent, color: "#fff", fontSize: 15.5, fontWeight: 800, padding: 15, borderRadius: 15, cursor: "pointer", letterSpacing: "-0.01em" },
  skip: { width: "100%", border: "none", background: "transparent", color: C.muted, fontSize: 13.5, fontWeight: 600, padding: "12px 0 0", cursor: "pointer" },
  gradeChip: { border: `1px solid ${C.line}`, background: "#fff", color: C.muted, borderRadius: 8, padding: "3px 9px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" },
  gradeEdit: { marginTop: 10, background: C.surface2, border: `1px solid ${C.line}`, borderRadius: 14, padding: "12px 13px", display: "flex", flexDirection: "column", gap: 6 },
  gradeCancel: { flex: 1, border: `1px solid ${C.line}`, background: "#fff", color: C.ink, fontSize: 13.5, fontWeight: 700, padding: 11, borderRadius: 11, cursor: "pointer" },
  gradeSave: { flex: 1, border: "none", background: C.accent, color: "#fff", fontSize: 13.5, fontWeight: 700, padding: 11, borderRadius: 11, cursor: "pointer" },
  letter: { width: "100%", flex: 1, border: "1px solid #EEE7D6", background: "#FFFDF8", borderRadius: 16, padding: "16px 16px 58px", font: "inherit", fontSize: 16, lineHeight: 1.85, resize: "none", color: "#2B3545", boxShadow: "inset 0 1px 0 #fff, 0 10px 24px -20px rgba(120,100,40,.35)", boxSizing: "border-box" },
  recBadge: { position: "absolute", top: 12, right: 14, display: "flex", alignItems: "center", gap: 5, fontSize: 10.5, fontWeight: 700, color: "#E5484D" },
  recDot: { width: 7, height: 7, borderRadius: "50%", background: "#E5484D" },
  letterMic: { position: "absolute", right: 12, bottom: 12, width: 48, height: 48, borderRadius: "50%", background: C.accent, color: "#fff", display: "grid", placeItems: "center", fontSize: 20, border: "none", cursor: "pointer", boxShadow: `0 10px 20px -8px ${C.accent}` },
  exHint: { fontSize: 11, color: C.muted, opacity: 0.6, fontStyle: "italic", textAlign: "center", margin: "8px 0 0" },
};
