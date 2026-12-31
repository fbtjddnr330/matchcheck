-- 학원별 '결제관리' 구글시트 연결. 채팅에서 결제 조회/기록(append)할 때 쓴다.
-- 멀티테넌트 안전: 이 값이 설정된 학원만 결제 시트에 접근한다(없으면 결제 기능 비활성).
-- 시트는 서비스계정 이메일(GOOGLE_SERVICE_ACCOUNT_EMAIL)에 '편집자'로 공유되어 있어야 한다.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table academies
  add column if not exists payment_sheet_url text,
  add column if not exists payment_sheet_tab text;

-- 반포(dogfooding) 연결 예시 — 학원명 조건은 실제 값에 맞게 바꿔 실행:
-- update academies
--   set payment_sheet_url = 'https://docs.google.com/spreadsheets/d/1xB9vae6cVYNgeANCUtV0VP2t3vHhc4UrK5scac3Elfk/edit',
--       payment_sheet_tab = '시트1'
--   where name like '%반포%';
