# wiki 문서 규칙

- 웹 리더 실행 안정성: [분석](runtime-hardening-analysis.md) · [설계](runtime-hardening-design.md) · [작업](runtime-hardening-tasks.md)
- 웹 리더 검색·수집 성능: [분석](reader-search-sync-perf-analysis.md) · [설계](reader-search-sync-perf-design.md) · [작업](reader-search-sync-perf-tasks.md)
- 웹 리더 읽기 흐름·첫 로딩: [분석](reader-reading-flow-analysis.md) · [설계](reader-reading-flow-design.md) · [작업](reader-reading-flow-tasks.md)

## 위키 웹 리더

- 업데이트 페이지: [분석](wiki-updates-analysis.md) · [설계](wiki-updates-design.md) · [작업](wiki-updates-tasks.md)

- [분석](wiki-reader-analysis.md) · [설계](wiki-reader-design.md) · [작업 계획](wiki-reader-tasks.md)
- [화면 콘셉트 비교](ux-concepts/wiki-reader/index.html)
- [카탈로그 추가 디자인 비교](ux-concepts/wiki-reader/catalog-index.html)
- 자동 배포: [분석](wiki-reader-auto-deploy-analysis.md) · [설계](wiki-reader-auto-deploy-design.md) · [작업](wiki-reader-auto-deploy-tasks.md)
- [웹 리더 운영·문서 갱신 안내](wiki-reader-guide.md)

이 디렉터리는 `D:\\work\\wiki\\docs\\`에 있는 프로젝트 관련 문서의 기준 위치입니다.

## 문서 작성 규칙

- 요구사항이 부족하거나 모호하면 구현 전에 질문을 모아 확인하고, 답변·근거·가정을 `*-analysis.md`에 기록합니다.
- 확정 설계는 `*-design.md`, 실행 순서는 `*-tasks.md`에 기록합니다.
- `*-tasks.md`의 모든 작업에는 `owner`, `model`, `effort`, `depends_on`, `parallel_group`, `verification`, `status`를 지정합니다.
- 독립 작업은 같은 오케스트레이터의 Codex 서브에이전트로 병렬 실행하고, 공유 파일·스키마를 변경하는 작업은 순차 실행합니다.
- 웹 페이지나 주요 UX/UI 변경은 `docs/ux-concepts/<slug>/concept-01..03`의 서로 다른 콘셉트 샘플을 먼저 제시하고 사용자 선택을 받은 뒤 구현합니다.
- UX/UI 작업에는 `impeccable`과 `design-taste-frontend` 스킬을 적용합니다.
- Vercel은 웹 프리뷰·호스팅 기본값이며, 동적 데이터·인증·스토리지는 Supabase를 우선 검토합니다. 실제 배포는 명시적 요청이 있을 때만 수행합니다.
- 시크릿·토큰·키·`.env` 값은 문서·로그·커밋에 기록하지 않습니다.

이 저장소의 기존 문서 인덱스와 생성 규칙이 있으면 그 규칙을 우선하며, 기존 파일을 덮어쓰지 않습니다.

## 로컬 터미널 작업 공간

- [사용법](windows-terminal-workspace-guide.md)
- [분석](windows-terminal-workspace-analysis.md)
- [설계](windows-terminal-workspace-design.md)
- [작업 계획](windows-terminal-workspace-tasks.md)

## Android 네이티브 빌드

- [Windows RN·Expo 긴 경로 오류](windows-react-native-path-length.md) — 짧은 경로에서 재빌드하고 소스·설정·ABI·서명을 확인하는 절차. Android API 36 방문자 검사 42개 통과.

## 워크스페이스 오케스트레이션 하네스

- [분석](workspace-harness-analysis.md) — 확인 기능·로컬 근거·미확인 사항
- [설계 초안](workspace-harness-design.md) — 작업 전달·질문·응답·결과 회수
- [작업 계획](workspace-harness-tasks.md) — 조사 완료 기준과 후속 구현 의존성
- [구현 재개 분석](workspace-harness-execution-analysis.md) · [설계](workspace-harness-execution-design.md) · [진행 상태](workspace-harness-execution-tasks.md) — 별도 workspace-harness 프로젝트의 구현·검증
