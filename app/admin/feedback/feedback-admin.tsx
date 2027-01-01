"use client";

import { useEffect, useMemo, useState } from "react";

export type Row = {
  studentId: string;
  name: string;
  track: "junior" | "demo" | "athlete" | null;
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
  approvedAt: string | null;
  reviewNote: string | null;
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
          rows={rows.filter((r) => r.state === "drafted" || r.state === "sent")}
          teacherName={teacherName}
          onUpdate={(id, patch) =>
            setRows((rs) =>
              rs.map((r) => (r.cycleId === id ? { ...r, ...patch } : r))
            )
          }
        />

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
        잘못 들어간 클럽·급수·나이를 바로 고쳐요. 영구 수정은 원본 시트에서.
      </p>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="이름 검색"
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

/* ---------- 작업대: 미작성 → 작성됨 → 컨펌(발송대기) → 발송완료 ----------
   파이프라인: AI 생성(미작성→작성됨) → 검토(작성됨→컨펌/보류) → 발송(컨펌→발송완료).
   보류 = 코멘트 달아 강사에게 되돌림(미작성). */
type QStatus = "todo" | "written" | "confirmed" | "sent";
function qStatus(r: Row): QStatus {
  if (r.state === "sent") return "sent";
  if (r.approvedAt) return "confirmed";
  return (r.parentMessage ?? "").trim() ? "written" : "todo";
}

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
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | QStatus>("all");
  const [reviewIds, setReviewIds] = useState<string[] | null>(null);

  const todoList = rows.filter((r) => qStatus(r) === "todo");
  const writtenList = rows.filter((r) => qStatus(r) === "written");
  const confirmedList = rows.filter((r) => qStatus(r) === "confirmed");
  const sentList = rows.filter((r) => qStatus(r) === "sent");

  const visible = rows.filter((r) => (filter === "all" ? true : qStatus(r) === filter));
  const sortFn = (a: Row, b: Row) =>
    Number(b.checkedToday) - Number(a.checkedToday) || a.name.localeCompare(b.name);
  const todayRows = visible.filter((r) => r.checkedToday).sort(sortFn);
  const otherRows = visible.filter((r) => !r.checkedToday).sort(sortFn);

  const chips: { key: "all" | QStatus; label: string; n: number }[] = [
    { key: "all", label: "전체", n: rows.length },
    { key: "todo", label: "미작성", n: todoList.length },
    { key: "written", label: "작성됨", n: writtenList.length },
    { key: "confirmed", label: "컨펌", n: confirmedList.length },
    { key: "sent", label: "발송완료", n: sentList.length },
  ];

  async function batchGenerate() {
    setErr(null);
    setBatch("gen");
    const list = [...todoList];
    setProg({ done: 0, total: list.length });
    let fail = 0;
    for (let i = 0; i < list.length; i++) {
      try {
        const res = await fetch("/api/admin/feedback/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cycleId: list[i].cycleId }),
        });
        const d = await res.json();
        if (d.status === "ok") onUpdate(list[i].cycleId!, { parentMessage: d.message });
        else fail++;
      } catch { fail++; }
      setProg({ done: i + 1, total: list.length });
    }
    setBatch(null);
    if (fail) setErr(`${fail}명 생성 실패 — 개별로 다시.`);
  }

  // 발송: 컨펌(확인완료)된 것만 실제 문자 발송
  async function batchSend() {
    setConfirmSend(false);
    setErr(null);
    setBatch("send");
    const list = [...confirmedList];
    setProg({ done: 0, total: list.length });
    let fail = 0;
    for (let i = 0; i < list.length; i++) {
      try {
        const res = await fetch("/api/admin/feedback/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cycleId: list[i].cycleId, message: list[i].parentMessage }),
        });
        const d = await res.json();
        if (d.status === "ok") onUpdate(list[i].cycleId!, { state: "sent" });
        else fail++;
      } catch { fail++; }
      setProg({ done: i + 1, total: list.length });
    }
    setBatch(null);
    if (fail) setErr(`${fail}명 발송 실패.`);
  }

  // 검토 모드(A: 한 장씩) — 진입 시 '작성됨' 목록을 스냅샷으로
  if (reviewIds) {
    return (
      <ReviewOverlay
        rows={rows}
        ids={reviewIds}
        teacherName={teacherName}
        onUpdate={onUpdate}
        onDone={() => setReviewIds(null)}
      />
    );
  }

  return (
    <Section title={`피드백 ${rows.length}명`}>
      {rows.length === 0 && (
        <Empty>강사가 입력하면 여기에 쌓여요.</Empty>
      )}

      {rows.length > 0 && (
        <>
          <div style={batchBar}>
            <button
              onClick={batchGenerate}
              disabled={batch !== null || todoList.length === 0}
              style={{ ...ghostBtn, opacity: batch !== null || todoList.length === 0 ? 0.5 : 1 }}
            >
              {batch === "gen" ? `생성 중… ${prog.done}/${prog.total}` : `AI 생성 ${todoList.length}`}
            </button>
            <button
              onClick={() => { setReviewIds(writtenList.map((r) => r.cycleId!).filter(Boolean)); }}
              disabled={batch !== null || writtenList.length === 0}
              style={{ ...ghostBtn, opacity: batch !== null || writtenList.length === 0 ? 0.5 : 1 }}
            >
              검토 {writtenList.length}
            </button>
            <button
              onClick={() => setConfirmSend(true)}
              disabled={batch !== null || confirmedList.length === 0}
              style={{ ...sendBtn, opacity: batch !== null || confirmedList.length === 0 ? 0.5 : 1 }}
            >
              {batch === "send" ? `발송 중… ${prog.done}/${prog.total}` : `발송 ${confirmedList.length}`}
            </button>
          </div>

          <div style={chipRow}>
            {chips.map((c) => (
              <button key={c.key} onClick={() => setFilter(c.key)} style={filter === c.key ? chipOn : chipOff}>
                {c.label} {c.n}
              </button>
            ))}
          </div>

          {confirmSend && (
            <div style={confirmPanel}>
              <p style={{ margin: "0 0 10px", fontSize: 13.5, fontWeight: 700, color: "#B42318", lineHeight: 1.5 }}>
                컨펌한 {confirmedList.length}명 학부모에게 <b>실제 문자</b>가 바로 나갑니다.<br />되돌릴 수 없어요. 보낼까요?
              </p>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => setConfirmSend(false)} style={ghostBtn}>취소</button>
                <button onClick={batchSend} style={dangerBtn}>네, {confirmedList.length}명 발송</button>
              </div>
            </div>
          )}

          {err && <p style={{ ...note, color: "#d33" }}>{err}</p>}
          {visible.length === 0 && <Empty>이 조건에 해당하는 학생이 없어요.</Empty>}

          {todayRows.length > 0 && (
            <>
              <div style={groupHd}>오늘 출석 · {todayRows.length}명</div>
              <div style={listCol}>
                {todayRows.map((r) => (
                  <QueueRow key={r.cycleId} row={r} teacherName={teacherName} onUpdate={onUpdate}
                    disabled={batch !== null} expanded={expandedId === r.cycleId}
                    onExpand={() => setExpandedId(expandedId === r.cycleId ? null : r.cycleId)} />
                ))}
              </div>
            </>
          )}
          {otherRows.length > 0 && (
            <>
              <div style={groupHd}>{todayRows.length > 0 ? "그 외" : "전체"} · {otherRows.length}명</div>
              <div style={listCol}>
                {otherRows.map((r) => (
                  <QueueRow key={r.cycleId} row={r} teacherName={teacherName} onUpdate={onUpdate}
                    disabled={batch !== null} expanded={expandedId === r.cycleId}
                    onExpand={() => setExpandedId(expandedId === r.cycleId ? null : r.cycleId)} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </Section>
  );
}

/* 검토 모드 — 작성됨 피드백을 한 장씩 보고 컨펌/보류 */
function ReviewOverlay({
  rows,
  ids,
  teacherName,
  onUpdate,
  onDone,
}: {
  rows: Row[];
  ids: string[];
  teacherName: Record<string, string>;
  onUpdate: (cycleId: string, patch: Partial<Row>) => void;
  onDone: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [holding, setHolding] = useState(false);
  const [holdNote, setHoldNote] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const row = rows.find((r) => r.cycleId === ids[idx]) ?? null;
  useEffect(() => {
    setMsg(row?.parentMessage ?? "");
    setHolding(false);
    setHoldNote("");
    setErr(null);
  }, [idx, row?.cycleId]); // eslint-disable-line react-hooks/exhaustive-deps

  function next() {
    if (idx + 1 >= ids.length) onDone();
    else setIdx(idx + 1);
  }

  async function approve() {
    if (!row) return;
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/admin/feedback/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycleId: row.cycleId, action: "approve", message: msg }),
      });
      const d = await res.json();
      if (d.status === "ok") { onUpdate(row.cycleId!, { approvedAt: new Date().toISOString(), parentMessage: msg, reviewNote: null }); next(); }
      else setErr("컨펌 실패");
    } finally { setBusy(false); }
  }
  async function hold() {
    if (!row) return;
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/admin/feedback/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycleId: row.cycleId, action: "hold", note: holdNote }),
      });
      const d = await res.json();
      if (d.status === "ok") { onUpdate(row.cycleId!, { reviewNote: holdNote || "조금만 더 구체적으로 적어주세요", parentMessage: null, approvedAt: null }); next(); }
      else setErr("보류 실패");
    } finally { setBusy(false); }
  }

  if (!row) {
    return (
      <Section title="검토">
        <Empty>검토할 피드백이 없어요.</Empty>
        <button onClick={onDone} style={{ ...ghostBtn, marginTop: 8 }}>목록으로</button>
      </Section>
    );
  }

  return (
    <Section title={`검토 ${idx + 1} / ${ids.length}`}>
      <button onClick={onDone} style={{ ...ghostBtn, width: "auto", padding: "6px 12px", marginBottom: 10 }}>검토 끝내기</button>
      <div style={{ ...qRowExp, border: "1px solid #E9E3D7" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontWeight: 800, fontSize: 17 }}>{row.name}</span>
          <span style={{ fontSize: 12, color: muted }}>{trackLabel(row.track)} {row.level ? `${row.level}급` : ""}</span>
          {row.assignedTeacherId && <span style={{ fontSize: 11.5, color: muted, marginLeft: "auto" }}>{teacherName[row.assignedTeacherId] ?? ""}</span>}
        </div>
        {(row.childNote || row.lessonNote) && (
          <div style={{ fontSize: 12.5, color: muted, margin: "8px 0 0", lineHeight: 1.55, background: "#F4F0E8", borderRadius: 10, padding: "9px 11px" }}>
            {row.childNote && <div><b style={{ color: "#6a776f" }}>아이</b> {row.childNote}</div>}
            {row.lessonNote && <div><b style={{ color: "#6a776f" }}>수업</b> {row.lessonNote}</div>}
          </div>
        )}
        <div style={{ fontSize: 10.5, fontWeight: 800, color: "#9aa69e", margin: "10px 0 4px" }}>학부모에게 보낼 피드백</div>
        <textarea value={msg} onChange={(e) => setMsg(e.target.value)} style={ta} />
        {err && <p style={{ ...note, color: "#d33" }}>{err}</p>}
        {holding ? (
          <div style={{ marginTop: 8 }}>
            <input
              value={holdNote}
              onChange={(e) => setHoldNote(e.target.value)}
              placeholder="선생님께 한마디 (예: 개수랑 뭐가 달라졌는지 조금만 더)"
              style={{ ...select, width: "100%" }}
            />
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button onClick={() => setHolding(false)} style={ghostBtn}>취소</button>
              <button onClick={hold} disabled={busy} style={dangerBtn}>보류 (강사에게 되돌림)</button>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button onClick={() => setHolding(true)} disabled={busy} style={ghostBtn}>보류</button>
            <button onClick={approve} disabled={busy} style={sendBtn}>{busy ? "처리 중…" : "컨펌 →"}</button>
          </div>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: muted, fontWeight: 600, margin: "10px 2px 0" }}>
        <button onClick={() => setIdx(Math.max(0, idx - 1))} disabled={idx === 0} style={{ border: "none", background: "transparent", color: muted, cursor: "pointer", opacity: idx === 0 ? 0.4 : 1 }}>‹ 이전</button>
        <button onClick={next} style={{ border: "none", background: "transparent", color: muted, cursor: "pointer" }}>건너뛰기 ›</button>
      </div>
    </Section>
  );
}

/* 발송 대기 한 줄 (접힘=상태+이름+미리보기 / 펼침=메모+편집+개별 발송) */
function QueueRow({
  row,
  teacherName,
  onUpdate,
  disabled,
  expanded,
  onExpand,
}: {
  row: Row;
  teacherName: Record<string, string>;
  onUpdate: (cycleId: string, patch: Partial<Row>) => void;
  disabled: boolean;
  expanded: boolean;
  onExpand: () => void;
}) {
  const [msg, setMsg] = useState(row.parentMessage ?? "");
  const [busy, setBusy] = useState<"gen" | "send" | "approve" | null>(null);
  const [confirmOne, setConfirmOne] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const st = qStatus(row);
  const hasMsg = (row.parentMessage ?? "").trim().length > 0;

  useEffect(() => { setMsg(row.parentMessage ?? ""); }, [row.parentMessage]);

  const meta: Record<QStatus, { dot: string; label: string; color: string }> = {
    todo: { dot: "#CDD5CE", label: "미작성", color: "#9aa69e" },
    written: { dot: "#0D9488", label: "작성됨", color: "#0A6F66" },
    confirmed: { dot: "#0A6F66", label: "컨펌", color: "#0A6F66" },
    sent: { dot: "#C3CAD5", label: "발송완료", color: "#9aa69e" },
  };
  const m = meta[st];

  async function generate() {
    setBusy("gen"); setErr(null);
    try {
      const res = await fetch("/api/admin/feedback/generate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycleId: row.cycleId }),
      });
      const d = await res.json();
      if (d.status === "ok") { setMsg(d.message); onUpdate(row.cycleId!, { parentMessage: d.message }); }
      else setErr("생성 실패 (잔여 한도/네트워크 확인)");
    } finally { setBusy(null); }
  }
  async function approveOne() {
    setBusy("approve"); setErr(null);
    try {
      const res = await fetch("/api/admin/feedback/review", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycleId: row.cycleId, action: "approve", message: msg }),
      });
      const d = await res.json();
      if (d.status === "ok") onUpdate(row.cycleId!, { approvedAt: new Date().toISOString(), parentMessage: msg });
      else setErr("컨펌 실패");
    } finally { setBusy(null); }
  }
  async function send() {
    if (!msg.trim()) return;
    setConfirmOne(false); setBusy("send"); setErr(null);
    try {
      const res = await fetch("/api/admin/feedback/send", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycleId: row.cycleId, message: msg }),
      });
      const d = await res.json();
      if (d.status === "ok") onUpdate(row.cycleId!, { state: "sent" });
      else setErr(d.reason || "발송 실패");
    } finally { setBusy(null); }
  }
  async function resetFeedback() {
    setConfirmReset(false); setBusy("send"); setErr(null);
    try {
      const res = await fetch("/api/admin/feedback/reset", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cycleId: row.cycleId }),
      });
      const d = await res.json();
      if (d.status === "ok") onUpdate(row.cycleId!, { state: "none", parentMessage: null, childNote: null, lessonNote: null, approvedAt: null });
      else setErr(d.status === "already_sent" ? "이미 발송돼 초기화 불가" : "초기화 실패");
    } finally { setBusy(null); }
  }

  // 접힘
  if (!expanded) {
    return (
      <div style={{ ...qRow, opacity: st === "sent" ? 0.6 : 1 }}>
        <span style={{ width: 14, display: "flex", justifyContent: "center", flex: "none" }}>
          {st === "confirmed" || st === "sent" ? (
            <span style={{ fontSize: 13, color: m.dot, fontWeight: 800 }}>✓</span>
          ) : (
            <span style={{ width: 9, height: 9, borderRadius: 99, background: m.dot, display: "inline-block" }} />
          )}
        </span>
        <button type="button" onClick={onExpand} style={qBody}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontWeight: 700, fontSize: 14 }}>{row.name}</span>
            <span style={{ fontSize: 11.5, color: muted }}>{trackLabel(row.track)} {row.level ? `${row.level}급` : ""}</span>
            {row.promoted && <span style={{ fontSize: 10.5, fontWeight: 800, color: "#0A6F66" }}>승급</span>}
            <span style={{ marginLeft: "auto", fontSize: 10, fontWeight: 800, color: m.color }}>{m.label}</span>
          </div>
          <div style={qPreview}>
            {hasMsg ? (row.parentMessage ?? "") : "미작성 · 눌러서 보기"}
          </div>
        </button>
        <span style={{ fontSize: 16, color: muted, flex: "none" }}>›</span>
      </div>
    );
  }

  // 펼침 — 발송완료는 읽기 전용
  if (st === "sent") {
    return (
      <div style={qRowExp}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 14, color: "#0A6F66", fontWeight: 800 }}>✓</span>
          <span style={{ fontWeight: 700, fontSize: 15 }}>{row.name}</span>
          <span style={{ fontSize: 12, color: muted }}>발송완료</span>
          <button type="button" onClick={onExpand} style={{ border: "none", background: "transparent", color: muted, fontSize: 16, cursor: "pointer", marginLeft: "auto" }} aria-label="접기">⌃</button>
        </div>
        <div style={{ ...ta, background: "#F4F0E8", whiteSpace: "pre-wrap", color: muted }}>{row.parentMessage}</div>
      </div>
    );
  }

  // 펼침 (미작성/작성됨/컨펌)
  return (
    <div style={qRowExp}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontWeight: 700, fontSize: 15 }}>{row.name}</span>
        <span style={{ fontSize: 12, color: muted }}>{trackLabel(row.track)} {row.level ? `${row.level}급` : ""}</span>
        {row.promoted && <Badge tone="good">승급 가능</Badge>}
        <span style={{ fontSize: 10.5, fontWeight: 800, color: m.color, marginLeft: row.promoted ? 6 : "auto" }}>{m.label}</span>
        {row.assignedTeacherId && <span style={{ fontSize: 11.5, color: muted, marginLeft: "auto" }}>{teacherName[row.assignedTeacherId] ?? ""}</span>}
        <button type="button" onClick={onExpand} style={{ border: "none", background: "transparent", color: muted, fontSize: 16, cursor: "pointer", marginLeft: row.assignedTeacherId ? 6 : 8 }} aria-label="접기">⌃</button>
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
        onBlur={() => { if ((row.parentMessage ?? "") !== msg) onUpdate(row.cycleId!, { parentMessage: msg }); }}
        placeholder="‘AI 생성’을 누르면 학부모 메시지가 여기 채워져요. 직접 수정 가능."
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
            <button onClick={send} disabled={busy !== null} style={dangerBtn}>{busy === "send" ? "발송 중…" : "네, 발송"}</button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button onClick={generate} disabled={disabled || busy !== null} style={{ ...ghostBtn, opacity: disabled ? 0.5 : 1 }}>
            {busy === "gen" ? "생성 중…" : hasMsg ? "다시 생성" : "AI 생성"}
          </button>
          {st === "confirmed" ? (
            <button onClick={() => setConfirmOne(true)} disabled={disabled || busy !== null || !msg.trim()} style={{ ...sendBtn, opacity: disabled || !msg.trim() ? 0.5 : 1 }}>발송</button>
          ) : (
            <button onClick={approveOne} disabled={disabled || busy !== null || !msg.trim()} style={{ ...sendBtn, opacity: disabled || !msg.trim() ? 0.5 : 1 }}>{busy === "approve" ? "처리 중…" : "컨펌"}</button>
          )}
        </div>
      )}
      {!confirmOne && (confirmReset ? (
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button onClick={() => setConfirmReset(false)} style={ghostBtn}>취소</button>
          <button onClick={resetFeedback} disabled={busy !== null} style={dangerBtn}>네, 초기화 (미입력으로)</button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmReset(true)} disabled={disabled || busy !== null} style={{ border: "none", background: "transparent", color: "#b9929a", fontSize: 11.5, fontWeight: 600, cursor: "pointer", padding: "9px 0 0", width: "100%" }}>
          이 피드백 초기화 (강사 다시 작성)
        </button>
      ))}
    </div>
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
  const [track, setTrack] = useState<"junior" | "demo" | "athlete" | null>(row.track);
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

  const trk = (t: "junior" | "demo" | "athlete", label: string) => (
    <button
      type="button"
      onClick={() => setTrack(t)}
      style={{
        flex: 1,
        border: `1px solid ${track === t ? "#0D9488" : "#E9E3D7"}`,
        background: track === t ? "#D6F0EC" : "#fff",
        color: track === t ? "#0A6F66" : muted,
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
      <div style={{ fontSize: 12, fontWeight: 700, color: muted, margin: "2px 0 8px" }}>클럽</div>
      <div style={{ display: "flex", gap: 6 }}>
        {trk("junior", "주니어")}
        {trk("demo", "시범단")}
        {trk("athlete", "선수단")}
      </div>
      <div style={editRow}><span>급수</span><MiniStep value={level} onChange={setLevel} min={1} max={10} /></div>
      <div style={editRow}><span>나이</span><MiniStep value={age} onChange={setAge} min={1} max={99} /></div>
      <div style={{ fontSize: 11, color: muted, margin: "8px 0 10px", lineHeight: 1.5 }}>
급수는 매일 시트 동기화로 덮어써요. 영구 수정은 시트에서.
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
    <div style={{ display: "flex", alignItems: "center", gap: 3, background: "#F4F0E8", borderRadius: 11, padding: 4 }}>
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
        background: tone === "good" ? "#D6F0EC" : "#EDE8DD",
        color: tone === "good" ? "#0D9488" : "#8f8a79",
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
        background: "#0D9488",
        marginLeft: 6,
      }}
      title="오늘 출석"
    />
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p style={{ color: muted, fontSize: 13, margin: "4px 0" }}>{children}</p>;
}
function trackLabel(t: "junior" | "demo" | "athlete" | null) {
  return t === "junior" ? "주니어 클럽" : t === "demo" ? "시범단 클럽" : t === "athlete" ? "선수단 클럽" : "클럽?";
}

const muted = "#8f8a79";
const miniBtn: React.CSSProperties = { width: 34, height: 34, border: "none", borderRadius: 8, background: "#fff", fontSize: 18, fontWeight: 600, cursor: "pointer", boxShadow: "0 1px 2px rgba(0,0,0,.06)" };
const editPanel: React.CSSProperties = { background: "#F4F0E8", border: "1px solid #E9E3D7", borderRadius: 12, padding: "12px 13px", margin: "2px 0 8px" };
const editRow: React.CSSProperties = { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, fontSize: 13.5, fontWeight: 600 };
function gradeBtn(warn: boolean): React.CSSProperties {
  return { border: `1px solid ${warn ? "#E8A33D" : "#E9E3D7"}`, background: warn ? "#FBEEDF" : "#fff", color: warn ? "#B0710A" : "#8f8a79", borderRadius: 99, padding: "5px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" };
}
const page: React.CSSProperties = {
  minHeight: "100dvh",
  background: "#F7F5F0",
  padding: "20px 14px 60px",
  fontFamily: "-apple-system, 'Apple SD Gothic Neo', system-ui, sans-serif",
  color: "#1c2a23",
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
  background: "#EDE8DD",
  borderRadius: 99,
  marginTop: 12,
  overflow: "hidden",
};
const barFill: React.CSSProperties = {
  display: "block",
  height: "100%",
  background: "#0D9488",
  borderRadius: 99,
};
const rowItem: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "9px 4px",
  borderTop: "1px solid #E9E3D7",
  cursor: "pointer",
};
const primaryBtn: React.CSSProperties = {
  width: "100%",
  border: "none",
  background: "#0D9488",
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
  background: "#0D9488",
  color: "#fff",
  fontSize: 14,
  fontWeight: 700,
  padding: "11px",
  borderRadius: 11,
  cursor: "pointer",
};
const ghostBtn: React.CSSProperties = {
  flex: 1,
  border: "1px solid #E9E3D7",
  background: "#fff",
  color: "#1c2a23",
  fontSize: 14,
  fontWeight: 700,
  padding: "11px",
  borderRadius: 11,
  cursor: "pointer",
};
const chip: React.CSSProperties = {
  border: "1px solid #E9E3D7",
  background: "#fff",
  color: "#1c2a23",
  borderRadius: 99,
  padding: "8px 13px",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};
const select: React.CSSProperties = {
  flex: 1,
  border: "1px solid #E9E3D7",
  borderRadius: 11,
  padding: "10px 12px",
  fontSize: 14,
  background: "#fff",
};
const ta: React.CSSProperties = {
  width: "100%",
  marginTop: 10,
  border: "1px solid #E9E3D7",
  background: "#F7F5F0",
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
  border: "1px solid #EDE8DD",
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
  borderBottom: "1px solid #E9E3D7",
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
const chipRow: React.CSSProperties = {
  display: "flex",
  gap: 6,
  flexWrap: "wrap",
  marginTop: 10,
};
const chipBase: React.CSSProperties = {
  border: "1px solid #E9E3D7",
  borderRadius: 99,
  padding: "5px 11px",
  fontSize: 12.5,
  fontWeight: 700,
  cursor: "pointer",
};
const chipOff: React.CSSProperties = { ...chipBase, background: "#fff", color: muted };
const chipOn: React.CSSProperties = { ...chipBase, background: "#0D9488", color: "#fff", borderColor: "#0D9488" };
const selRow: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  fontSize: 12.5,
  fontWeight: 600,
  color: "#1c2a23",
  margin: "10px 0 2px",
};
const groupHd: React.CSSProperties = {
  fontSize: 11.5,
  fontWeight: 800,
  color: muted,
  letterSpacing: "0.03em",
  margin: "14px 0 6px",
};
const listCol: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
};
const qRow: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 9,
  border: "1px solid #EDE8DD",
  borderRadius: 10,
  padding: "9px 11px",
  background: "#fff",
};
const qBody: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  border: "none",
  background: "transparent",
  textAlign: "left",
  cursor: "pointer",
  padding: 0,
  display: "flex",
  flexDirection: "column",
  gap: 2,
};
const qPreview: React.CSSProperties = {
  fontSize: 11.5,
  color: muted,
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  maxWidth: "100%",
};
const qRowExp: React.CSSProperties = {
  border: "1px solid #0D9488",
  borderRadius: 12,
  padding: "12px 13px 14px",
  background: "#fff",
};
