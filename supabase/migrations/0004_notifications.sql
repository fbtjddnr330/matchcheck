-- 체크인 시 카카오 알림톡 발송 여부 (학원별 온/오프, 추후 유료 기능 게이팅용).
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table academies
  add column if not exists notifications_enabled boolean not null default false;
