-- AI 피드백 인사이트 카드의 무시/발송 상태를 저장하는 테이블.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

create table if not exists ai_feedback_events (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  insight_type text not null,
  insight_key text not null,
  status text not null default 'dismissed'
    check (status in ('dismissed', 'sent')),
  message_sent text,
  created_at timestamptz not null default now()
);

create index if not exists ai_feedback_events_lookup_idx
  on ai_feedback_events(academy_id, student_id, insight_type, insight_key);
