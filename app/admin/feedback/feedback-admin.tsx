"use client";

import { useEffect, useMemo, useState } from "react";

export type Row = {
  studentId: string;
  name: string;
  track: "junior" | "demo" | null;
  level: number | null;
  age: number | null;
  checkedToday: boolean;
  cycleId: string | null;
  state: "none" | "pending" | "drafted" | "sent";
  assignedTeacherId: string | null;
  promoted: boolean;
  childNote: string | null;
  lessonNote: string | null;
  parentMessage: string | null;
};

type Teacher = { id: string; name: string };

export default function FeedbackAdmin({
  academyName,
  cycle,
  teachers,
  rows: initialRows,
}: {
  academyName: string;
  cycle: string;
  teachers: Teacher[];
  rows: Row[];
}) {
  const [rows, setRows] = useState<Row[]>(initialRows);
  const teacherName = useMemo(
    () => Object.fromEntries(teachers.map((t) => [t.id, t.name])),
    [teachers]
  );

  const counts = useMemo(() => {
    const c = { none: 0, pending: 0, drafted: 0, sent: 0 };
    for (const r of rows) c[r.state] += 1;
    return c;
  }, [rows]);
  const total = rows.length;
  const doneCount = counts.sent;

  return (
    <main style={page}>
      <div style={wrap}>
        <header style={{ marginBottom: 16 }}>
          <h1 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>
            피드백 관리
          </h1>
          <p style={{ color: muted, fontSize: 13, margin: "4px 0 0" }}>
            {academyName} · {cycle}
          </p>
          <div style={bar}>
            <i
              style={{
                ...barFill,
                width: `${total ? (doneCount / total) * 100 : 0}%`,
              }}
            />
          </div>
          <p style={{ color: muted, fontSize: 12.5, margin: "6px 0 0" }}>
            완료 {doneCount}/{total} · 발송대기 {counts.drafted} · 미입력{" "}
            {counts.none + counts.pending}
          </p>
        </header>

        <SendQueueSection
          rows={rows.filter((r) => r.state === "drafted")}
          teacherName={teacherName}
          onUpdate={(id, patch) =>
            setRows((rs) =>
              rs.map((r) => (r.cycleId === id ? { ...r, ...patch } : r))
            )
          }
        />

        <SentSection rows={rows.filter((r) => r.state === "sent")} />

        <details style={manageBox}>
          <summary style={manageSummary}>
            강사 링크 · 학생 급수 정리 (설정)
          </summary>
          <div style={{ marginTop: 12 }}>
            <TeacherSection teachers={teachers} />
            <StudentSection
              rows={rows}
              onGradeUpdate={(id, patch) =>
                setRows((rs) =>
                  rs.map((r) => (r.studentId === id ? { ...r, ...patch } : r))
                )
              }
            />
          </div>
        </details>
      </div>
    </main>
  );
}

/* ---------- 강사 ---------- */
function TeacherSection({ teachers }: { teachers: Teacher[] }) {
  const [msg, setMsg] = useState<string | null>(null);

  async function copyLink() {
    const res = await fetch("/api/admin/feedback/teacher-link");
    const d = await res.json();
    if (d.url) {
      await navigator.clipboard?.writeText(d.url).catch(() => {});
      setMsg("단톡방 공통 링크 복사됨 — 강사 단톡방에 붙여넣으세요");
    } else setMsg("링크 생성 실패");
  }

  return (
    <Section title="강사">
      <button onClick={copyLink} style={primaryBtn}>강사 단톡방 공통 링크 복사</button>
      <p style={note}>
        강사가 이 링크로 카카오 로그인 → 자기 이름 선택 → 연결. 한 번만 하면 다음부턴 바로 들어와요.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
        {teachers.length === 0 ? (
          <span style={{ color: muted, fontSize: 13 }}>강사가 없어요. 먼저 강사를 등록하세요.</span>
        ) : (
          teachers.map((t) => (
            <span key={t.id} style={{ ...chip, cursor: "default" }}>{t.name}</span>
          ))
        )}
      </div>
      {msg && <p style={note}>{msg}</p>}
    </Section>
  );
}

/* ---------- 학생 정리 (급수·트랙·나이 수정) ---------- */
function StudentSection({
  rows,
  onGradeUpdate,
}: {
  rows: Row[];
  onGradeUpdate: (id: string, patch: Partial<Row>) => void;
}) {
  const [q, setQ] = useState("");
  const [editId, setEditId] = useState<string | null>(null);

  // 전체 학생, 오늘 출석 먼저 → 이름순. 급수 미입력은 눈에 띄게 상단 가중.
  const list = rows
    .filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort(
      (a, b) =>
        Number(!a.track || !a.level) - Number(!b.track || !b.level) ||
        Number(b.checkedToday) - Number(a.checkedToday) ||
        a.name.localeCompare(b.name)
    );

  return (
    <Section title={`학생 정리 · ${rows.length}명`}>
      <p style={{ ...note, margin: "0 0 10px" }}>
        잘못 들어간 트랙·급수·나이를 바로 고쳐요. 영구 수정은 원본 시트에서.
      </p>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="🔍 이름 검색"
        style={{ ...select, width: "100%", marginBottom: 8 }}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {list.map((r) => (
          <div key={r.studentId}>
            <div style={rowItem}>
              <span style={{ flex: 1, fontWeight: 600, fontSize: 14 }}>
                {r.name}
                {r.checkedToday && <Dot />}
              </span>
              <button
                type="button"
                onClick={() => setEditId(editId === r.studentId ? null : r.studentId)}
                style={gradeBtn(!r.track || !r.level)}
              >
                {trackLabel(r.track)} {r.level ? `${r.level}급` : "급수?"} ✎
              </button>
            </div>
            {editId === r.studentId && (
              <GradeEditor
                row={r}
                onClose={() => setEditId(null)}
                onSaved={(patch) => {
                  onGradeUpdate(r.studentId, patch);
                  setEditId(null);
                }}
              />
            )}
          </div>
        ))}
        {list.length === 0 && <Empty>{q ? "검색 결과가 없어요." : "학생이 없어요."}</Empty>}
      </div>
    </Section>
  );
}

/* ---------- 발송 대기 (작업대) ---------- */
function SendQueueSection({
  rows,
  teacherName,
  onUpdate,
}: {
  rows: Row[];
  teacherName: Record<string, string>;
  onUpdate: (cycleId: string, patch: Partial<Row>) => void;
}) {
  const [batch, setBatch] = useState<null | "gen" | "send">(null);
  const [prog, setProg] = useState({ done: 0, total: 0 });
  const [confirmSend, setConfirmSend] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const needDraft = rows.filter((r) => !(r.parentMessage ?? "").trim());
  const ready = rows.filter((r) => (r.parentMessage ?? "").trim());

  // 일괄 AI 초안: 아직 메시지 없는 애들만 알아서 골라 순서대로 생성
  async function batchGenerate() {
    setErr(null);
    setBatch("gen");
    const list = rows.filter((r) => !(r.parentMessage ?? "").trim());
    setProg({ done: 0, total: list.length });
    let fail = 0;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      try {
        const res = await fetch("/api/admin/feedback/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cycleId: r.cycleId }),
        });
        const d = await res.json();
        if (d.status === "ok") onUpdate(r.cycleId!, { parentMessage: d.message });
        else fail++;
      } catch {
        fail++;
      }
      setProg({ done: i + 1, total: list.length });
    }
    setBatch(null);
    if (fail) setErr(`${fail}명 초안 생성 실패 — 개별로 다시 시도해 주세요.`);
  }

  // 일괄 발송: 메시지 있는 애들 전원에게 실제 문자 발송 (반드시 확인 후)
  async function batchSend() {
    setConfirmSend(false);
    setErr(null);
    setBatch("send");
    const list = rows.filter((r) => (r.parentMessage ?? "").trim());
    setProg({ done: 0, total: list.length });
    let fail = 0;
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      try {
        const res = await fetch("/api/admin/feedback/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cycleId: r.cycleId, message: r.parentMessage }),
        });
        const d = await res.json();
        if (d.status === "ok") onUpdate(r.cycleId!, { state: "sent" });
        else fail++;
      } catch {
        fail++;
      }
      setProg({ done: i + 1, total: list.length });
    }
    setBatch(null);
    if (fail) setErr(`${fail}명 발송 실패 — 개별로 다시 확인해 주세요.`);
  }

  return (
    <Section title={`발송 대기 ${rows.length}명`}>
      {rows.length === 0 && (
        <Empty>발송 대기 중인 피드백이 없어요. 강사가 입력하면 여기에 쌓여요.</Empty>
      )}

      {rows.length > 0 && (
        <>
          <div style={batchBar}>
            <button
              onClick={batchGenerate}
              disabled={batch !== null || needDraft.length === 0}
              style={{ ...ghostBtn, opacity: batch !== null || needDraft.length === 0 ? 0.5 : 1 }}
            >
              {batch === "gen" ? `초안 생성 중… ${prog.done}/${prog.total}` : `✨ 일괄 AI 초안 (${needDraft.length})`}
            </button>
            <button
              onClick={() => setConfirmSend(true)}
              disabled={batch !== null || ready.length === 0}
              style={{ ...sendBtn, opacity: batch !== null || ready.length === 0 ? 0.5 : 1 }}
            >
              {batch === "send" ? `발송 중… ${prog.done}/${prog.total}` : `📨 일괄 발송 (${ready.length})`}
            </button>
          </div>

          {confirmSend && (
            <div style={confirmPanel}>
              <p style={{ margin: "0 0 10px", fontSize: 13.5, fontWeight: 700, color: "#B42318", lineHeight: 1.5 }}>
                ⚠️ {ready.length}명 학부모에게 <b>실제 문자</b>가 바로 나갑니다.<br />되돌릴 수 없어요. 보낼까요?
              </p>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => setConfirmSend(false)} style={ghostBtn}>취소</button>
                <button onClick={batchSend} style={dangerBtn}>네, {ready.length}명에게 발송</button>
              </div>
            </div>
          )}

          {err && <p style={{ ...note, color: "#d33" }}>{err}</p>}

          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
            {rows.map((r) => (
              <DraftCard
                key={r.cycleId}
                row={r}
                teacherName={teacherName}
                onUpdate={onUpdate}
                disabled={batch !== null}
              />
            ))}
          </div>
        </>
      )}
    </Section>
  );
}

function DraftCard({
  row,
  teacherName,
  onUpdate,
  disabled = false,
}: {
  row: Row;
  teacherName: Record<string, string>;
  onUpdate: (cycleId: string, patch: Partial<Row>) => void;
  disabled?: boolean;
}) {
  const [msg, setMsg] = useState(row.parentMessage ?? "");
  const [busy, setBusy] = useState<"gen" | "send" | null>(null);
  const [confirmOne, setConfirmOne] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // 일괄 생성 등으로 상위에서 메시지가 바뀌면 입력칸도 맞춰 갱신
  useEffect(() => {
    setMsg(row.parentMessage ?? "");
  }, [row.parentMessage]);

  async function generate() {
    setBusy("gen");
    setErr(null);
    try {
      const res = await fetch("/api/admin/feedback/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycleId: row.cycleId }),
      });
      const d = await res.json();
      if (d.status === "ok") {
        setMsg(d.message);
        onUpdate(row.cycleId!, { parentMessage: d.message });
      } else setErr("생성 실패 (잔여 한도/네트워크 확인)");
    } finally {
      setBusy(null);
    }
  }
  async function send() {
    if (!msg.trim()) return;
    setConfirmOne(false);
    setBusy("send");
    setErr(null);
    try {
      const res = await fetch("/api/admin/feedback/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycleId: row.cycleId, message: msg }),
      });
      const d = await res.json();
      if (d.status === "ok") onUpdate(row.cycleId!, { state: "sent" });
      else setErr(d.reason || "발송 실패");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontWeight: 700, fontSize: 15 }}>{row.name}</span>
        <span style={{ fontSize: 12, color: muted }}>
          {trackLabel(row.track)} {row.level ? `${row.level}급` : ""}
        </span>
        {row.promoted && <Badge tone="good">⭐ 승급 가능</Badge>}
        {row.assignedTeacherId && (
          <span style={{ fontSize: 11.5, color: muted, marginLeft: "auto" }}>
            {teacherName[row.assignedTeacherId] ?? ""}
          </span>
        )}
      </div>
      {(row.childNote || row.lessonNote) && (
        <div style={{ fontSize: 12.5, color: muted, margin: "6px 0 0", lineHeight: 1.5 }}>
          {row.childNote && <div>아이: {row.childNote}</div>}
          {row.lessonNote && <div>수업: {row.lessonNote}</div>}
        </div>
      )}
      <textarea
        value={msg}
        onChange={(e) => setMsg(e.target.value)}
        onBlur={() => {
          if ((row.parentMessage ?? "") !== msg) onUpdate(row.cycleId!, { parentMessage: msg });
        }}
        placeholder="‘AI 초안 생성’을 누르면 학부모 메시지가 여기 채워져요. 직접 수정 가능."
        style={ta}
      />
      {err && <p style={{ ...note, color: "#d33" }}>{err}</p>}
      {confirmOne ? (
        <div style={confirmPanel}>
          <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 700, color: "#B42318" }}>
            {row.name} 학부모에게 <b>실제 문자</b>가 바로 나가요. 보낼까요?
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => setConfirmOne(false)} style={ghostBtn}>취소</button>
            <button onClick={send} disabled={busy !== null} style={dangerBtn}>
              {busy === "send" ? "발송 중…" : "네, 발송"}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button onClick={generate} disabled={disabled || busy !== null} style={{ ...ghostBtn, opacity: disabled ? 0.5 : 1 }}>
            {busy === "gen" ? "생성 중…" : "AI 초안 생성"}
          </button>
          <button
            onClick={() => setConfirmOne(true)}
            disabled={disabled || busy !== null || !msg.trim()}
            style={{ ...sendBtn, opacity: disabled || !msg.trim() ? 0.5 : 1 }}
          >
            발송 ✓
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- 완료 ---------- */
function SentSection({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return null;
  return (
    <Section title={`완료 ${rows.length}명`}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {rows.map((r) => (
          <span key={r.studentId} style={{ ...chip, cursor: "default" }}>
            ✅ {r.name}
          </span>
        ))}
      </div>
    </Section>
  );
}

/* ---------- 학생 급수/트랙/나이 수정 ---------- */
function GradeEditor({
  row,
  onClose,
  onSaved,
}: {
  row: Row;
  onClose: () => void;
  onSaved: (patch: Partial<Row>) => void;
}) {
  const [track, setTrack] = useState<"junior" | "demo" | null>(row.track);
  const [level, setLevel] = useState(row.level ?? 10);
  const [age, setAge] = useState(row.age ?? 7);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/students/${row.studentId}/grade`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gradeTrack: track, level, age }),
      });
      const d = await res.json();
      if (d.status === "ok") onSaved({ track, level, age });
    } finally {
      setBusy(false);
    }
  }

  const trk = (t: "junior" | "demo", label: string) => (
    <button
      type="button"
      onClick={() => setTrack(t)}
      style={{
        flex: 1,
        border: `1px solid ${track === t ? "#03C75A" : "#e3e8f0"}`,
        background: track === t ? "#E4F8EC" : "#fff",
        color: track === t ? "#06924A" : muted,
        borderRadius: 10,
        padding: "8px 0",
        fontSize: 13.5,
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      {label}
    </button>
  );

  return (
    <div style={editPanel}>
      <div style={{ fontSize: 12, fontWeight: 700, color: muted, margin: "2px 0 8px" }}>트랙</div>
      <div style={{ display: "flex", gap: 6 }}>
        {trk("junior", "주니어")}
        {trk("demo", "시범단")}
      </div>
      <div style={editRow}><span>급수</span><MiniStep value={level} onChange={setLevel} min={1} max={10} /></div>
      <div style={editRow}><span>나이</span><MiniStep value={age} onChange={setAge} min={1} max={99} /></div>
      <div style={{ fontSize: 11, color: muted, margin: "8px 0 10px", lineHeight: 1.5 }}>
        ⚠️ 급수는 매일 시트 동기화로 덮어써요. 영구 수정은 시트에서.
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" onClick={onClose} style={ghostBtn}>취소</button>
        <button type="button" onClick={save} disabled={busy} style={{ ...sendBtn, opacity: busy ? 0.6 : 1 }}>
          {busy ? "저장 중…" : "저장"}
        </button>
      </div>
    </div>
  );
}

function MiniStep({ value, onChange, min, max }: { value: number; onChange: (v: number) => void; min: number; max: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 3, background: "#F7F8FA", borderRadius: 11, padding: 4 }}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} style={miniBtn} aria-label="줄이기">−</button>
      <span style={{ minWidth: 30, textAlign: "center", fontSize: 16, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} style={miniBtn} aria-label="늘리기">＋</button>
    </div>
  );
}

/* ---------- 조각 ---------- */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={sectionBox}>
      <h2 style={{ fontSize: 13.5, fontWeight: 700, margin: "0 0 10px" }}>
        {title}
      </h2>
      {children}
    </section>
  );
}
function Badge({ children, tone }: { children: React.ReactNode; tone?: "good" }) {
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        padding: "2px 8px",
        borderRadius: 99,
        background: tone === "good" ? "#e3f6ec" : "#eef2f8",
        color: tone === "good" ? "#12a150" : "#6a7486",
      }}
    >
      {children}
    </span>
  );
}
function Dot() {
  return (
    <span
      style={{
        display: "inline-block",
        width: 7,
        height: 7,
        borderRadius: 99,
        background: "#03C75A",
        marginLeft: 6,
      }}
      title="오늘 출석"
    />
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p style={{ color: muted, fontSize: 13, margin: "4px 0" }}>{children}</p>;
}
function trackLabel(t: "junior" | "demo" | null) {
  return t === "junior" ? "주니어" : t === "demo" ? "시범단" : "트랙?";
}

const muted = "#6a7486";
const miniBtn: React.CSSProperties = { width: 34, height: 34, border: "none", borderRadius: 8, background: "#fff", fontSize: 18, fontWeight: 600, cursor: "pointer", boxShadow: "0 1px 2px rgba(0,0,0,.06)" };
const editPanel: React.CSSProperties = { background: "#F7F8FA", border: "1px solid #E3E6EC", borderRadius: 12, padding: "12px 13px", margin: "2px 0 8px" };
const editRow: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, fontSize: 13.5, fontWeight: 600 };
function gradeBtn(warn: boolean): React.CSSProperties {
  return { border: `1px solid ${warn ? "#E8A33D" : "#E3E6EC"}`, background: warn ? "#FBEEDF" : "#fff", color: warn ? "#B0710A" : "#6a7486", borderRadius: 99, padding: "5px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" };
}
const page: React.CSSProperties = {
  minHeight: "100dvh",
  background: "#f4f7fc",
  padding: "20px 14px 60px",
  fontFamily: "-apple-system, 'Apple SD Gothic Neo', system-ui, sans-serif",
  color: "#18202e",
};
const wrap: React.CSSProperties = { maxWidth: 560, margin: "0 auto" };
const sectionBox: React.CSSProperties = {
  background: "#fff",
  borderRadius: 16,
  padding: "16px",
  marginBottom: 14,
  boxShadow: "0 10px 30px -22px rgba(24,40,80,.3)",
};
const bar: React.CSSProperties = {
  height: 7,
  background: "#eef2f8",
  borderRadius: 99,
  marginTop: 12,
  overflow: "hidden",
};
const barFill: React.CSSProperties = {
  display: "block",
  height: "100%",
  background: "#12a150",
  borderRadius: 99,
};
const rowItem: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "9px 4px",
  borderTop: "1px solid #f0f3f9",
  cursor: "pointer",
};
const primaryBtn: React.CSSProperties = {
  width: "100%",
  border: "none",
  background: "#03C75A",
  color: "#fff",
  fontSize: 14.5,
  fontWeight: 700,
  padding: "12px",
  borderRadius: 12,
  cursor: "pointer",
};
const sendBtn: React.CSSProperties = {
  flex: 1,
  border: "none",
  background: "#12a150",
  color: "#fff",
  fontSize: 14,
  fontWeight: 700,
  padding: "11px",
  borderRadius: 11,
  cursor: "pointer",
};
const ghostBtn: React.CSSProperties = {
  flex: 1,
  border: "1px solid #e3e8f0",
  background: "#fff",
  color: "#18202e",
  fontSize: 14,
  fontWeight: 700,
  padding: "11px",
  borderRadius: 11,
  cursor: "pointer",
};
const chip: React.CSSProperties = {
  border: "1px solid #e3e8f0",
  background: "#fff",
  color: "#18202e",
  borderRadius: 99,
  padding: "8px 13px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};
const select: React.CSSProperties = {
  flex: 1,
  border: "1px solid #e3e8f0",
  borderRadius: 11,
  padding: "10px 12px",
  fontSize: 14,
  background: "#fff",
};
const ta: React.CSSProperties = {
  width: "100%",
  marginTop: 10,
  border: "1px solid #e3e8f0",
  background: "#f8fafd",
  borderRadius: 12,
  padding: "11px 12px",
  font: "inherit",
  fontSize: 14,
  lineHeight: 1.6,
  resize: "vertical",
  minHeight: 96,
  boxSizing: "border-box",
};
const card: React.CSSProperties = {
  border: "1px solid #eef2f8",
  borderRadius: 14,
  padding: "13px 13px 14px",
};
const note: React.CSSProperties = {
  fontSize: 12.5,
  color: muted,
  margin: "8px 0 0",
};
const batchBar: React.CSSProperties = {
  display: "flex",
  gap: 8,
  position: "sticky",
  top: 0,
  zIndex: 2,
  background: "#fff",
  padding: "4px 0 10px",
  borderBottom: "1px solid #f0f3f9",
};
const confirmPanel: React.CSSProperties = {
  background: "#FEF3F2",
  border: "1px solid #FDA29B",
  borderRadius: 12,
  padding: "12px 13px",
  marginTop: 10,
};
const dangerBtn: React.CSSProperties = {
  flex: 1,
  border: "none",
  background: "#D92D20",
  color: "#fff",
  fontSize: 14,
  fontWeight: 800,
  padding: "11px",
  borderRadius: 11,
  cursor: "pointer",
};
const manageBox: React.CSSProperties = {
  background: "#fff",
  borderRadius: 16,
  padding: "4px 16px",
  marginTop: 14,
  boxShadow: "0 10px 30px -22px rgba(24,40,80,.3)",
};
const manageSummary: React.CSSProperties = {
  fontSize: 13.5,
  fontWeight: 700,
  color: muted,
  cursor: "pointer",
  padding: "12px 0",
  listStyle: "none",
};
