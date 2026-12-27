-- 월별 피드백: 아이 이야기(컨디션/일화) + 수업 내용 두 칸으로 분리 저장.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요. (0022 이후)
-- ⚠️ 운영 반영 전 백업: npm run backup

alter table feedback_cycles
  add column if not exists child_note text,   -- 아이 이야기 (컨디션·기분·한 말·일화)
  add column if not exists lesson_note text;  -- 수업 내용 (뭘 했고·좋았던 점·더 볼 점)

-- 기존 teacher_note 는 레거시로 둠(건드리지 않음).
