# 뽀득뽀득 — USER 프론트엔드

셀프세차장 탐색부터 베이 선택, 예약 시간 지정, 결제 결과 확인까지 이어지는 모바일 중심 웹 서비스입니다. 카카오 테크 캠퍼스 1기 팀 프로젝트로 시작했고, 이 저장소에는 팀 프로젝트 구현과 개인 개선 내용을 함께 담고 있습니다.

[![CI](https://github.com/minjuko/ppodeuk-user-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/minjuko/ppodeuk-user-frontend/actions/workflows/ci.yml)

## 프로젝트 개요

| 구분 | 내용 |
|---|---|
| 팀 프로젝트 | 2023.09.14–2023.11.17 · 프론트엔드 3명, 백엔드 3명 |
| 담당 역할 | 사용자 예약 흐름, API 연동, 세차장 상세·리뷰·지도 UI 일부 |
| 개인 개선 | 예약 상태·시간 규칙, TanStack Query 서버 데이터 캐시 관리, 인증·결제 오류 경계, 테스트·CI, 반응형·접근성, 재현 문서 보완 |
| 팀 성과 | 카카오 테크 캠퍼스 1기 신규 서비스 개발 프로젝트 대상 |

팀 백엔드와 사업자용 서비스는 별도 저장소의 구현입니다. 세부 구조와 검증 범위는 [관련 문서](docs/architecture.md)를 참고하세요.

## 주요 기능 및 화면

<table>
  <tr>
    <td width="50%" align="center" valign="top"><img src="docs/assets/readme/01_nearby_search.png" alt="지도와 세차장 목록에서 주변 세차장을 검색하는 화면" width="100%" /><br /><sub>주변 세차장 탐색</sub></td>
    <td width="50%" align="center" valign="top"><img src="docs/assets/readme/03_bay_selection.png" alt="예약할 수 있는 세차 베이를 선택하는 화면" width="100%" /><br /><sub>베이 선택</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top"><img src="docs/assets/readme/02_reservation_time.png" alt="예약 날짜와 시작 시간, 이용 시간을 선택하는 화면" width="100%" /><br /><sub>날짜·시간 선택</sub></td>
    <td width="50%" align="center" valign="top"><img src="docs/assets/readme/payment_start.png" alt="결제 시작 화면" width="100%" /><br /><sub>결제 진행</sub></td>
  </tr>
</table>

## 기술 스택

- **화면:** React 18, JavaScript, Vite, Tailwind CSS, React Router 7
- **상태와 API:** Redux Toolkit, Redux Persist, TanStack Query, Axios, REST API
- **인증·지도:** 서버 발급 Bearer 토큰, Kakao Maps JavaScript SDK
- **검증:** Vitest, Testing Library, Playwright, axe-core, MSW, ESLint, TypeScript 검사
- **서버 연동 대상:** Spring Boot, MariaDB (별도 백엔드 저장소)

## 담당 역할 및 핵심 구현

### 팀 프로젝트 당시 담당

- 사용자 예약 흐름(세차장·베이·날짜·시간 선택)과 백엔드 API 연동을 담당하고, 세차장 상세·리뷰·지도 UI 일부를 구현했습니다.

### 개인 후속 개선

- **예약 의존 상태:** 세차장·베이·날짜·시각이 바뀔 때 무효가 된 하위 선택과 결제 TID를 초기화합니다. URL의 식별자와 저장된 예약 상태도 동기화합니다.
- **예약 시간:** 영업시간, 현재 시각, 기존 예약을 바탕으로 예약 슬롯을 계산합니다. 예약 구간은 `[시작, 종료)`로 비교해 겹침은 막고 바로 이어지는 예약은 허용합니다.
- **서버 데이터 캐시:** TanStack Query로 세차장 정보 Query Key를 통합하고 ID 형식을 정규화했습니다. 예약 단계 간 캐시를 재사용하면서 변경 가능성이 높은 예약 가용성 조회는 별도 캐시 범위로 관리합니다.
- **결제 경계:** 가격 응답의 기본 형식, 결제 준비의 TID, redirect URL, callback 값, 승인 응답을 확인합니다. 승인 요청 중 UI 중복 입력을 막고 결제 실패 시 예약 선택 상태를 보존합니다.
- **인증·오류:** 서버 발급 Authorization 값을 전달하며 401이면 token과 인증 상태를 정리하고, 5xx·네트워크 오류는 token을 보존해 재확인 안내로 보냅니다.
- **모바일·접근성:** 검색 목록 바텀시트는 터치 핸들과 키보드 버튼으로 열고 닫습니다. Playwright에서 대표 viewport, 주요 흐름과 axe WCAG 2.1 A/AA 자동 검사를 확인합니다.
- **자동화 검증:** Vitest와 Playwright E2E, lint, typecheck, production/demo/E2E build, production bundle의 demo fixture 격리 검사를 CI에서 실행합니다.

## 실행 방법

Node.js 22.20.x와 npm 10.9.x를 사용합니다.

```bash
npm ci
npm run dev
```

`VITE_API_BASE_URL` 등 `VITE_` 접두 환경변수는 빌드 결과에 포함될 수 있어 비밀값을 넣으면 안 됩니다. 실제 API 모드는 로컬 백엔드 주소와 별도 지도 JavaScript 키 설정이 필요합니다. 백엔드 없이 화면을 확인하려면 다음 데모 명령을 사용합니다.

```bash
npm run dev:mock
npm run build:demo:local
npm run preview:demo
```

MSW 데모 계정·fixture와 데모 결제는 로컬 확인용이며 실제 예약이나 결제가 발생하지 않습니다. 전체 로컬 스택은 [재현 안내](docs/local-reproduction.md)를 참고하세요.

주요 검사 명령:

```bash
npm run lint
npm run typecheck
npm test -- --reporter=dot
npm run test:e2e
npm run build
```

## 테스트 및 검증

| 확인 항목 | 결과 |
|---|---|
| Vitest | **39개 파일, 173개 테스트 통과** |
| Playwright | **Chromium E2E 12개 통과** |
| axe-core | 예약·결제 주요 화면의 WCAG 2.1 A/AA 규칙 자동 검사 통과 |
| 빌드 및 정적 검사 | lint, typecheck, production/demo/E2E build, production bundle의 demo fixture 격리 검사 통과 |
| 최신 GitHub Actions | **#116 성공** — [최신 HEAD CI 실행 결과](https://github.com/minjuko/ppodeuk-user-frontend/actions/runs/46891818102) |
| Production dependency audit | **취약점 0건** (`npm audit --omit=dev`) |

Playwright는 MSW fixture 기반이며 실제 운영 백엔드·PG 승인·실기기 접근성을 검증한 결과는 아닙니다. 주요 개선은 Query Key 통합, ID 정규화, 예약 가용성 캐시 분리와 단계 간 캐시 재사용입니다. 기존 로컬 5회 측정의 정보 API 합계 11→6회는 반복별 원본이 없는 요약이므로 대표 정량 성과로 강조하지 않습니다. 상세 기록은 [개선·검증 기록](docs/ppodeuk-frontend-improvement-2026-12.md)에 있습니다.

`carouselimage1.jpg`의 Git 파일 크기 106,998B→66,413B(37.93% 감소)는 보조 근거입니다. HTTP 전송량이나 페이지 로딩 시간 개선을 뜻하지 않습니다. 전체 `npm audit` 65건은 개발 도구 유지보수 과제로 구분하며 production dependency audit과 분리합니다. 최신 코드 변경과 근거의 한계는 [2026-12 개선 기록](docs/ppodeuk-frontend-improvement-2026-12.md)과 [커리어 근거](docs/ppodeuk-career-evidence.md)를 참고하세요.

## 관련 문서

- [시스템 구조와 실행 모드](docs/architecture.md)
- [예약·결제 안정화 설계](docs/refactoring.md)
- [로컬 전체 스택 재현](docs/local-reproduction.md)
- [배포·운영 안내](docs/deployment-operations.md)
- [PP10 Repository·보안 감사](docs/pp10-repository-audit.md)

관련 저장소: [사업자용 프론트엔드](https://github.com/minjuko/ppodeuk-owner-frontend) · [백엔드](https://github.com/minjuko/ppodeuk-backend)
