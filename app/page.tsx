import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase-server";
import GoogleLoginButton from "./google-login-button";

export default async function Home() {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/admin");
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-[#0b0f1a] p-6 text-center">
      <h1 className="mb-3 text-3xl font-bold text-white">매치체크</h1>
      <p className="mb-10 max-w-sm text-sm text-white/50">
        원생 명단만 올리면 태블릿 하나로 바로 출결 체크인을 시작할 수 있어요.
      </p>
      <GoogleLoginButton />
    </div>
  );
}
