import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase-server";
import { formatPhone } from "@/lib/phone";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const OPERATOR_EMAIL = "fbtjddnr330@gmail.com";

const CHECKIN_MODE_LABEL: Record<string, string> = {
  phone_last4: "전화번호 뒷자리",
  chosung: "이름 초성",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("ko-KR", {
    year: "2-digit",
    month: "numeric",
    day: "numeric",
  });
}

export const metadata = { title: "운영 현황" };

export default async function ConsolePage() {
  const auth = await supabaseServer();
  const {
    data: { user },
  } = await auth.auth.getUser();

  if (!user || user.email !== OPERATOR_EMAIL) {
    redirect("/");
  }

  const supabase = supabaseAdmin();

  const [{ data: academies }, { data: students }, { data: checkins }] =
    await Promise.all([
      supabase
        .from("academies")
        .select(
          "id, name, contact_phone, checkin_mode, notifications_enabled, created_at"
        )
        .order("created_at", { ascending: false }),
      supabase.from("students").select("academy_id"),
      supabase
        .from("checkins")
        .select("academy_id, checked_in_at")
        .order("checked_in_at", { ascending: false }),
    ]);

  const studentCounts = new Map<string, number>();
  for (const s of students ?? []) {
    studentCounts.set(s.academy_id, (studentCounts.get(s.academy_id) ?? 0) + 1);
  }

  const checkinStats = new Map<string, { count: number; lastAt: string }>();
  for (const c of checkins ?? []) {
    const existing = checkinStats.get(c.academy_id);
    if (!existing) {
      checkinStats.set(c.academy_id, { count: 1, lastAt: c.checked_in_at });
    } else {
      existing.count += 1;
    }
  }

  const rows = (academies ?? []).map((a) => ({
    ...a,
    studentCount: studentCounts.get(a.id) ?? 0,
    checkinCount: checkinStats.get(a.id)?.count ?? 0,
    lastCheckinAt: checkinStats.get(a.id)?.lastAt ?? null,
  }));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 bg-muted/30 p-6">
      <div>
        <h1 className="text-lg font-bold text-foreground">운영 콘솔</h1>
        <p className="text-xs text-muted-foreground">
          가입한 학원 {rows.length}곳
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">학원 목록</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>학원</TableHead>
                  <TableHead>연락처</TableHead>
                  <TableHead>체크인 방식</TableHead>
                  <TableHead className="text-right">원생 수</TableHead>
                  <TableHead className="text-right">누적 체크인</TableHead>
                  <TableHead>최근 체크인</TableHead>
                  <TableHead>알림톡</TableHead>
                  <TableHead>가입일</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-8 text-center text-sm text-muted-foreground"
                    >
                      아직 가입한 학원이 없어요
                    </TableCell>
                  </TableRow>
                )}
                {rows.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">{a.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {a.contact_phone ? formatPhone(a.contact_phone) : "-"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {CHECKIN_MODE_LABEL[a.checkin_mode] ?? a.checkin_mode}
                    </TableCell>
                    <TableCell className="text-right">
                      {a.studentCount}
                    </TableCell>
                    <TableCell className="text-right">
                      {a.checkinCount}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {a.lastCheckinAt ? formatDate(a.lastCheckinAt) : "없음"}
                    </TableCell>
                    <TableCell>
                      {a.notifications_enabled ? (
                        <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                          켜짐
                        </Badge>
                      ) : (
                        <Badge variant="secondary">꺼짐</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(a.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
