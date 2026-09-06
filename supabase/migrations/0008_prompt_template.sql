-- 학원별 AI 피드백 커스텀 프롬프트/예시, 발송 메모 이력을 저장하기 위한 컬럼.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table academies
  add column if not exists prompt_template text,
  add column if not exists example_messages text;

alter table ai_feedback_events
  add column if not exists keyword text;
