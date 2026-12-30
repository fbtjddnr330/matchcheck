"use client";

import { useState } from "react";

// 채팅 두뇌는 아직 미연결(다음 단계). 지금은 큰 입력창 셸 + 안내만.
export default function HomeChat() {
  const [v, setV] = useState("");
  const [note, setNote] = useState(false);

  return (
    <div className="w-full">
      <form
        onSubmit={(e) => { e.preventDefault(); setNote(true); }}
        className="flex items-center gap-3 rounded-2xl border-[1.5px] bg-white p-4 pl-5"
        style={{ borderColor: "#03B254", boxShadow: "0 14px 34px -16px rgba(3,178,84,.4)" }}
      >
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          placeholder="무엇이든 물어보세요 — 예) 오늘 수요일 몇 명 왔어?"
          className="flex-1 bg-transparent text-[#161C24] outline-none placeholder:text-[#9AA3AC]"
          style={{ fontSize: 16 }}
        />
        <button type="submit" aria-label="보내기" className="grid h-10 w-10 flex-none place-items-center rounded-full text-lg text-white" style={{ background: "#03B254" }}>↑</button>
      </form>
      {note && (
        <div className="mt-3 rounded-xl px-4 py-3 text-[13px] leading-relaxed" style={{ background: "#E7F7EE", color: "#0A8C47" }}>
          채팅 두뇌는 <b>다음 단계</b>예요 — 지금은 아래 카드·메뉴로 쓰시면 돼요. (만들면 여기에 바로 답이 떠요)
        </div>
      )}
    </div>
  );
}
