"use client";

import { useState } from "react";

const CHIPS = ["가은이 보강 언제?", "민준이 급수 9급으로", "이탈 조짐 누구?", "이번 달 매출"];

// 채팅 두뇌는 아직 미연결(다음 단계). 지금은 UI 셸 + 안내만.
export default function HomeChat() {
  const [v, setV] = useState("");
  const [note, setNote] = useState(false);

  return (
    <section
      className="relative overflow-hidden rounded-3xl p-6 text-white shadow-xl"
      style={{ background: "linear-gradient(135deg,#08C560,#02A149)", boxShadow: "0 16px 34px -18px rgba(3,178,84,.55)" }}
    >
      <div className="absolute -right-10 -top-14 h-52 w-52 rounded-full bg-white/10" />
      <div className="relative text-2xl font-extrabold tracking-tight">무엇이든 물어보세요 💬</div>
      <div className="relative mt-1.5 text-sm text-white/95">출결·급수·보강·학부모 응대까지, 말로 다 돼요</div>

      <form
        onSubmit={(e) => { e.preventDefault(); setNote(true); }}
        className="relative mt-4 flex items-center gap-3 rounded-2xl bg-white p-3 pl-4"
        style={{ boxShadow: "0 8px 18px -10px rgba(0,40,20,.4)" }}
      >
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="예) 오늘 수요일 몇 명 왔어?"
          className="flex-1 bg-transparent text-[15px] text-[#161C24] outline-none placeholder:text-[#9AA3AC]"
          style={{ fontSize: 16 }}
        />
        <button type="submit" aria-label="보내기" className="grid h-9 w-9 flex-none place-items-center rounded-full text-lg text-white" style={{ background: "#03B254" }}>↑</button>
      </form>

      <div className="relative mt-3 flex flex-wrap gap-2">
        {CHIPS.map((c) => (
          <button key={c} type="button" onClick={() => { setV(c); setNote(true); }} className="rounded-full bg-white/20 px-3 py-1.5 text-[12.5px] font-bold text-white">
            {c}
          </button>
        ))}
      </div>

      {note && (
        <div className="relative mt-3 rounded-xl bg-white/15 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-white">
          채팅 두뇌는 <b>다음 단계</b>예요 — 지금은 아래 메뉴로 쓰시면 돼요. (만들면 여기에 바로 답이 떠요)
        </div>
      )}
    </section>
  );
}
