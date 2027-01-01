// 원장 화면 공통 틀(세이지 스킨). 사이드바(MATCHCARE 로고+nav) + 모바일 상단/하단탭.
// 기능 없음 — 순수 레이아웃. 각 화면은 children으로 내용만 넣는다.
import Link from "next/link";

type Active = "home" | "attendance" | "feedback";

// eslint-disable-next-line @next/next/no-img-element
function Wordmark({ h }: { h: number }) {
  return <img src="/matchcare-logo.png" alt="매치케어" style={{ height: h, width: "auto", mixBlendMode: "multiply" }} />;
}

function NavItem({ href, label, on }: { href: string; label: string; on: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-xl px-3.5 py-3 text-[15px]" style={on ? { background: "#fff", color: "#0D9488", fontWeight: 800 } : { color: "#8f8a79", fontWeight: 600 }}>
      <span className="h-4 w-4 flex-none rounded-[6px] border-[2px]" style={{ borderColor: "currentColor", opacity: 0.8 }} />
      {label}
    </Link>
  );
}

function Tab({ href, label, on }: { href: string; label: string; on: boolean }) {
  return (
    <Link href={href} className="flex flex-col items-center gap-1 text-[10.5px] font-bold" style={{ color: on ? "#0D9488" : "#8f8a79" }}>
      <span className="h-5 w-5 rounded-md border-[1.8px]" style={{ borderColor: "currentColor", opacity: 0.8 }} />
      {label}
    </Link>
  );
}

export function AdminShell({
  academyName,
  active,
  center,
  children,
}: {
  academyName: string;
  active: Active;
  center?: boolean;
  children: React.ReactNode;
}) {
  const NAV: { key: Active; href: string; label: string; tab: string }[] = [
    { key: "home", href: "/admin/home", label: "홈", tab: "홈" },
    { key: "attendance", href: "/admin", label: "출결·명단", tab: "출결" },
    { key: "feedback", href: "/admin/feedback", label: "피드백 검토", tab: "피드백" },
  ];
  return (
    <div className="min-h-dvh md:flex" style={{ background: "#F7F5F0", color: "#1c2a23" }}>
      <aside className="sticky top-0 hidden h-dvh w-[252px] flex-none flex-col border-r px-4 py-6 md:flex" style={{ background: "#F1ECE2", borderColor: "#E9E3D7" }}>
        <Link href="/admin/home" className="block px-2 pb-6" aria-label="홈으로"><Wordmark h={32} /></Link>
        {NAV.map((n) => <NavItem key={n.key} href={n.href} label={n.label} on={active === n.key} />)}
        <div className="mt-auto border-t px-2 pt-3 text-[11px]" style={{ borderColor: "#E9E3D7", color: "#8f8a79" }}>
          <b className="block text-[12px]" style={{ color: "#1c2a23" }}>{academyName}</b>
          류성욱 원장
        </div>
      </aside>

      <main className="flex min-h-dvh min-w-0 flex-1 flex-col overflow-x-hidden">
        <div className="flex flex-none items-center justify-between px-5 pb-1 pt-5 md:hidden">
          <Link href="/admin/home" aria-label="홈으로"><Wordmark h={20} /></Link>
          <span className="rounded-full px-2.5 py-1 text-[10.5px] font-bold" style={{ background: "#D6F0EC", color: "#0E7C70" }}>● {academyName}</span>
        </div>
        <div
          className={
            center
              ? "mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 pb-28 pt-6 md:px-8 md:pb-16 md:pt-10"
              : "w-full flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-16 md:pt-10"
          }
        >
          {children}
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t px-2 py-2 md:hidden" style={{ background: "#F1ECE2", borderColor: "#E9E3D7" }}>
        {NAV.map((n) => <Tab key={n.key} href={n.href} label={n.tab} on={active === n.key} />)}
      </nav>
    </div>
  );
}
