# 뽀득뽀득 사용자 프론트엔드 — 커리어 근거

## 프로젝트 범위

카카오모빌리티 캠퍼스 1기 팀 프로젝트로, 세차장 탐색부터 베이 선택, 예약 시간 선택, 결제 결과 확인까지 이어지는 모바일 웹 사용자 흐름을 구현했다. 본 저장소는 사용자 프론트엔드이며 백엔드·운영 API·실제 PG 승인 검증과 구분한다.

## 설명 가능한 구현과 검증

- **예약 시간 규칙:** `reservationTime.js`의 순수 함수와 Vitest로 영업시간, 날짜 경계, 기존 예약, 인접 구간, 자정/24시간 운영을 검증했다. 구간 비교는 `[시작, 종료)` 기준이다.
- **예약 상태와 결제 경계:** Redux reducer 및 selector가 상위 선택 변경에 따른 하위 선택과 결제 TID를 초기화한다. 결제 응답의 필수 값과 callback 흐름을 검증하고, 실패 뒤 예약 선택을 보존한다. 서버 최종 승인 및 idempotency 보장은 이 근거 범위에 포함되지 않는다.
- **모바일 접근성:** Playwright에서 대표 viewport 및 터치/키보드 상호작용, axe-core WCAG 2.1 A/AA 점검을 확인했다.
- **TanStack Query 취소 검증:** 설치 버전 5.0.0에서 Suspense hook의 취소 지원 제한을 공식 문서와 구현으로 확인했다. 1.8초 지연 로컬 HTTP 요청에서 라우트를 벗어나도 두 요청이 모두 완료됐다. 이에 따라 실제 네트워크 abort를 주장하지 않고 불필요한 signal 전달 코드를 제거했다.
- **Query 캐시 정리:** 세차장 정보 Query Key를 세 화면에 통합하고 문자열/숫자 ID를 정규화했다. 고정 MSW fixture의 5회 상세→베이→일정→뒤로 가기 흐름에서 정보 API 요청은 11회에서 6회, 일정 화면 캐시는 4개에서 3개로 줄었다. Bay 목록 호출은 10회로 동일하게 유지했다. 예약 가용성은 별도 캐시 범위로 남겨 stale 표시를 임의로 늘리지 않았다.
- **기존 이미지 이력 검증:** JPEG 800×450 파일의 Git blob 크기가 106,998 bytes에서 66,413 bytes로 37.93% 줄었음을 확인했다. 이는 파일 크기 비교이며 HTTP 전송량이나 Lighthouse 개선 근거는 아니다.
- **자동화 검증:** 39개 파일/173 Vitest, 12 Playwright E2E, ESLint, TypeScript typecheck, production/demo/E2E build, production demo-isolation 검사 통과. `npm audit --omit=dev` 취약점 0건. 전체 개발 의존성 audit 65건은 별도 도구 체인 과제로 기록했다.

## 포트폴리오 문장 초안

“React 기반 모바일 예약 흐름에서 날짜·시간 규칙과 Redux 예약 상태를 테스트 가능한 단위로 검증하고, TanStack Query의 Suspense 취소 한계를 지연 HTTP 요청으로 확인했습니다. 이후 세차장 정보 Query Key를 정규화·통합해 MSW 기반 5회 사용자 흐름에서 정보 API 호출을 11회에서 6회로 줄이고 예약 일정 화면의 중복 캐시를 4개에서 3개로 정리했습니다. 예약 가용성 조회는 최신성을 위해 캐시 범위를 분리했습니다.”

## 표현 제한

- API 요청 감소는 MSW fixture, 특정 4개 경로, 브라우저 E2E 5회 조건의 결과다. 실제 사용자 트래픽, 서버 부하, LCP 향상으로 확대 해석하지 않는다.
- 과거 README의 Lighthouse Performance 88→91 및 LCP 3,578→3,331ms는 원본 보고서와 재현 조건이 없어 검증된 실적으로 사용하지 않는다.
- React Profiler 렌더 횟수 및 예약 슬롯 계산 시간은 측정하지 않았다.
- CI #106은 1차 결과 시점 기록이며, CI #108은 prompt2 직전 HEAD의 결과다. 이번 추가 커밋 `0b23f67`은 [CI #110 성공](https://github.com/minjuko/ppodeuk-user-frontend/actions/runs/46813236693)으로 확인됐다.
