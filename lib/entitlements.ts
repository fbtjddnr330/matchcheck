// 유료화 경계선을 한 군데로 모아두는 곳. 무료/유료 판단이 필요한 곳은
// 전부 이 함수들을 통해서만 체크한다 — 기준이 바뀌면 여기만 고치면 된다.

type PlanAcademy = { plan?: string | null };

function isPro(academy: PlanAcademy) {
  return academy.plan === "pro";
}

// AI가 학부모께 보낼 메시지 초안을 써주는 기능 (신규등원/결석주의 카드 포함).
export function canUseAiFeedback(academy: PlanAcademy) {
  return isPro(academy);
}

// 학원 관리자 계정을 여러 명 초대해서 함께 쓰는 기능.
export function canManageTeam(academy: PlanAcademy) {
  return isPro(academy);
}

// 결석 패턴 자동 감지, 커스텀 문체 학습 같은 더 상세한 인사이트 (아직 미구현).
export function canUseAdvancedInsights(academy: PlanAcademy) {
  return isPro(academy);
}
