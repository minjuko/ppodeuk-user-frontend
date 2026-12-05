# Prompt 13 Playwright 병렬 안정성 (2026-12-05)

## 실행 환경과 설정

- Windows, Node `22.20.0`, Playwright 관리 Chromium `156.0.8078.4`, 저장소 HEAD `fe52b54e462b50df596f14e7d3c3d670584b4269`
- E2E 13개, 예약 mock fixture, `fullyParallel: true`, `webServer.reuseExistingServer: false`, preview port `4173`
- 기본 로컬 설정은 worker 수가 Playwright 기본값, retry 0. CI 설정은 2 workers, retry 1.
- workers 1·2·4 및 CI 기본 설정을 각각 여러 차례 실행했다. 서로 다른 Playwright 실행은 같은 시각에 겹치지 않게 직렬로 실행했다.

## 반복 실행 결과

| 조건 | 완료된 전체 실행 | 결과 | 관측 실행 시간 |
|---|---:|---|---|
| workers=1 | 4회 | 매회 13/13 통과 | 약 1분; 시스템 부하가 겹친 측정 저장 실행은 1.8분 |
| workers=2 | 4회 | 매회 13/13 통과 | 42.0–45.1초 |
| workers=4 | 3회 확인 및 추가 계측 실행 | 매회 13/13 통과 | 38.7–48.1초 |
| CI 기본 설정 (2 workers, retry 1) | 3회 | 매회 13/13 통과, flaky 재시도 표시 없음 | 44.2–45.7초 |

별도로 E2E 실행 두 개를 동시에 시작한 한 시도는 고정 preview port 충돌과 trace 파일 `ENOENT`로 12/13 실패했다. 이 표본은 서로 다른 worker 조건의 동시 실행을 뜻하지 않아 matrix에서 제외했다. Playwright 설정의 고정 port와 `test-results/e2e` 공유가 동시 CLI 실행을 지원하지 않는 점을 재현했다. 측정은 이후 직렬로 수행했다.

## 계측 안정성 수정

E2E 전체는 통과했지만, 측정 spec의 5회 예약 흐름에서 정보 API 요청 수가 실행별 `1` 또는 `2`로 달랐다. 베이 API는 매회 `2`였다. 원인은 새 브라우저 context가 처음 페이지를 열 때 mock service worker 설치와 예약 화면 API 요청이 겹치는 race였다. 기존 코드는 요청 계측을 시작한 뒤 detail 화면을 최초 로드하고, 그 다음에야 service worker 제어를 확인했다.

측정 spec을 바꿔 먼저 앱 root를 열고 `navigator.serviceWorker.controller`가 생긴 것을 기다린 후, 계측을 시작하고 detail 화면으로 이동한다. 이는 임의의 sleep이나 retry 조정이 아니다. 수정 후 측정 전용 5회 실행과 전체 1·2-worker 및 CI 실행에서는 각 흐름의 정보 API 1회, 베이 API 2회로 일치했다. 전체 E2E는 workers 1·2·4 및 CI 설정 모두 매회 13/13 통과했다.

workers=4 전체 실행에서는 정보 API 횟수가 일부 흐름에서 2회로 관측됐다. 상세 요청은 `detail` 단계에서, 추가 요청은 `schedule` 단계에서 발생했고 모두 HTTP 200이었다. 보존한 상세 계측 `workers4-events-staged-current.json`에서 일정 화면 진입 시 `carwashesInfo` query의 `dataUpdatedAt`이 갱신되는 흐름을 확인했다. `ScheduleTemplate`이 같은 query를 `staleTime: 0` 기본값으로 구독하면서 화면 마운트 시 재검증하는 동작으로 해석한다. 이는 테스트 실패나 준비 race가 아니다. 따라서 service worker 준비 race는 제거됐지만, 모든 worker 부하에서 API 계측 횟수가 한 값으로 고정됐다고 결론 내리지 않는다. staleTime 변경은 데이터 최신성 정책 결정이므로 이번 안정성 작업에서 건드리지 않았다.

## 보존한 반복별 원본

- `workers1-current.json`, `workers2-current.json`, `workers4-current.json`: service worker 준비 대기 수정 전의 5회 흐름 원본
- `ci-round2-current.json`, `ci-round3-current.json`: CI 설정의 수정 전 5회 흐름 원본
- `workers1-warmup-current.json`: service worker 준비 대기 수정 뒤 5회 흐름 원본
- `workers1-warmup-full-current.json`, `workers2-warmup-full-current.json`, `workers4-warmup-full-current.json`, `ci-warmup-current.json`: 수정 뒤 전체 suite 계측 원본
- `workers4-events-staged-current.json` 및 `workers4-events-staged-team.json`: 4-worker 조건 요청 단계와 query cache 시점의 상세 계측
- `*-team.json`: 같은 run에서 `measure-2023-team-comparison.e2e.js`가 출력한 요청 원본
- `test-results/prompt13/`: 각 전체 실행의 Playwright artifact 경로. 성공 실행은 기본 설정상 trace를 보존하지 않는다.

`measure-2023-team-comparison.e2e.js`의 이 반복에서는 `PP2_BASE_URL`을 설정하지 않았다. 따라서 테스트 이름과 달리 2023 checkout을 비교하지 않고 현재 preview 앱의 fixture 흐름을 계수했다. 이 결과를 2023 baseline이나 기존 `11→6` 요청 감소 성과로 사용하지 않는다.

## 판정과 한계

- 전체 예약·결제 E2E는 1·2·4 workers 및 CI 기본 설정에서 반복 통과했다. 관측된 flaky retry는 없었다.
- service worker 준비 race를 제거했고 전체 E2E는 모든 worker 조건에서 반복 통과했다. 다만 workers=4에서는 일정 화면 마운트 시 stale query 재검증 때문에 일부 흐름의 Info 요청이 추가된다. 계측된 요청 수는 테스트 harness 환경의 호출 수이며 운영 응답속도나 부하 지표가 아니다.
- 예약, 인증, localStorage, route fixture는 각 테스트가 생성하는 BrowserContext 내부에 격리된다. 여러 runner 프로세스를 병렬로 실행하면 preview server와 output directory를 공유하므로 별도 포트/output 설정 없이는 안전하지 않다.
- 개발 서버나 브라우저 사용자의 실제 성능을 측정하지 않았다. React Profiler의 실제 브라우저 측정은 기존 jsdom 결과에서 뚜렷한 비용이 발견되지 않아 이번 P1 회귀 안정성 작업의 범위에서 보류했다.

## Prompt 14 최종 반복 (2026-12-05)

Playwright JSON reporter와 flow별 계측 원본을 별도 저장하고, 고정 port 및 output directory 충돌을 피하려고 각 실행을 순차 수행했다. 앱 원본은 `fe52b54e462b50df596f14e7d3c3d670584b4269`, Node `22.20.0`, Chromium `156.0.8078.4`다.

| 설정 | 반복 | Playwright 결과 | flaky/retry | Playwright 실행 시간 |
|---|---:|---|---:|---:|
| workers=4, retry=0 | 3 | 매회 13/13 통과, skip 0 | 0 | 38.0초, 42.8초, 42.7초 |
| CI 설정 (workers=2, retry=1) | 3 | 매회 13/13 통과, skip 0 | 0 | 41.1초, 42.7초, 42.7초 |

workers=4 측정 spec의 5 흐름 Info 요청 횟수는 각 반복에서 `1,1,1,1,2`, `2,2,2,1,1`, `2,2,1,1,2`였고 Bays는 매번 `2,2,2,2,2`였다. extra Info 요청은 모두 HTTP 200이며 `schedule` 또는 `back-navigation` 단계에만 나타났다. CI 설정 3회는 매회 Info `1,1,1,1,1`, Bays `2,2,2,2,2`였다.

원인은 `QueryClient`가 모듈 단위로 유지되는 동안 `BaySelectionTemplate`과 `ScheduleTemplate`이 같은 `carwashesInfo` query를 구독하고, 호출부에 `staleTime`/`refetchOnMount` override가 없어 기본 stale 판정에 따라 재마운트 때 refetch하는 동작과 일치한다. 관찰된 추가 요청은 정상 최신화 동작으로 판단한다. 실제 서비스의 cache policy는 변경하지 않았다. workers=4는 load/route timing이 달라 extra refetch가 나타날 수 있으므로 계측 요청 수가 모든 worker 조건에서 고정된다고 해석하지 않는다.

원본 파일은 같은 디렉터리의 `prompt14-workers4-r{1,2,3}-{current,team,report}.json`, `prompt14-ci-r{1,2,3}-{current,team,report}.json`이다. JSON reporter의 `expected=13`, `skipped=0`, `unexpected=0`, `flaky=0`을 각각 확인했다. 측정 spec과 함께 실행한 `measure-2023-team-comparison`의 `PP2_BASE_URL`은 설정하지 않았으므로 team 이름의 파일도 현재 앱 fixture 계수다. 과거 2023 app 측정이나 기존 11→6 비교에 사용하지 않는다. 기존 2023 종료 tag 대비 Info API 11→6 성과의 고정 flow·고정 fixture 근거는 기존 career evidence에 그대로 둔다.

## Prompt 16 측정 원본 보호

`ScheduleTemplate.profiler.test.jsx`는 일반 `npm test`에서 기존 profiler JSON을 쓰지 않는다. `PP2_PROFILER_OUTPUT`가 지정된 경로에만 결과를 저장하고, 저장 결과에는 `executionMode=explicit-profiler-measurement`와 `PP2_PROFILER_SOURCE_SHA` 또는 실행 시점 Git HEAD를 기록한다. 일반 전체 테스트 40 files/174 tests 통과 후 기존 `pp2-reservation-profiler-2026-12.json`의 SHA-256은 `58F51C2DF3F2788539DF3CBCE84CA1AA0744F9E07EC7C6036349E8B13632C307`로 유지됐다. 별도 출력 경로를 지정한 targeted run에서 실행 모드와 HEAD 기록을 확인했다.

`measure-2023-team-comparison.e2e.js` 결과에는 `targetMode`와 `targetSource`를 기록한다. `PP2_BASE_URL` 없이 실행하면 `current-preview`와 현재 Git HEAD를 표시한다. 기존 team raw는 원래 해석을 보존하고 2023 baseline으로 사용하지 않는다. 기존 11→6 측정 원본은 변경하지 않았다.

Prompt 16 privacy review normalized local Windows checkout paths in the six Playwright reporter JSON files to <repo>; test counts, retry data and timings were unchanged.
