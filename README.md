# wiki

> **jaywapp (Junyoung Park)** 의 개인 위키입니다.
> 개발 경험, 기술 정리, 프로젝트 메모 등을 기록합니다.

> 🌐 **Web Wiki:** https://jaywapp-wiki.vercel.app/

---

## 목차

- [github/repo-structure.md](github/repo-structure.md) — GitHub 레포지토리 구조 및 역할
- [git/monorepo-subtree.md](git/monorepo-subtree.md) — Git Subtree로 모노레포 구성하기
- [tools/](tools/) — 개발 도구 및 트러블슈팅
- [dotnet/](dotnet/) — .NET / WPF
- [teamcity/](teamcity/) — TeamCity / CI·CD
- [ue5/](ue5/) — Unreal Engine 5 / 빌드 환경
- [soccer/fconline-player-images.md](soccer/fconline-player-images.md) — FC Online(NEXON Open API) 선수 이미지 URL·대체 순서·이용약관 요점
- [architecture/](architecture/) — 아키텍처
- [deep-research/](deep-research/) — 심층 리서치
- [idea/](idea/README.md) — 서비스·기능·업무 개선·개발 프로젝트 아이디어 백로그
- [React Native Android APK 업데이트 검증](docs/react-native-android-update-notes.md) — API별 서명 확인, 접근성 busy 상태, 릴리즈 자산과 검증 근거

## AX / AI

기존 `ai-workflow/`와 `ax/` 자료를 하나의 영역으로 통합했습니다.

- [ai/](ai/README.md) — AX / AI 통합 인덱스
- [ai/news/](ai/news/) — AI·에이전트 생태계 소식과 업데이트
- [ai/tips/](ai/tips/) — 설정, 운영, 토큰·비용 최적화, 문제 해결
- [Claude Code 세션의 고정 비용 재기와 줄이기](ai/tips/claude-code-session-fixed-cost.md) — 첫 요청에 실리는 지시 파일·에이전트·스킬·MCP 도구 이름을 새 프로세스로 재는 법, 측정으로 확인한 동작, 줄이는 순서
- [ai/harness/](ai/harness/) — Claude/Codex 등 모델·에이전트 실행 하니스와 워크플로우
- [Claude Code 다중 세션 운영](ai/harness/claude-code-multi-session-lead-worker.md) — 팀장·담당자 세션 구조, wt 실행 패턴, 환경 변수·신뢰·메시지 함정
- [station 허브 조립 설명서](ai/harness/station-hub-first-day-guide.md) — 허브에서 처음 일하는 사람용. 폴더 구성, 금지 사항, 과업 세션 8단계를 그림과 순서로 정리
- [ai/tools/](ai/tools/) — 에이전트 도구·MCP·프레임워크·오픈소스 분석
- [ai/skills/](ai/skills/) — Agent Skill 및 작업 능력 확장
- [ai/research/](ai/research/) — 비교·검토·심층 분석
- [기타 AX/AI 자료](ai/README.md#categories) — `etc/` 범주. 해당 폴더는 아직 만들지 않았다.

## 디자인 자료

- [design/gaudi/brief.md](design/gaudi/brief.md) — GAUDI 사내 업무 허브 랜딩 페이지 디자인 브리프
- [design/gaudi/copy.md](design/gaudi/copy.md) — GAUDI 사내 업무 허브의 화면 구조·카피·상태 문구 가이드
- [design/gaudi/designs/](design/gaudi/designs/) — 디자인 시스템 분석

## 기획/설계

- [위키 웹 리더 운영 안내](docs/wiki-reader-guide.md) — 공개 사이트 배포·갱신 절차와 Git 자동 배포 연결 순서
- [워크스페이스 하네스 분석](docs/workspace-harness-analysis.md) — Codex·Claude 실제 기능, 로컬 근거와 규칙 충돌 조사
- [워크스페이스 하네스 설계 초안](docs/workspace-harness-design.md) — 권장 구조와 단일 프로젝트 질문·응답 검증 절차
- [워크스페이스 하네스 작업 계획](docs/workspace-harness-tasks.md) — 병렬 조사 결과와 다음 구현 작업
- [워크스페이스 하네스 구현 진행](docs/workspace-harness-execution-tasks.md) — 읽기 전용 왕복 검증과 관리 하네스 후속 구현
- [Windows Terminal 멀티 프로젝트 설정](docs/windows-terminal-workspace-guide.md) — 오케스트레이터와 프로젝트 터미널 배치·사용법
- [Windows RN·Expo Android 긴 경로 오류](docs/windows-react-native-path-length.md) — 짧은 검증 경로, 순차 복사·설치와 소스·APK 비교 절차
- [Expo·RN 아이콘 barrel이 번들을 키울 때](docs/react-native-metro-icon-barrel-shims.md) — Metro resolveRequest shim, 생성기·동기화 테스트, 소스맵 크기 집계
- [로딩 상태가 만드는 재조회 무한 반복](docs/react-loading-state-refetch-loops.md) — 렌더마다 새 access 객체, 로딩 중 비우는 hook, 마운트 중복 재조회와 찾는 법
- [Supabase Auth Admin과 기존 프로필 연결](docs/supabase-auth-admin-profile-linking.md) — INSERT 이후 서버 metadata UPDATE 순서, 신뢰 경계와 재연결 방지 검사
- [docs/superpowers/specs/2026-06-12-ad-revenue-app-factory-design.md](docs/superpowers/specs/2026-06-12-ad-revenue-app-factory-design.md) — 광고 수익 앱 공장 설계

## 관련 링크

- GitHub: [@jaywapp](https://github.com/jaywapp)
- 프로젝트 목록: [Projects](https://github.com/jaywapp/Projects)
- 블로그: [jaywapp.tistory.com](https://jaywapp.tistory.com/)
- 위키 웹: [jaywapp-wiki.vercel.app](https://jaywapp-wiki.vercel.app/)
- 위키 저장소: [wiki](https://github.com/jaywapp/wiki)
