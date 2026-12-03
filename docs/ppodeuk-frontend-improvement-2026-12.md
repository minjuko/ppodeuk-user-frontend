# 세차장 정보 Query Key 통합 — 개선·검증 기록 (2026-12)

기준 저장소: `ppodeuk-user-frontend`\
작업 브랜치: `perf/ppodeuk-frontend-portfolio-2026-12`\
개선 비교 기준: `720da4d4dcd1b44b199c1b9778fdd9c588201b68` → `0b23f67d15006c07a192788d18a6fd6609f5ba39`\
감사 기준 HEAD: `a995544a7416736a2bf178a4d077d5a54f295239`\
기존 PR: [#2](https://github.com/minjuko/ppodeuk-user-frontend/pull/2)

이 문서는 기존 CI #106 및 1차 커밋 기록과 이번 2차 검증을 구분한다. 작업은 MSW fixture와 로컬 HTTP 서버를 사용했다. 운영 백엔드, PG 결제, 운영 배포는 사용하지 않았다.

## PP-2A. Suspense 요청 취소 검증

설치된 `@tanstack/react-query`와 `@tanstack/query-core`는 lockfile 기준 **5.0.0**이다. [TanStack Query 취소 가이드](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation)는 `useSuspenseQuery`, `useSuspenseQueries`, `useSuspenseInfiniteQuery`에서 취소가 지원되지 않는다고 명시한다. 5.0.0 query 구현도 마지막 observer가 사라지면 signal이 소비된 경우 retryer를 취소하는 구조지만, Suspense hook은 이 취소 보장을 제공하지 않는다.

프로덕션 빌드에서 브라우저를 `/schedule/108/1081`에 진입시킨 뒤, 1.8초 지연 응답을 주는 로컬 HTTP 서버로 보내고 응답 전에 SPA 라우트 이탈을 재현했다. 서버의 소켓 종료와 브라우저 `requestfailed`를 함께 기록했다.

| 항목 | 결과 |
|---|---|
| 요청 | `/api/open/carwashes/108/info`, `/api/open/carwashes/108/bays` |
| 완료 | 지연된 두 요청 모두 정상 완료 |
| 브라우저 실패 / 서버 abort | 없음 |
| 실제 HTTP abort | 관측되지 않음 |

1차 변경은 queryFn에서 Axios까지 signal을 전달했지만, 단위 테스트는 전달 여부만 확인했고 실제 HTTP 중단을 증명하지 못했다. 이번 작업에서는 세 Suspense 쿼리의 signal 전달과 그 성과 주장을 제거하고, 로딩 및 ErrorBoundary 구조를 유지했다. 현재 사용자 흐름에서 실제 취소 필요성이 확인되지 않아 `useQuery` 전환은 하지 않았다. 재현 스크립트는 `scripts/probe-suspense-abort.mjs`다.

## PP-2B. Query Key와 5회 캐시 측정

기존 상세·베이 선택 화면은 `getCarwashesInfo` 키를, 일정 화면은 `washinfo` 키를 사용해 동일한 세차장 정보가 캐시에 중복 저장됐다. Bay API도 `baylists`와 `bayinfo` 키가 달랐다. 해당 쿼리 키의 기존 `invalidateQueries`, `refetchQueries`, `setQueryData` 사용은 없었다. QueryClient는 재시도 정책만 지정하며 stale/gc 전역 설정은 지정하지 않았다. Suspense hook 기본 staleTime은 1초다.

동일 412×823 viewport와 활성 MSW fixture에서 상세 → 베이 선택 → 일정 → 뒤로 가기 흐름을 5회 실행했다. 브라우저에서 service worker controller가 `mockServiceWorker.js`인지 확인한 뒤 API 요청, 캐시, 화면 전환 시간을 수집했다. Playwright 측정 테스트는 `e2e/carwash-query-cache.e2e.js`다. 개선 전후 개별 반복 원본 JSON이나 CI artifact는 로컬 저장소에서 찾지 못했다. 아래 요청·캐시 수치는 이미 남아 있던 측정 요약에서 보존했으며, 반복별 행을 재구성하지 않았다. 따라서 원본 계측 데이터가 아니라 요약 기록 기반이다.

측정 재현 조건은 다음과 같다.

- **비교 기준:** 개선 전 `720da4d4dcd1b44b199c1b9778fdd9c588201b68` (통합 전); 개선 후는 `0b23f67d15006c07a192788d18a6fd6609f5ba39`의 `carwashQueryKeys.info(id)` 통합본.
- **측정 시점:** 2026년 12월 기존 로컬 계측. 날짜·시각별 반복 로그는 보존되지 않아 더 정확한 시점은 확인할 수 없다.
- **fixture / 경로:** MSW `mockServiceWorker.js` 활성 확인, carwash ID `108`, 상세→베이 선택→일정→뒤로 가기. 일정 진입 전 베이 선택 화면에서 날짜 피커 두 번째 버튼을 선택.
- **초기화:** 반복마다 새 Playwright browser context와 페이지를 만들고 닫아 local storage·브라우저 저장소를 분리했다. 각 실행에서 service worker 준비와 API 쿼리 완료를 확인한 뒤 측정했다.
- **실행 명령:** `npm run build:e2e` 후 `npm run test:e2e` (설정된 preview webServer가 E2E 빌드를 제공; 이 측정은 Playwright suite의 `e2e/carwash-query-cache.e2e.js` 케이스).

| 지표 (5회 합계 또는 일정 화면) | 개선 전 | 개선 후 |
|---|---:|---:|
| 세차장 정보 API 요청 | 11회 | 6회 (45.45% 감소) |
| Bay 목록 API 요청 | 10회 | 10회 (변화 없음) |
| 일정 화면 캐시 엔트리 | 4개 | 3개 |
| 상세 화면 표시 중앙값 | 396ms | 394ms |
| 베이 선택 표시 중앙값 | 185ms | 213ms |
| 일정 표시 중앙값 | 112ms | 113ms |
| 뒤로 가기 표시 중앙값 | 41ms | 42ms |

화면 표시 시간은 비교군마다 첫 화면 표시 1개를 제외한 나머지 4개 표본을 대상으로 중앙값을 비교했다. 개선 전·후 동일한 표본 포함·제외 기준이며, 로컬 E2E fixture에서 UI 표시까지 잰 값이다. 이 시간은 대표 성과로 사용하지 않으며 실제 네트워크 LCP나 운영 응답 시간이 아니다.

정보 키는 `carwashQueryKeys.info(id)`로 통합하고 숫자형 문자열 ID를 숫자로 정규화했다. Bay 선택과 일정 가용성은 각각 `baySelection` 및 `scheduleAvailability` 키를 계속 분리했다. 예약 가능 정보는 변경 가능성이 더 높으므로, 동일 키 공유로 1초 이내의 캐시 값을 표시하며 최신 조회를 건너뛰지 않도록 했다. 뒤로 가기는 Bay 쿼리의 기본 1초 fresh window 내에서 같은 캐시를 재사용하는 흐름을 확인했다. 서로 다른 세차장 ID와 Bay 조회 목적 간 키 격리는 단위 테스트로 확인했다.

## PP-2C. 기존 이미지 변경 이력 확인

`a398ff80b03410f33cd6bbc0abee96f6350b5397` (`perf: 이미지 최적화 및 lighthouse 성능 측정`, 2026-09-17)와 부모 `b61b142b96c87da7b717f8ebde2828dac34fe36b`의 Git blob을 비교했다. GitHub 커밋 기록에서도 동일 파일 크기를 독립 확인했다.

| 항목 | 변경 전 | 변경 후 |
|---|---:|---:|
| 파일 | `public/carouselimage1.jpg` | 동일 경로 |
| 크기 | 106,998 bytes | 66,413 bytes |
| 포맷 / 해상도 | JPEG, 800×450 | JPEG, 800×450 |
| SHA-256 | `64cb673cc57ae4af23f5370a095bc72efb65462e7c63b60f7d25624f25a1b493` | `438520a9b02992030be415ded3544e1c5fec43a39fcb463e3d1265f246f39209` |

확정 성과는 Git 파일 크기 106,998B→66,413B(40,585B, 37.93% 감소)뿐이다. 해상도와 포맷은 같지만 해시가 달라 동일 바이트 파일은 아니다. 이 파일은 demo fixture와 추천 세차장 fallback에서 참조된다. HTTP 압축·실제 전송량 개선은 주장하지 않는다. 과거 Lighthouse 88→91 및 LCP 3,578→3,331ms는 원본 측정 파일을 찾지 못해 검증된 성과로 사용하지 않는다.

## PP-2D. 렌더링 분석

이번 작업에서는 React Profiler 측정을 하지 않았다. 따라서 렌더 횟수나 슬롯 계산 비용 관련 성과를 주장하지 않으며, 근거가 없는 memoization도 추가하지 않았다.

## PP-2E. 보안과 검증

- `npm audit --omit=dev`: 취약점 0건.
- 전체 `npm audit`: 65건 (Critical 6, High 29, Moderate 24, Low 6). 직접 의존성으로 `vite`, `vitest`, `storybook`, `postcss`가 보고됐다. 나머지 주요 항목은 Storybook/Vite/Vitest 도구 체인의 transitive 경로이며 `cross-spawn`, `handlebars`, `proxy-addr`, `tar`, `tinypool` 등이 포함됐다. 운영 의존성 감사 결과와 구분하며 무분별한 `--force` 업그레이드는 하지 않았다.
- 개발 도구 취약점은 후속 관리 과제로 유지한다. 이번 마무리에서 전체 도구 체인을 일괄 업데이트하지 않는다.
- Vitest: 39개 파일, 173개 테스트 통과.
- Playwright E2E: 12개 테스트 통과 (측정 케이스에서 동일 흐름 5회 실행 포함).
- ESLint, TypeScript typecheck, production/demo/E2E build 통과.
- production bundle demo isolation 검사 통과.

## 이력 및 PR 상태

CI #112는 [별도 환경의 보조 검증](https://github.com/minjuko/ppodeuk-user-frontend/actions/runs/46814112590)으로 보존한다. 해당 측정 로그는 매회 정보 API 1회·Bay API 2회(5회 합계 5회·10회), 일정 캐시 3개이며 E2E-07 첫 시도 실패 후 재시도 통과 기록이 있다. 로컬 개선 전 요약과 직접 비교하지 않는다. CI #114는 E2E 12개 모두 통과한 이전 검증이다. 감사 기준 HEAD `a995544a7416736a2bf178a4d077d5a54f295239`의 [최신 검증 CI #116](https://github.com/minjuko/ppodeuk-user-frontend/actions/runs/46891818102)은 성공했다. 이 기록에는 #116의 개별 측정 로그나 새 측정 수치를 추가하지 않는다. CI는 MSW fixture 기반 자동 검증이며 운영 백엔드·PG 결제·실기기 접근성을 증명하지 않는다. PR #2는 open이며 main 병합이나 운영 배포는 수행하지 않았다.

미완료: React Profiler 분석 및 원본 Lighthouse 수치 재현. 원본 측정 환경이 없거나 PP-2 우선 작업에 포함되지 않아 이번 성과에 사용하지 않았다.
