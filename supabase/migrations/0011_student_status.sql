-- 원생 삭제를 하드 삭제 대신 상태값으로 전환하기 위한 컬럼.
-- 재원(active)/휴원(paused)/퇴원(withdrawn) 상태를 남겨야 월별 인원 추이·이탈 분석이 가능해진다.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table students
  add column if not exists status text not null default 'active'
    check (status in ('active', 'paused', 'withdrawn'));

alter table students
  add column if not exists status_changed_at timestamptz;
