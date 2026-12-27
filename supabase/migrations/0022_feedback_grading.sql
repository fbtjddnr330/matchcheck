-- 강사 피드백 자동화 + 급수(기술) 진도/승급 추적.
-- Supabase 대시보드 > SQL Editor 에서 실행하세요.
-- ⚠️ 운영 DB 반영 전 반드시 백업: `npm run backup`

-- 1) 급수 → 기술 매핑 (학원별 커리큘럼). track: junior(주니어클럽) / demo(시범단클럽)
--    pass_threshold = 기술당 허용 틀린 횟수 (주니어 10·9급=2, 그 외=1)
create table if not exists level_skills (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  track text not null check (track in ('junior', 'demo')),
  level int not null check (level between 1 and 10),
  slot int not null check (slot between 1 and 4),
  skill_name text not null,
  pass_threshold int not null default 1,
  created_at timestamptz not null default now(),
  unique (academy_id, track, level, slot)
);
create index if not exists level_skills_academy_idx on level_skills (academy_id, track, level);

-- 2) 강사가 입력한 기술별 "틀린 횟수" 기록 (누적 — 매 입력이 히스토리, 최신값 = 현재 상태)
--    passed = (miss_count <= pass_threshold) 를 앱에서 계산해 저장
create table if not exists skill_assessments (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  level_skill_id uuid not null references level_skills(id) on delete cascade,
  miss_count int not null,
  passed boolean not null default false,
  assessed_by uuid references teachers(id) on delete set null,
  cycle text not null,                       -- 'YYYY-MM'
  created_at timestamptz not null default now()
);
create index if not exists skill_assessments_student_idx
  on skill_assessments (student_id, level_skill_id, created_at desc);
create index if not exists skill_assessments_cycle_idx
  on skill_assessments (academy_id, cycle);

-- 3) 피드백 주기별 상태 (완료 트래킹 + 지정 + 발송). 학생 1명 × 주기(월) = 1행.
--    state: pending(미입력) -> drafted(강사 입력됨·발송대기) -> sent(발송완료)
create table if not exists feedback_cycles (
  id uuid primary key default gen_random_uuid(),
  academy_id uuid not null references academies(id) on delete cascade,
  student_id uuid not null references students(id) on delete cascade,
  cycle text not null,                       -- 'YYYY-MM'
  state text not null default 'pending' check (state in ('pending', 'drafted', 'sent')),
  assigned_teacher_id uuid references teachers(id) on delete set null,
  connection_ok boolean,                     -- 기술 연결 수행 여부
  mood text check (mood in ('good', 'ok', 'low')),
  teacher_note text,                         -- 강사 한마디(일화)
  parent_message text,                       -- AI 생성 / 원장이 다듬은 학부모 메시지
  promoted boolean not null default false,   -- 이번 주기 승급
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academy_id, student_id, cycle)
);
create index if not exists feedback_cycles_academy_cycle_idx
  on feedback_cycles (academy_id, cycle, state);

-- 4) 강사 카카오 '나에게 보내기' 토큰 (매치AI 패턴 재사용. 토큰은 앱에서 AES-256-GCM 암호화 후 저장)
create table if not exists teacher_kakao_tokens (
  teacher_id uuid primary key references teachers(id) on delete cascade,
  academy_id uuid not null references academies(id) on delete cascade,
  kakao_id text,
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  refresh_expires_at timestamptz,
  scopes text[],
  updated_at timestamptz not null default now()
);
create index if not exists teacher_kakao_tokens_academy_idx on teacher_kakao_tokens (academy_id);

-- 5) 학생 트랙(주니어/시범단). 급수(level)는 기존 custom_fields['급수'] 사용(급수 sync 크론이 관리).
alter table students
  add column if not exists grade_track text check (grade_track in ('junior', 'demo'));
