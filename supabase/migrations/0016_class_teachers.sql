-- 한 반에 여러 강사가 배정될 수 있도록 1:N 컬럼을 M:N 조인 테이블로 전환.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

create table if not exists class_teachers (
  class_id uuid not null references classes(id) on delete cascade,
  teacher_id uuid not null references teachers(id) on delete cascade,
  primary key (class_id, teacher_id)
);

insert into class_teachers (class_id, teacher_id)
select id, teacher_id from classes where teacher_id is not null
on conflict do nothing;

alter table classes drop column if exists teacher_id;
