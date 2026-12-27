-- 피드백 검토·승인 레이어 (state CHECK 제약 안 건드리려고 별도 컬럼으로)
--   approved_at: 원장이 승인(확인완료)한 시각. null=미검토/보류. 발송 대상은 approved_at not null.
--   review_note: 원장이 보류하며 남긴 코멘트. 있으면 강사에게 "다시 써주세요"로 노출. 강사 재저장 시 비움.
alter table feedback_cycles add column if not exists approved_at timestamptz;
alter table feedback_cycles add column if not exists review_note text;
