-- 반을 원장님이 원하는 순서로 직접 재배치할 수 있도록 정렬 컬럼 추가.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

alter table classes add column if not exists sort_order int not null default 0;

-- 기존 반들은 요일·시간 순으로 초기 정렬값을 부여 (엘리트A반처럼 패턴이 없는 이름은 뒤로)
with ordered as (
  select
    id,
    row_number() over (
      order by
        case substring(name from '^([월화수목금토일])요일')
          when '월' then 0 when '화' then 1 when '수' then 2
          when '목' then 3 when '금' then 4 when '토' then 5
          when '일' then 6 else 99 end,
        coalesce((regexp_match(name, '(\d+)시'))[1]::int, 0),
        name
    ) as rn
  from classes
)
update classes c
set sort_order = ordered.rn
from ordered
where c.id = ordered.id;
