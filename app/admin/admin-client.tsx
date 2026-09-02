"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

type Student = { id: string; name: string; phone_last4: string };
type Checkin = { checkedInAt: string; studentName: string };
type StudentHistory = {
  total: number;
  monthly: { month: string; count: number }[];
  checkedInAt: string[];
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMonth(month: string) {
  const [, m] = month.split("-");
  return `${Number(m)}월`;
}

export default function AdminClient({
  academy,
  students,
  checkins,
}: {
  academy: { id: string; slug: string; name: string };
  students: Student[];
  checkins: Checkin[];
}) {
  const router = useRouter();
  const [list, setList] = useState(students);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, StudentHistory>>({});
  const [historyLoading, setHistoryLoading] = useState<string | null>(null);

  const filteredList = query.trim()
    ? list.filter((s) => s.name.includes(query.trim()))
    : list;

  const kioskUrl =
    typeof window !== "undefined"
      ? `${location.origin}/kiosk/${academy.slug}`
      : `/kiosk/${academy.slug}`;

  async function logout() {
    const supabase = supabaseBrowser();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  async function copyLink() {
    await navigator.clipboard.writeText(kioskUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function addStudent() {
    if (!name.trim() || phone.replace(/\D/g, "").length < 4) return;
    const res = await fetch("/api/admin/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone }),
    });
    const data = await res.json();
    if (data.status === "ok") {
      const digits = phone.replace(/\D/g, "");
      setList((prev) =>
        [...prev, { id: crypto.randomUUID(), name: name.trim(), phone_last4: digits.slice(-4) }].sort(
          (a, b) => a.name.localeCompare(b.name)
        )
      );
      setName("");
      setPhone("");
      router.refresh();
    }
  }

  async function removeStudent(id: string) {
    setList((prev) => prev.filter((s) => s.id !== id));
    await fetch(`/api/admin/students/${id}`, { method: "DELETE" });
  }

  async function toggleHistory(id: string) {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    if (history[id]) return;
    setHistoryLoading(id);
    try {
      const res = await fetch(`/api/admin/students/${id}/checkins`);
      const data = await res.json();
      if (data.status === "ok") {
        setHistory((prev) => ({
          ...prev,
          [id]: {
            total: data.total,
            monthly: data.monthly,
            checkedInAt: data.checkedInAt,
          },
        }));
      }
    } finally {
      setHistoryLoading(null);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 bg-[#0b0f1a] p-6 text-white">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{academy.name}</h1>
        <button onClick={logout} className="text-sm text-white/40">
          로그아웃
        </button>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <p className="mb-2 text-sm text-white/50">체크인 키오스크 링크</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 truncate rounded-lg bg-black/30 px-3 py-2 text-sm">
            {kioskUrl}
          </code>
          <button
            onClick={copyLink}
            className="shrink-0 rounded-lg bg-white px-3 py-2 text-sm font-medium text-black"
          >
            {copied ? "복사됨" : "복사"}
          </button>
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-white/70">
          원생 명단 ({list.length}명)
        </h2>
        <div className="mb-3 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="이름"
            className="h-10 flex-1 rounded-lg border border-white/10 bg-white/[0.06] px-3 text-sm"
          />
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="전화번호"
            className="h-10 w-32 rounded-lg border border-white/10 bg-white/[0.06] px-3 text-sm"
          />
          <button
            onClick={addStudent}
            className="h-10 shrink-0 rounded-lg bg-white/10 px-3 text-sm font-medium"
          >
            추가
          </button>
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="이름으로 검색"
          className="mb-3 h-10 w-full rounded-lg border border-white/10 bg-white/[0.06] px-3 text-sm"
        />
        <div className="flex flex-col divide-y divide-white/5 rounded-2xl border border-white/10 bg-white/[0.02]">
          {filteredList.length === 0 && (
            <p className="p-4 text-sm text-white/30">
              {query.trim() ? "일치하는 원생이 없어요" : "등록된 원생이 없어요"}
            </p>
          )}
          {filteredList.map((s) => (
            <div key={s.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => toggleHistory(s.id)}
                onKeyDown={(e) => e.key === "Enter" && toggleHistory(s.id)}
                className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left"
              >
                <span className="text-sm">{s.name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-white/40">
                    ···{s.phone_last4}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeStudent(s.id);
                    }}
                    className="text-xs text-white/30"
                  >
                    삭제
                  </button>
                </div>
              </div>

              {expandedId === s.id && (
                <div className="border-t border-white/5 bg-black/20 px-4 py-3">
                  {historyLoading === s.id && (
                    <p className="text-xs text-white/30">불러오는 중...</p>
                  )}
                  {history[s.id] && (
                    <>
                      <p className="mb-2 text-xs text-white/50">
                        총 {history[s.id].total}회 체크인
                      </p>
                      {history[s.id].monthly.length > 0 && (
                        <div className="mb-3 flex flex-wrap gap-2">
                          {history[s.id].monthly.map((m) => (
                            <span
                              key={m.month}
                              className="rounded-full bg-white/10 px-2 py-1 text-xs text-white/60"
                            >
                              {formatMonth(m.month)} {m.count}회
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="max-h-48 overflow-y-auto">
                        {history[s.id].checkedInAt.length === 0 && (
                          <p className="text-xs text-white/30">
                            체크인 기록이 없어요
                          </p>
                        )}
                        {history[s.id].checkedInAt.map((t, i) => (
                          <p key={i} className="py-0.5 text-xs text-white/40">
                            {formatTime(t)}
                          </p>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-white/70">
          최근 체크인
        </h2>
        <div className="flex flex-col divide-y divide-white/5 rounded-2xl border border-white/10 bg-white/[0.02]">
          {checkins.length === 0 && (
            <p className="p-4 text-sm text-white/30">아직 체크인 기록이 없어요</p>
          )}
          {checkins.map((c, i) => (
            <div key={i} className="flex items-center justify-between px-4 py-3">
              <span className="text-sm">{c.studentName}</span>
              <span className="text-sm text-white/40">
                {formatTime(c.checkedInAt)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
