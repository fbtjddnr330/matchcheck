-- 체크인별 알림톡 발송 성공/실패 여부를 오늘 출석 현황 화면에 표시하기 위한 컬럼.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table checkins
  add column if not exists notification_status text
    check (notification_status in ('sent', 'failed')),
  add column if not exists notification_error text;
