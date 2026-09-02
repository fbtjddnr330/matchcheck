"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

type Student = { id: string; name: string; phone_last4: string };
type Checkin = { checkedInAt: string; studentName: string };

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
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
        <div className="flex flex-col divide-y divide-white/5 rounded-2xl border border-white/10 bg-white/[0.02]">
          {list.length === 0 && (
            <p className="p-4 text-sm text-white/30">등록된 원생이 없어요</p>
          )}
          {list.map((s) => (
            <div key={s.id} className="flex items-center justify-between px-4 py-3">
              <span className="text-sm">{s.name}</span>
              <div className="flex items-center gap-3">
                <span className="text-sm text-white/40">
                  ···{s.phone_last4}
                </span>
                <button
                  onClick={() => removeStudent(s.id)}
                  className="text-xs text-white/30"
                >
                  삭제
                </button>
              </div>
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
