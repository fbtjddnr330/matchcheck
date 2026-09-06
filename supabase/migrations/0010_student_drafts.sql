-- AI 피드백 작성 중인 메모/초안을 학생별로 자동 저장하기 위한 컬럼.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table students
  add column if not exists draft_template text,
  add column if not exists draft_keyword text,
  add column if not exists draft_message text;
