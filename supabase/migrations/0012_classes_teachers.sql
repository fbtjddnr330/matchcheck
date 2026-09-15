-- 반(클래스)/강사 관리를 위한 테이블.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

create table if not exists teachers (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists classes (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  name text not null,
  teacher_id uuid references teachers(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists teachers_academy_id_idx on teachers (academy_id);
create index if not exists classes_academy_id_idx on classes (academy_id);

alter table students
  add column if not exists class_id uuid references classes(id) on delete set null;
