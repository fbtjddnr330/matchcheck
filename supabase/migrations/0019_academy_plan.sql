-- 나중에 유료화할 때 급하게 마이그레이션하지 않도록, 플랜 구분 컬럼을 미리 만들어둔다.
-- 지금은 전부 'free'이고 아무 코드도 이 값을 강제하지 않는다 (seam만 깔아두는 단계).
-- 체크인 데이터가 쌓일수록 조회가 느려지지 않도록 인덱스도 같이 정리.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table academies add column if not exists plan text not null default 'free';

create index if not exists checkins_academy_id_idx on checkins (academy_id);
create index if not exists checkins_student_id_checked_in_at_idx on checkins (student_id, checked_in_at);
create index if not exists checkins_academy_id_checked_in_at_idx on checkins (academy_id, checked_in_at);
