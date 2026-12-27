-- 점프파이어 급수표 → level_skills 시딩.
-- 출처: ~/Desktop/점프파이어/급수표/급수표_전사.md  (특수표기 전사오류 있으면 먼저 수정)
-- 사용법: 'YOUR_ACADEMY_SLUG' 를 실제 학원 slug 로 바꾼 뒤 Supabase SQL Editor 에서 실행.
-- pass_threshold: 주니어 10·9급 = 2, 그 외 전부 1.

with a as (select id from academies where slug = 'YOUR_ACADEMY_SLUG')
insert into level_skills (academy_id, track, level, slot, skill_name, pass_threshold)
select a.id, v.track, v.level, v.slot, v.skill_name, v.pass_threshold
from a, (values
  -- 주니어 클럽
  ('junior', 10, 1, '양발 모아 뛰기', 2), ('junior', 10, 2, '스윙', 2), ('junior', 10, 3, '좌우 이동 뛰기', 2), ('junior', 10, 4, '앞뒤 이동 뛰기', 2),
  ('junior', 9, 1, '되돌리기', 2), ('junior', 9, 2, '보바위 뛰기', 2), ('junior', 9, 3, '가위바위보 뛰기', 2), ('junior', 9, 4, '지그재그 뛰기', 2),
  ('junior', 8, 1, '번갈아 뛰기', 1), ('junior', 8, 2, '앞 흔들어 뛰기', 1), ('junior', 8, 3, '한발 십자 뛰기', 1), ('junior', 8, 4, 'C.O.O.O', 1),
  ('junior', 7, 1, '팔에 감기 4박자', 1), ('junior', 7, 2, '옆 흔들어 뛰기', 1), ('junior', 7, 3, '더블스윙 + 되돌리기', 1), ('junior', 7, 4, 'C.C.C.O', 1),
  ('junior', 6, 1, '스윙 스윙 활시위', 1), ('junior', 6, 2, '앞/뒤들어 모아 뛰기(8박자씩)', 1), ('junior', 6, 3, 'S.O', 1), ('junior', 6, 4, '되돌려 뛰기', 1),
  ('junior', 5, 1, '2도약 방향전환', 1), ('junior', 5, 2, '앞/뒤들어 교차 뛰기(8박자씩)', 1), ('junior', 5, 3, 'S.C', 1), ('junior', 5, 4, '1도약 4번 + E.B랩', 1),
  ('junior', 4, 1, '1도약 4번 + 텍사스턴', 1), ('junior', 4, 2, 'O.O.D.C', 1), ('junior', 4, 3, '1도약 4번 + A.S.O.O', 1), ('junior', 4, 4, '방향전환 E.B랩', 1),
  ('junior', 3, 1, '1도약 4번 + 방향전환', 1), ('junior', 3, 2, 'E.B.O.O', 1), ('junior', 3, 3, '1도약 4번 + C.L.O.O', 1), ('junior', 3, 4, '뒤 되돌리기', 1),
  ('junior', 2, 1, 'C.O.C.C  E.B.O.O', 1), ('junior', 2, 2, 'E.B.S.C', 1), ('junior', 2, 3, '1도약 2번 + 이중 2번', 1), ('junior', 2, 4, '십자매 뛰기', 1),
  ('junior', 1, 1, 'E.B.O.O  T.S.O.O', 1), ('junior', 1, 2, '1도약 2번 + Caboose + 그네뛰기', 1), ('junior', 1, 3, '1도약 2번 + co cc', 1), ('junior', 1, 4, '뒤 되돌려 뛰기', 1),
  -- 시범단 클럽 (전부 threshold 1)
  ('demo', 10, 1, '1도약 4번 + 언더레그 스윙', 1), ('demo', 10, 2, '1도약 4번 + 원핸드 토드', 1), ('demo', 10, 3, '1도약 4번 + 토드', 1), ('demo', 10, 4, '1도약 3번 + 열십자매 뛰기', 1),
  ('demo', 9, 1, '1도약 4번 + 토드 레그랩', 1), ('demo', 9, 2, '1도약 4번 + 크루거 스윙', 1), ('demo', 9, 3, '1도약 4번 + 크루거 크로스', 1), ('demo', 9, 4, '1도약 4번 + so 양쪽', 1),
  ('demo', 8, 1, '1도약 4번 + 매드독', 1), ('demo', 8, 2, '1도약 4번 + 토드 크루거', 1), ('demo', 8, 3, '1도약 4번 + 위브', 1), ('demo', 8, 4, '1도약 4번 + sc 양쪽', 1),
  ('demo', 7, 1, '1도약 2번 + 180도 턴', 1), ('demo', 7, 2, '1도약 4번 + 인벌스 토드', 1), ('demo', 7, 3, '1도약 4번 + 메간', 1), ('demo', 7, 4, '1도약 4번 + 2중 3중', 1),
  ('demo', 6, 1, '1도약 4번 + 토드 리턴', 1), ('demo', 6, 2, '1도약 4번 + 엘리펀트 토드', 1), ('demo', 6, 3, '1도약 4번 + T 토드', 1), ('demo', 6, 4, 'oo co cc oc cc co oo ooo', 1),
  ('demo', 5, 1, '1도약 4번 + 스윙 플로터', 1), ('demo', 5, 2, '1도약 4번 + KN', 1), ('demo', 5, 3, '1도약 4번 + T 인벌스 토드', 1), ('demo', 5, 4, '1도약 4번 + soo', 1),
  ('demo', 4, 1, '1도약 4번 + 크로스 플로터 C.O', 1), ('demo', 4, 2, '1도약 4번 + EB 토드', 1), ('demo', 4, 3, '1도약 4번 + TS switch', 1), ('demo', 4, 4, '1도약 4번 + sco', 1),
  ('demo', 3, 1, '1도약 4번 + 인벌스 크루거 크로스', 1), ('demo', 3, 2, '1도약 4번 + EB TS', 1), ('demo', 3, 3, '1도약 4번 + AS switch', 1), ('demo', 3, 4, '1도약 4번 + scc', 1),
  ('demo', 2, 1, '1도약 4번 + 릴리즈', 1), ('demo', 2, 2, '1도약 4번 + 릴리즈 CO', 1), ('demo', 2, 3, '1도약 4번 + CL switch', 1), ('demo', 2, 4, '1도약 4번 + soc', 1),
  ('demo', 1, 1, '1도약 4번 + 페이크 푸시업', 1), ('demo', 1, 2, '1도약 4번 크루거 오픈', 1), ('demo', 1, 3, '1도약 4번 + 토드토드', 1), ('demo', 1, 4, '1도약 4번 + oo 토드 이중', 1)
) as v(track, level, slot, skill_name, pass_threshold)
on conflict (academy_id, track, level, slot)
  do update set skill_name = excluded.skill_name, pass_threshold = excluded.pass_threshold;
