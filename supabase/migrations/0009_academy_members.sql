-- 학원 하나에 여러 관리자 계정(원장/부원장 등)을 지원하기 위한 테이블.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

create table if not exists academy_members (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  invited_at timestamptz not null default now(),
  joined_at timestamptz
);

create unique index if not exists academy_members_academy_email_idx
  on academy_members (academy_id, lower(email));

-- 기존 학원의 owner_user_id를 academy_members로 백필 (전환 후에도 기존 접근 유지)
insert into academy_members (academy_id, user_id, email, role, joined_at)
select id, owner_user_id, owner_email, 'owner', created_at
from academies
on conflict (academy_id, lower(email)) do nothing;
