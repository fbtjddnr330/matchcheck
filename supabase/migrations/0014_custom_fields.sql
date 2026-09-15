-- 학원마다 다른 원생 정보(급수, 픽업여부, 등하원 동행여부 등)를 자유롭게 정의하기 위한
-- 커스텀 필드 시스템. 필드 정의는 학원별로, 값은 students.custom_fields(JSONB)에 저장.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

create table if not exists academy_field_defs (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  key text not null,
  label text not null,
  field_type text not null check (field_type in ('text', 'select', 'checkbox')),
  options jsonb,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (academy_id, key)
);

alter table students
  add column if not exists custom_fields jsonb not null default jsonb_build_object();
