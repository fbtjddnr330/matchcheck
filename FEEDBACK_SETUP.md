# 강사 피드백 자동화 — 셋업 체크리스트 (v1)

빌드 완료. 아래 5단계만 하면 돌아감. 코드는 더 손댈 것 없음.

## 1. 스키마 (운영 Supabase)
1. `npm run backup` (먼저!)
2. (선택) `~/Desktop/점프파이어/급수표/급수표_전사.md` 특수표기 오타 검수
3. Supabase 대시보드 > SQL Editor:
   - `supabase/migrations/0022_feedback_grading.sql` 붙여넣고 실행
   - `supabase/seeds/level_skills_jumpfire.sql` 에서 `YOUR_ACADEMY_SLUG` → `il6dmcjq`(반포1) 로 바꿔 실행

## 2. 환경변수 (.env.local + Vercel)
새로 추가 (3개):
```
APP_BASE_URL=https://<배포도메인>          # 예: https://matchcheck-kiosk.vercel.app / 로컬은 http://localhost:3100
KAKAO_REST_KEY=<카카오 개발자콘솔 앱 REST API 키>
TOKEN_KEY=<랜덤 긴 문자열>                 # 토큰 암호화용. 한번 정하면 절대 바꾸지 말 것(바꾸면 저장된 토큰 못 품)
```
선택:
```
KAKAO_CLIENT_SECRET=<보안 강화용, 콘솔에서 발급>
TEACHER_LINK_SECRET=<링크 서명용, 없으면 SUPABASE_SECRET_KEY 사용>
```
이미 있어서 재활용: `SOLAPI_*`(피드백 LMS 발송), `GEMINI_API_KEY`(AI 메시지), `SUPABASE_*`.

## 3. 카카오 앱 (개발자 콘솔, developers.kakao.com)
- 카카오 로그인 **활성화**
- **Redirect URI** 등록: `<APP_BASE_URL>/api/teacher/kakao/callback`
- **동의항목**: "카카오톡 메시지 전송(`talk_message`)" 사용 설정
- **[카카오 로그인 > 웹] 사이트 도메인**에 `APP_BASE_URL` 등록 (← 이게 있어야 '나에게 보내기' 링크 버튼이 눌림)
- 참고: talk_message 는 비즈 앱 전환이 필요할 수 있음(콘솔 안내 따라)

## 4. 데이터
- 학생: `grade_track` 를 `junior`(주니어클럽) / `demo`(시범단) 로 채우기 + `custom_fields['급수']` 확인
- 강사: `teachers` 테이블에 등록 (어드민 또는 DB)

## 5. 강사 연결 & 사용
1. `/admin/feedback` 접속 (원장 구글 로그인)
2. 강사 **초대링크** 복사 → 강사에게 전달 → 강사가 카톡 로그인(메시지 동의) 1회
3. **지정**: 출석 학생 체크 → 담당 강사 선택 → 지정 → "입력 알림 보내기"
4. 강사 카톡 '나와의 채팅방'에 링크 → 입력 → **발송대기**
5. 원장이 **AI 초안 생성** → 확인/수정 → **발송** ✅

## ⚠️ 테스트는 반드시 테스트학원(slug `iy9bakxx`)으로
dev 서버(포트 3100)가 **운영 DB에 직결** — 반포 실데이터/실발송 주의.
