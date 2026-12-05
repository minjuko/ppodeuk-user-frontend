# 뽀득뽀득 사용자 프론트엔드 — 커리어 근거

## 프로젝트 범위와 기여 시점

카카오 테크 캠퍼스 1기 팀 프로젝트(2023년 9월 14일–11월 17일)로 세차장 탐색, 베이 선택, 예약 시간 선택, 결제 결과 확인까지 이어지는 모바일 웹 사용자 흐름을 구현했다. 프론트엔드 3명·백엔드 3명 팀에서 사용자 예약 흐름과 API 연동, 세차장 상세·리뷰·지도 UI 일부를 담당했다. 팀 프로젝트는 신규 서비스 개발 프로젝트 대상을 수상했다.

이후의 변경은 다음 세 범위로 나눠 설명한다.

- **2023년 팀 프로젝트:** 사용자 예약 흐름, API 연동, 세차장 상세·리뷰·지도 UI 일부 구현과 팀 수상 기록.
- **2026년 개인 FE 개선:** 예약 상태·시간 규칙, 테스트·접근성·문서 보완, 세차장 정보 Query Key 통합과 검증.
- **별도 BE 개선:** 예약 경합 처리는 별도 백엔드 저장소의 작업이며 이 FE 저장소의 구현이나 성과로 계산하지 않는다.

본 저장소는 사용자 프론트엔드다. 백엔드 동작, 운영 API, 실제 PG 승인은 별도 검증 대상이다.

## 설명 가능한 구현과 검증

- **예약 시간 규칙:** `reservationTime.js`의 순수 함수와 Vitest로 영업시간, 날짜 경계, 기존 예약, 인접 구간, 자정/24시간 운영을 검증했다. 구간 비교는 `[시작, 종료)` 기준이다.
- **예약 상태와 결제 경계:** Redux reducer 및 selector가 상위 선택 변경에 따른 하위 선택과 결제 TID를 초기화한다. 결제 응답의 필수 값과 callback 흐름을 검증하고 실패 뒤 예약 선택을 보존한다. 서버 최종 승인 및 idempotency 보장은 이 근거 범위에 포함되지 않는다.
- **모바일 접근성:** Playwright에서 대표 viewport 및 터치/키보드 상호작용, axe-core WCAG 2.1 A/AA 점검을 확인했다.
- **요청 취소 검증 사례:** Suspense 쿼리에 signal을 전달한 시도에서는 지연 HTTP 응답이 라우트 이탈 후에도 완료됐다. 취소 효과가 관측되지 않아 signal 전달 변경을 제거했다. 실제 요청 취소 개선 성과로 설명하지 않는다.
- **세차장 정보 Query Key 통합:** 상세·베이 선택·일정 화면의 정보 Query Key를 통합하고 ID를 정규화했다. 같은 MSW fixture, viewport, Node/Playwright에서 production build browser-flow를 5회 반복했다. 개선 전 11회에서 통합 후 6회로 정보 API 호출이 45.45% 줄었고 Bay API는 10회로 유지됐다. 정보 요청은 실행별 `[3,2,2,2,2]`에서 `[2,1,1,1,1]`로 바뀌었다. 취소 시도만 적용한 중간 commit에서도 11회였고, Query Key 통합 후 6회가 확인되어 이 요청 감소를 query 취소 효과로 설명하지 않는다. 반복별 JSON 원본과 harness를 저장했다. 이는 특정 브라우저·MSW 예약 흐름의 API 호출 수이며 운영 서버 부하·응답시간·화면 속도 개선을 뜻하지 않는다. [측정·재현 범위](ppodeuk-frontend-improvement-2026-12.md#pp-2b-query-key와-5회-캐시-측정)
- **2023 팀 코드 대비:** 2023 팀 종료 tag와 2026 Query Key 통합 버전을 같은 상세→베이→일정→뒤로 가기 흐름에서 각각 production build로 5회 측정했다. 고정 mock 응답을 사용한 세차장 정보 API 호출 합계는 11→6(45.45% 감소), 베이 API는 10→10이었다. 2023 코드에는 별도 fixture 앱이 없어 Playwright API route mock을 적용했다. 이 수치는 동일 로컬 브라우저 시나리오의 요청 횟수이고 운영 성능의 증거는 아니다. [2023 대 2026 원본과 방법](ppodeuk-frontend-improvement-2026-12.md#pp-2f-2023-팀-코드와-2026-개선-코드-비교)
- **기존 이미지 파일 크기:** GitHub에서 커밋 `a398ff80b03410f33cd6bbc0abee96f6350b5397` 및 부모 `b61b142b96c87da7b717f8ebde2828dac34fe36b`를 독립 확인했다. `public/carouselimage1.jpg` Git 파일 크기는 106,998B→66,413B로 37.93% 감소했다. HTTP 전송량 또는 Lighthouse 개선을 뜻하지 않는다.
- **자동화 검증:** 39개 Vitest 파일/173 테스트, Playwright 12 테스트, ESLint, TypeScript 검사, production/demo/E2E build 및 production bundle demo-isolation 검사를 통과했다. `npm audit --omit=dev`는 0건이며 전체 audit 65건은 개발 도구 체인의 후속 관리 과제다.

## 최신 CI 근거

- CI #112는 별도 환경의 측정 근거로 유지한다. 로컬 역사 비교와 다른 fixture/실행환경이며 직접 비교하지 않는다.
- PR #2는 닫혔다. 기존 PR의 CI #118은 성공했다. 이 문서 작성 시 로컬 HEAD `44933a474ba65500b0cdc897b0be49437ae7436b`의 harness 보완과 신규 반복 결과는 원격 CI에서 검증하지 않았다.
- 이번 로컬 비교는 `94e84b9f` (pre-improvement), `c79fab1a` (취소 시도, key 통합 전), `0b23f67d` (key 통합 후)에서 각각 production E2E build 및 동일한 5회 MSW 예약 흐름을 실행했다. 원본 JSON 세 개는 [측정 디렉터리](measurements/)에 저장했다.

## 2023 팀 종료 기준 반복 비교

2023 tag `2023-team-final` (`724bbf9a345a9a78802ceaf4a60c2a90b4d2a5cc`)와 2026 query key 통합 SHA `0b23f67d15006c07a192788d18a6fd6609f5ba39`를 각각 production build에서 실행했다. 동일한 상세→베이 선택→일정→뒤로 가기 흐름과 API JSON fixture, `412×823` viewport, Playwright Chromium `156.0.8078.4`로 5회씩 재현했다. 세차장 정보 요청은 `3,2,2,2,2`(11회)에서 `2,1,1,1,1`(6회)로, 베이 요청은 양쪽 모두 `2,2,2,2,2`(10회)로 집계됐다. 과거 UI의 컴포넌트와 route가 달라 계측은 안정된 API path 횟수에 한정했다. raw 결과는 [2023](measurements/pp2-query-cache-2023-team.json), [2026](measurements/pp2-query-cache-2023-team-2026.json)이다.

## 포트폴리오 문장 초안

“카카오 테크 캠퍼스 1기 팀 프로젝트에서 6인 팀의 프론트엔드 담당으로 사용자 예약 흐름과 API 연동, 세차장 상세·리뷰·지도 UI 일부를 구현했고 신규 서비스 개발 프로젝트 대상을 수상했습니다. 2026년 개인 개선에서는 예약 경로별로 달랐던 세차장 정보 Query Key를 통합하고 ID 형식을 정규화했습니다. 동일한 production build·MSW·브라우저 흐름 5회 반복에서 정보 API 호출이 11회에서 6회로 줄었고 Bay API 호출은 10회로 유지됐습니다.”

## 표현 제한

- API 호출 감소는 특정 MSW fixture 흐름의 통제된 로컬 브라우저 비교다. 운영 트래픽·서버 부하·응답 시간·화면 성능 개선으로 확대 해석하지 않는다.
- 현재 반복별 원본은 저장했지만 2026년 기존 측정 요약과 기존 CI #112의 개별 과거 원본은 여전히 확인되지 않았다. 새 반복은 과거 수치를 복원하거나 재구성한 것이 아니다.
- CI run `46814112590`은 #112 별도 실행 환경의 보조 근거다. #114 및 최신 #116 검증과 구분한다. 이 run에서 정보 API 5회, Bay API 10회, 매회 일정 화면 캐시 3개였다. 로컬 개선 전 11회와 직접 비교하지 않는다.
- 화면 표시 시간은 측정표에서 양쪽 모두 각 실행의 첫 화면 표시를 제외한 나머지 4개 표본 중앙값으로 비교했다. 대표 성과로 사용하지 않는다.
- 과거 README의 Lighthouse Performance 88→91 및 LCP 3,578→3,331ms는 원본 보고서와 재현 조건이 없어 검증된 실적으로 사용하지 않는다.
- Prompt 11에서 development/jsdom React Profiler를 5회 실행했다. ScheduleTemplate 40 commits/180.393ms, TimePicker 30/46.783ms, DurationPicker 35/13.712ms (합산 `actualDuration`). 브라우저 layout/paint 및 production timing은 미측정이며 렌더 최적화 성과로 쓰지 않는다. 원본은 `docs/measurements/pp2-reservation-profiler-2026-12.json`.
- 전체 개발 도구 audit 65건은 후속 관리 과제로 유지한다. 전체 도구 체인을 일괄 업데이트하지 않았다.

## Prompt 14 E2E 재현성 보완 (2026-12)

workers=4와 CI worker/retry 설정으로 각각 3회, 총 6회 반복해 모든 실행이 13/13 통과했다. Playwright retry/flaky/skip은 없었다. workers=4 일부 flow의 Info API 추가 호출은 stale query 재검증(HTTP 200)으로 확인했고 제품 캐시 정책은 변경하지 않았다. service worker 준비 대기는 측정 harness 안정성 개선이다. 이번 반복은 기존 11→6 API 호출 성과의 재측정이나 추가 제품 성능 개선이 아니다. `measure-2023-team-comparison` 이름의 실행은 `PP2_BASE_URL` 없이 현재 fixture를 계수했으므로 2023 비교로 활용하지 않는다. 원본은 `docs/measurements/prompt13-playwright-stability/prompt14-*.json`에 보존했다. 이 harness 변경은 2023 팀 프로젝트 기여와 구별되는 개인 후속 검증 작업이다.
