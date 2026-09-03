-- 학원별 키오스크 체크인 방식 선택 (전화번호 뒷자리 / 이름 초성).
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table academies
  add column if not exists checkin_mode text not null default 'phone_last4'
    check (checkin_mode in ('phone_last4', 'chosung'));
