-- 한 학생이 여러 반에 속할 수 있도록 1:N 컬럼을 M:N 조인 테이블로 전환.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.

create table if not exists student_classes (
  student_id uuid not null references students(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  primary key (student_id, class_id)
);

insert into student_classes (student_id, class_id)
select id, class_id from students where class_id is not null
on conflict do nothing;

alter table students drop column if exists class_id;
