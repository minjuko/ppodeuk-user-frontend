# 뽀득뽀득 사용자 프론트엔드 개선 기록 (2026-12)

기준일: 2026-12-02  
저장소: `ppodeuk-user-frontend`  
시작 커밋: `45d8382` (`main`, 시작 시 `origin/main`과 일치)  
작업 브랜치: `perf/ppodeuk-frontend-portfolio-2026-12`

최종 커밋: `c79fab1aa78e8233d11cf1ca76c5f2badbe9cf6d`

원격 CI: GitHub Actions [#106 성공](https://github.com/minjuko/ppodeuk-user-frontend/actions/runs/46799997162)

## 범위와 기여 경계

이번 작업은 사용자 프론트엔드 코드, Git 이력, 문서, 로컬 테스트 및 production/demo 빌드를 확인했다. 별도 백엔드·사업자 저장소, 운영 API, 실제 사용자 데이터, 실제 PG 결제는 사용하지 않았다. 팀 당시 구현과 개인 후속 변경은 저장소 이력 및 기존 프로젝트 문서가 뒷받침하는 범위에서만 구분한다.

## 시작 상태와 과거 성과 감사

- 시작 시 로컬 `main`과 `origin/main`은 `45d8382`에서 일치했다. 새 작업 브랜치로 분기했고 시작 당시 있던 미추적 `docs/PP01-user-frontend-baseline.txt`, `docs/audit-report.txt`, `docs/public-demo-release-plan.local.md`, `prompt/`는 건드리지 않았다.
- package는 React 18, TanStack Query 5, Axios 1.x, React Router DOM 7.18.3을 사용했다. `.nvmrc`는 Node 22.20.0을 지정한다.
- 기존 README의 Vitest 39개 파일·165개 테스트, Playwright 11개, 이미지 37.9% 감소, Lighthouse 88→91 / LCP 3,578→3,331ms 등은 과거 문서에 기록된 값이다. 저장소에서 해당 Lighthouse 원본 결과나 조건별 측정 파일을 찾지 못해 이번 감사에서 수치 자체를 독립 재현하지 않았다. 그러므로 이 값들은 기존 참고 기록으로 남기고 이번 작업의 개선 실적으로 합산하지 않는다.
- 기존 `docs/PP01-user-frontend-baseline.txt`도 2026-10 읽기 전용 기준선으로, 현재 2026-12 실행 결과와 구분한다.

## 코드 및 이력 분석

- 예약 상태는 `reservationReducer.js`, `reservationSelectors.ts`, `reservationPersist` 테스트가 담당한다. 상위 선택 변경 때 하위 예약 및 TID 초기화, Persist 정규화는 이미 구현되어 있어 이번 신규 성과로 주장하지 않는다.
- 예약 시간 계산은 `reservationTime.js`의 순수 함수다. 당일 과거 시각, `[시작, 종료)` 겹침, 인접 예약, 자정 및 24시간 영업 규칙을 기존 테스트가 검증한다. 이번에 도메인 계산을 바꾸지 않았다.
- 예약·결제 데이터는 TanStack Query와 Redux로 분리되어 있다. 예약 화면의 조회 키는 세차장 ID를 포함하며, 서로 다른 라우트의 캐시가 섞이지 않는다. 실제 응답 역전으로 잘못된 베이 데이터가 화면에 적용되는 결함은 재현하지 못했다.
- 일정·Bay 선택·상세 화면의 세차장 조회 queryFn은 Query가 제공하는 `AbortSignal`을 Axios 요청으로 전달하지 않았다. 라우트 이탈 시 Query가 취소 신호를 내더라도 Axios 전송을 중단할 연결이 없는 호출 경로였다.
- React Profiler / profiling build 또는 동일 조건 Lighthouse 반복 측정을 이번에 실행하지 않았다. 따라서 commit 수, 사용자 응답시간, LCP 및 전송량 개선을 주장하지 않는다.
- Git 이력에는 2023년 일정 선택 구현과 2026년 예약 시간·상태 안정화 변경이 남아 있다. 과거 커밋이 현재 Node·Vite·의존성 및 MSW fixture와 호환되는지 별도 worktree에서 빌드하지 않았으므로 역사적 성능 비교는 완료하지 않았다. 최초 커밋을 임의의 성능 기준으로 삼지 않았다.

## 변경 사항

`src/components/templates/ScheduleTemplate.jsx`, `BaySelectionTemplate.jsx`, `CarwashDetailTemplate.jsx`의 React Query queryFn이 제공하는 `signal`을 세차장 정보 및 Bay API 함수에 넘기고, `src/apis/carwashes.js`에서 Axios GET config의 `signal`로 전달한다.

이 연결로 Query가 비활성 query 요청을 취소할 때 Axios의 지원 경로까지 취소 신호가 이어진다. 이는 예약 조건이 바뀌거나 화면을 떠난 뒤 더 이상 필요하지 않은 요청을 중단할 수 있게 한 변경이다. 서버가 이미 처리한 요청을 되돌리거나, 서버 응답 비용이 항상 감소한다고 보장하지 않는다. 응답 경합 또는 요청 횟수 감소는 별도 네트워크 계측으로 확인하지 않았다.

API 함수의 AbortSignal 전달 계약에 두 단위 테스트를 추가했다. 예약 데이터·결제 상태·시간 계산 로직과 API payload는 변경하지 않았다.

## 수정 전후 근거

| 지표 | 수정 전 | 수정 후 | 근거 / 한계 |
|---|---:|---:|---|
| 세차장/Bay 조회의 Query signal → Axios 전달 | 미연결 | 연결 | API 단위 테스트로 Axios config의 동일 signal 확인 |
| Vitest | 기준선 당시 165 | 172 | 39개 테스트 파일 전체 실행 |
| TypeScript 검사 / ESLint | 실행 전 기준값 없음 | 통과 | `npm run typecheck`, `npm run lint` |
| production build / demo build | 실행 전 기준값 없음 | 통과 | `npm run build`, `npm run build:demo:local` |
| production 의존성 audit | README 과거 기록 0건 | 패치 뒤 0건 | React Router를 7.18.7로 갱신하고 `npm audit --omit=dev` 재확인 |
| Lighthouse·실제 요청 중단 수·사용자 체감 | 미측정 | 미측정 | 수치 개선으로 표현하지 않음 |

React Router DOM은 `7.18.3`에서 같은 7.x의 `7.18.7`로 올렸다. 현재 `npm audit --omit=dev`가 지적한 React Router 취약 범위 밖의 패치이며 React 18 peer 범위에 맞는다. 전체 개발 의존성 audit은 별도 취약점이 남아 있으므로 production audit 0건을 전체 개발환경의 무위험으로 해석하지 않는다.

## 검증 범위

- Vitest 전체 실행: 39개 파일, 172개 테스트 통과
- `npm run typecheck`: 통과
- `npm run lint`: 통과
- `npm run build`: 통과
- `node scripts/verify-production-bundle.mjs`: 통과
- `npm run build:demo:local`, `npm run build:e2e`: 통과
- `npm run test:e2e`: Playwright 11개 통과. axe WCAG 2.1 A/AA가 포함된 mock 기반 브라우저 흐름
- `npm audit --omit=dev`: React Router 패치 전 2건(High 1, Moderate 1), `7.18.7` 패치 뒤 0건
- 전체 `npm audit`: 65건 (Critical 6, High 29, Moderate 24, Low 6). 현재 조사 범위에서 package.json 직접 production 의존성 취약점은 위 React Router였고, 나머지 개발 의존성은 이번에 일괄 갱신하지 않았다.
- CI #106은 전체 단계 성공. 실제 backend/PG, Lighthouse 반복 측정, 실제 모바일 기기/스크린리더 검증은 하지 않았다.

## 남은 확인 사항

1. 실제 요청 취소 여부·요청 수 영향을 더 주장하려면 같은 MSW/API 시나리오에서 라우트 전환 시 네트워크 abort를 계측한다.
2. 과거의 Lighthouse 수치를 포트폴리오에 재사용하려면 당시 원본 report, 브라우저·throttling 조건, 변경 커밋을 추가로 연결한다.

