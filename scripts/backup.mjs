// 무료 플랜엔 자동 백업이 없어서, 전체 데이터를 주기적으로 로컬에 스냅샷 떠두는 스크립트.
// 실행: npm run backup
// 산출물: backups/backup-<시각>.json (git에는 안 올라감 — 학생 이름/전화번호 포함)

import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { mkdirSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(__dirname, "..", ".env.local") });

const TABLES = [
  "academies",
  "academy_members",
  "teachers",
  "classes",
  "class_teachers",
  "students",
  "student_classes",
  "checkins",
  "academy_field_defs",
  "student_notes",
  "absences",
  "ai_feedback_events",
  "events",
];

async function main() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY
  );

  const snapshot = {};
  const counts = [];

  for (const table of TABLES) {
    const { data, error } = await supabase.from(table).select("*");
    if (error) {
      console.error(`✗ ${table}: ${error.message}`);
      process.exitCode = 1;
      continue;
    }
    snapshot[table] = data;
    counts.push(`${table}: ${data.length}건`);
  }

  const backupDir = path.join(__dirname, "..", "backups");
  mkdirSync(backupDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(backupDir, `backup-${timestamp}.json`);
  writeFileSync(outPath, JSON.stringify(snapshot, null, 2));

  console.log(`백업 완료 → ${outPath}`);
  console.log(counts.join(" · "));
}

main();
