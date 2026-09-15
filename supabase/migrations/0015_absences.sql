-- 결석 기록(사유, 보강 예정일/완료 체크). checkins는 실제 체크인한 건만 쌓이므로
-- 결석은 별도 테이블로 관리한다.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

create table if not exists absences (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  date date not null,
  reason text,
  makeup_date date,
  makeup_completed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (student_id, date)
);

create index if not exists absences_academy_id_idx on absences (academy_id, date desc);
