-- 미확인 입금 트래커(모듈3). "입금 연락 왔는데 아직 TF 확인 전"인 중간 상태를 관리.
-- 확인되면 status=confirmed로 바꾸고, 그때 결제관리 시트에 실제 기록(그건 '결제완료' 흐름).
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

create table if not exists pending_payments (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  student_name text not null,
  amount text,
  apply_month text,
  note text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'canceled')),
  reported_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create index if not exists pending_payments_academy_idx
  on pending_payments (academy_id, status, reported_at desc);
