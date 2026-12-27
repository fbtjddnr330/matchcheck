import { redirect } from "next/navigation";
import Image from "next/image";
import { supabaseServer } from "@/lib/supabase-server";
import { Card, CardContent } from "@/components/ui/card";
import GoogleLoginButton from "./google-login-button";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin");
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-muted/30 p-6">
      <div className="mb-8 flex flex-col items-center text-center">
        <Image
          src="/logo.jpg"
          alt="매치케어"
          width={48}
          height={48}
          className="mb-4 size-12 rounded-2xl object-cover"
        />
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          매치케어
        </h1>
        <p className="mt-2 max-w-xs text-sm text-muted-foreground">
          원생 명단만 올리면 태블릿 하나로 바로 출결 체크인을 시작할 수
          있어요.
        </p>
      </div>

      <Card className="w-full max-w-sm">
        <CardContent className="flex flex-col gap-4 pt-2">
          <GoogleLoginButton />
          <p className="text-center text-xs text-muted-foreground">
            구글 계정으로 30초 만에 시작할 수 있어요
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
