-- 매치케어 알림톡을 여러 학원이 공유할 때, 학원별로 다른 맺음말을 쓸 수 있도록 미리 준비.
-- 승인된 템플릿에 맺음말 변수가 생기기 전까지는 코드에서 사용하지 않음.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table academies
  add column if not exists notification_tagline text;
