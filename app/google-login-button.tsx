"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { supabaseBrowser } from "@/lib/supabase-browser";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-4">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20.4H24v7.2h11.3c-1.6 4.6-6 8-11.3 8-6.9 0-12.4-5.6-12.4-12.4S17.1 10.8 24 10.8c3.2 0 6 1.2 8.2 3.1l5.4-5.4C34.6 5.3 29.6 3.2 24 3.2 12.6 3.2 3.2 12.6 3.2 24S12.6 44.8 24 44.8c11.4 0 20.3-8.3 20.3-20.5 0-1.3-.1-2.6-.4-3.8z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6 4.4c1.6-4 5.5-7 10.1-7 3.2 0 6 1.2 8.2 3.1l5.4-5.4C32.6 6.5 27.6 4.4 24 4.4c-7.5 0-14 4.2-17.7 10.3z"
      />
      <path
        fill="#4CAF50"
        d="M24 44.8c5.5 0 10.4-1.9 14.1-5.1l-6.5-5.5c-2 1.5-4.6 2.4-7.6 2.4-5.3 0-9.7-3.4-11.3-8.1l-6.1 4.7c3.6 6.4 10.1 11.6 17.4 11.6z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20.4H24v7.2h11.3c-.8 2.3-2.2 4.2-4.1 5.6l6.5 5.5c-.5.4 7-5.1 7-14.7 0-1.3-.1-2.6-.4-3.8z"
      />
    </svg>
  );
}

export default function GoogleLoginButton() {
  useEffect(() => {
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "landing_visit" }),
    }).catch(() => {});
  }, []);

  async function signIn() {
    const supabase = supabaseBrowser();
    const next = new URLSearchParams(location.search).get("next");
    const cb = next && next.startsWith("/")
      ? `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`
      : `${location.origin}/auth/callback`;
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: cb },
    });
  }

  return (
    <Button
      onClick={signIn}
      size="lg"
      variant="outline"
      className="h-11 w-full gap-2.5 rounded-full text-sm font-medium shadow-sm"
    >
      <GoogleIcon />
      Google로 시작하기
    </Button>
  );
}
