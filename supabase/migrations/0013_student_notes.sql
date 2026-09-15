-- 학생별 상담/인수인계 이력. 원장·부원장이 공유해서 보는 타임라인.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

create table if not exists student_notes (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  category text not null default 'internal' check (category in ('internal', 'parent')),
  author_email text,
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists student_notes_student_id_idx
  on student_notes (student_id, created_at desc);
