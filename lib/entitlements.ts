// 유료화 경계선을 한 군데로 모아두는 곳. 지금은 전부 true를 반환하지만,
// 나중에 academies.plan을 근거로 막을 기능이 생기면 여기 함수 내부만
// `return academy.plan === "pro";` 식으로 고치면 된다.
// 호출부(API 라우트, 컴포넌트)를 다시 뒤질 필요가 없도록 하는 게 목적.

type PlanAcademy = { plan?: string };

// AI가 학부모께 보낼 메시지 초안을 써주는 기능.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function canUseAiFeedback(academy: PlanAcademy) {
  return true;
}

// 학원 관리자 계정을 여러 명 초대해서 함께 쓰는 기능.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function canManageTeam(academy: PlanAcademy) {
  return true;
}

// 결석 패턴 자동 감지, 커스텀 문체 학습 같은 상세 인사이트.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function canUseAdvancedInsights(academy: PlanAcademy) {
  return true;
}
