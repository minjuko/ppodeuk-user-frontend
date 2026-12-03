# 세차장 정보 Query Key 통합 — 개선·검증 기록 (2026-12)

기준 저장소: `ppodeuk-user-frontend`\
작업 브랜치: `perf/ppodeuk-frontend-portfolio-2026-12`\
개선 비교 기준: `720da4d4dcd1b44b199c1b9778fdd9c588201b68` → `0b23f67d15006c07a192788d18a6fd6609f5ba39`\
감사 기준 HEAD: `a995544a7416736a2bf178a4d077d5a54f295239`\
기존 PR: [#2](https://github.com/minjuko/ppodeuk-user-frontend/pull/2) (2026-12-03 closed; 이번 로컬 재측정 commit은 PR 이후 추가됨)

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

개선 전 원본이 없어 기존 11→6 요약을 재현하기 위해 세 시점의 코드를 각각 분리된 Git worktree에서 비교했다. 개선 전 `94e84b9`와 취소 시도만 포함된 중간 `c79fab1`은 동일한 요청 흐름에서 각각 11회였고, Query Key 통합 후에는 6회였다. `c79fab1`의 앱·package·lockfile tree는 기존 기록의 `720da4d`와 동일하다. 이후 `0b23f67`에서 query key가 정규화·통합되었고, 그 이후 mainline과 현재 HEAD에는 제품 코드 변경이 없다.

| 비교 빌드 | source SHA | 정보 API 실행별 | 정보 API 합계 | Bay API 실행별 | Bay API 합계 |
|---|---|---|---:|---|---:|
| 개선 전 main | `94e84b9f3d8c1e6f8b7740a4ae1d81217f0d0b9f` | 3, 2, 2, 2, 2 | 11 | 2, 2, 2, 2, 2 | 10 |
| 취소 시도 후, key 통합 전 | `c79fab1aa78e8233d11cf1ca76c5f2badbe9cf6d` | 3, 2, 2, 2, 2 | 11 | 2, 2, 2, 2, 2 | 10 |
| Query Key 통합 후 | `0b23f67d15006c07a192788d18a6fd6609f5ba39` (현재 측정 코드의 제품 기준은 동일; harness commit `44933a4`) | 2, 1, 1, 1, 1 | 6 | 2, 2, 2, 2, 2 | 10 |

개선 전후 정보 요청은 5회 합계 11→6(45.45% 감소)다. Query Key 통합 전후 비교는 동일 React Router `7.18.7` lockfile을 사용하므로 `c79fab1`→`0b23f67` 변화와 직접 대응한다. 더 이른 `94e84b9`는 React Router `7.18.3`이어서 이 비교에는 라이브러리 버전 차이가 있다. 취소 시도만 반영된 중간 기준에서 요청량이 바뀌지 않았고, key 통합 후에 감소했다.

측정 조건:

- Node `v22.20.0`, Playwright 브라우저 `156.0.8078.4`, viewport `412×823`, Vite `4.4.9` E2E production build.
- carwash ID `108`, MSW `mockServiceWorker.js` 활성 여부 확인. 상세 → 베이 선택 → 일정 → 브라우저 뒤로 가기 시나리오를 fresh browser context에서 5회 반복했다.
- API 요청은 `/api/open/carwashes/108/info`와 `/bays`만 세고, 각 화면의 요청 완료를 브라우저 `requestfinished`/`requestfailed` 이벤트로 기다렸다. 이 계측을 위해 테스트 코드만 수정했으며 앱의 Query 동작은 변경하지 않았다.
- raw JSON: [baseline](measurements/pp2-query-cache-baseline-2026-12-04.json), [key 통합 전](measurements/pp2-query-cache-intermediate-2026-12-04.json), [key 통합 후](measurements/pp2-query-cache-2026-12-04.json). 후보/개선 후 측정 harness는 `e2e/carwash-query-cache.e2e.js`, commit `44933a474ba65500b0cdc897b0be49437ae7436b`에 있다. Historical build용 간소화 측정 harness는 [pp2-query-cache-historical.e2e.js](measurements/pp2-query-cache-historical.e2e.js)에 보존했다. 과거 worktree에서는 이 파일을 임시로 복사해 사용했다.
- 실행: 각 기준 worktree에서 `npm ci`, `npm.cmd run build:e2e`, `npm.cmd run test:e2e -- e2e/<측정 파일>.e2e.js`. 작업 전후의 E2E build 결과는 739 modules로 성공했고 각 측정 케이스는 5회 반복을 포함해 통과했다.

일정 화면의 Query cache는 기존 보고서에서 개선 전 4개, 개선 후 3개로 기록되어 있었다. 이번에는 개선 후 각 실행의 3개 cache key를 raw JSON에서 확인했지만 baseline cache snapshot은 새 harness에서 계측하지 않았으므로 cache 개수 변화는 기존 요약으로만 인용한다.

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
- Vitest: 기존 CI/로컬 기록 39개 파일, 173개 테스트 통과.
- Playwright E2E: 기존 CI/로컬 기록 12개 테스트 통과. 이번에는 측정 케이스 1개를 다시 실행했고 각 기준에서 시나리오 5회를 통과했다.
- ESLint, TypeScript typecheck, production/demo/E2E build 통과.
- production bundle demo isolation 검사 통과.

## 이력 및 PR 상태

CI #112는 [별도 환경의 보조 검증](https://github.com/minjuko/ppodeuk-user-frontend/actions/runs/46814112590)으로 보존한다. CI #114·#116 기록은 직전 변경 전 검증이며, 현재 로컬 측정과 동일한 반복 원본으로 취급하지 않는다. PR #2는 2026-12-03 closed이고 현재 HEAD `44933a4`는 PR 이후 로컬 commit이다. 기존 PR의 최신 검증인 CI #118은 성공했지만 새 로컬 commit을 원격에서 검증한 것은 아니다. CI와 이번 측정 모두 MSW fixture 기반이며 운영 백엔드·PG 결제·실기기 접근성을 증명하지 않는다. main 병합이나 운영 배포는 수행하지 않았다.

미완료: React Profiler 분석 및 원본 Lighthouse 수치 재현. 원본 측정 환경이 없거나 PP-2 우선 작업에 포함되지 않아 이번 성과에 사용하지 않았다. 이번 재측정은 정보 API 호출 수라는 안정성/중복요청 지표이며 화면 속도, 운영 서버 부하 또는 사용자 체감 개선을 증명하지 않는다.
