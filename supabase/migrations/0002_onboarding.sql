-- 학원 셀프 온보딩 + 운영자 모니터링을 위한 스키마 추가.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table academies
  add column if not exists owner_user_id uuid references auth.users(id),
  add column if not exists owner_email text,
  add column if not exists contact_phone text,
  add column if not exists student_count int;

alter table students
  add column if not exists phone_full text;

-- 방문/가입 퍼널 트래킹. UI에는 노출하지 않고 운영자 모니터링 콘솔에서만 조회.
create table if not exists events (
  id bigint generated always as identity primary key,
  type text not null check (type in ('landing_visit', 'signup_started', 'signup_completed')),
  academy_id uuid references academies(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists events_type_created_at_idx on events (type, created_at);
