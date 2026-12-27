-- 강사 카카오 로그인 연결용. 강사가 카카오 로그인 후 자기 이름을 선택하면 kakao_id 가 묶임.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요. (0023 이후)

alter table teachers
  add column if not exists kakao_id text;

create unique index if not exists teachers_kakao_id_uq
  on teachers (academy_id, kakao_id) where kakao_id is not null;
