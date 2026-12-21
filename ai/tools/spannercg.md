---
title: "SpannerCG — Enterprise Code Graph for AI Coding Agents"
category: tools
tags: [code-graph, context-engineering, token-optimization, mcp, spanner, scip, tree-sitter, enterprise, coding-agent]
source: https://github.com/cloudspannerecosystem/spannercg
updated: 2026-12-22
---

# SpannerCG

## 핵심 요약

SpannerCG는 조직의 저장소를 한 번 인덱싱하고 Google Cloud Spanner에 공유 Code Graph를 게시하여 여러 Coding Agent가 심볼, 호출 경로, 참조 및 변경 영향 범위를 MCP로 조회하도록 지원하는 오픈소스 CLI/Plugin이다. CodeGraph(colbymchenry/codegraph)에서 파생되었으며 MIT 라이선스다. 핵심 가치는 개인별 인덱싱 중복 제거와 코드 탐색 Context 절감이다. 단일 머신 실험용 Spanner Omni도 지원한다.

조사일: 2026-12-22 (KST). 기준: main commit [b4f30132](https://github.com/cloudspannerecosystem/spannercg/commit/b4f30132ff1c80596efc96154861bfd3c344b17d), package.json 0.1.19, Stars 1,266, Forks 44 (조회 당시). GitHub Releases API에는 공개 릴리스가 없었으나 2026-12-16 버전 증가 커밋 확인. Google Cloud 공식 소개는 2026-12-19 발표. 런타임 package engines는 ^22.16.0 또는 >=24.0.0.

## 해결하는 문제

대규모 멀티 저장소의 AI 개발에서 grep, glob, 파일 읽기를 반복하면 탐색 단계의 토큰과 tool call이 누적되고 변경 영향 분석도 어려워진다. 중앙 인덱싱은 여러 개발자와 Agent에게 동일한 기준 커밋의 구조적 지식을 제공한다. 다만 코드 수정/테스트/빌드 도구를 대체하지 않고 최신 브랜치의 실제 파일과 교차 검증해야 한다.

## 구현 및 데이터 흐름

아래는 README와 실제 src 구조, Spanner DDL 및 CLI 옵션에서 재구성한 논리 구조다.

```mermaid
flowchart TD
  R[Repositories / CI] --> C[Census: corpus excludes]
  C --> T[Tree-sitter extraction]
  S[SCIP compiler artifacts] --> O[SCIP overlay]
  T --> O
  O --> X[Reference resolution]
  X --> P[Graph publication]
  P --> G[Spanner: per-repo graph DBs]
  P --> K[Shared registry / symbol catalog]
  G --> M[MCP engine / repo router]
  K --> M
  M --> A[Claude Code / Codex / other agents]
  R --> D[Incremental sync]
  D --> P
```

- src/extraction: Tree-sitter WASM, language-specific extractors, SCIP overlay. SCIP 없이는 이름 기반 best-effort 해석을 사용한다. 지원 언어 전체와 컴파일러 검증 가능 언어를 구분한다.
- src/resolution: import, name matching, framework-specific reference resolution.
- src/db/schema.spanner.sql: files, file_contents, nodes, edges, unresolved_refs, project_metadata 등. edge는 source node 하위 interleaved table이고 provenance를 기록한다. 이름/qualified name 인덱스와 TOKENLIST 기반 검색을 활용한다. 원본 파일 저장은 선택적이다.
- src/registry: 공유 레지스트리, symbol catalog, job ledger. repo ID로 graph database 위치를 해석한다.
- src/graph 및 src/context: graph traversal 및 반환 Context 구성.
- src/mcp: engine, repo-router, source-provider, query pool, daemon/proxy. 주요 도구는 spannercg_explore(질문/심볼 기반 관련 소스·경로·의존 관계)와 spannercg_list_repos(접근 가능 저장소 탐색).
- terraform: Enterprise 인스턴스, catalog, IAM, keyless CI, 선택적 Cloud Run / Scheduler sync 구성.

소스 원문을 공유 DB에 저장하려면 --store-source 또는 repo 설정을 명시적으로 사용한다. --no-store-source는 symbol-only remote mode다. 따라서 clone하지 않은 저장소에서 verbatim source를 얻는 기능은 원본 접근/저장 조건에 의존한다. 구조 그래프 조회와 원문 반환을 혼동하지 않아야 한다.

## 언어 및 Agent

README의 구조 추출 지원 언어에는 TypeScript/JavaScript, Python, Go, Rust, Java, C#, VB.NET, C/C++, Kotlin, Swift, Lua, Terraform, COBOL, Vue/Svelte/Astro 등이 포함된다. SCIP compiler-verified 지원은 TypeScript/JavaScript, Python, Java, Kotlin, C#, Go, Rust, Ruby, C/C++에 한정된다. 언어별 artifact를 각각 전달하며 동일 커밋을 대상으로 생성한다. reflection, runtime DI, 동적 호출, 서비스 간 네트워크 경계 등 정적 분석 누락 가능성을 PoC에서 확인한다.

Plugin은 Antigravity, Claude Code, Codex를 지원하며 CLI installer는 Cursor, Gemini CLI, OpenCode, Hermes Agent, Kiro 등도 감지한다.

## 설치 및 운영

### 플랫폼팀

```bash
npm i -g @google-cloud/spannercg
gcloud auth application-default login
spannercg setup
cd your-repo
spannercg census
spannercg index --scip path/to/index.scip
git add spannercg.json
git commit -m "spannercg: onboard to shared graph"
# merge 후 최신 동일 커밋 SCIP로 갱신
spannercg sync --scip path/to/index.scip
spannercg status --dashboard
```

예제는 실제 SCIP 파일을 생성한 경우다. --scip 없이 index할 수 있지만 best-effort 정확도다. 기존 SCIP 그래프를 artifact 없이 갱신할 경우 guard가 기본적으로 downgrade를 거부한다. CI는 SPANNERCG_SPANNER_* 설정과 --no-local-state를 이용하여 임시 workspace에서 증분 동기화할 수 있다. repo 설정에는 repoId 및 corpus 설정만 기록하고 cloud 좌표와 자격 증명은 머신/CI 설정으로 분리한다. README의 권장 Enterprise 구성은 1~3 node autoscaling으로, 실제 비용은 리전, compute, storage, backup 및 운영에 따라 평가한다.

### 개발자

```bash
gcloud auth application-default login
spannercg connect
spannercg install
spannercg repos
```

Claude Code 플러그인:
```bash
claude plugin marketplace add cloudspannerecosystem/spannercg
claude plugin install spannercg@spannercg
```
Codex 플러그인:
```bash
codex plugin marketplace add cloudspannerecosystem/spannercg
codex plugin add spannercg@spannercg
```
Agent에서 Set up SpannerCG 후 spannercg_explore 호출을 실제 확인한다. 개발자는 databaseReader, 쓰기 운영자는 databaseUser, DB 생성 담당자는 databaseAdmin 등 필요한 최소 권한을 검토한다. instance 수준 역할 부여 시 전체 저장소 가시성이 과도하지 않은지 확인한다.

### 로컬 실험

README의 Spanner Omni 예제는 Linux x86_64 Docker host networking, 4 vCPU 및 권장 16GB RAM을 사용한다. GCP 프로젝트/ADC 없이 실험 가능하다. Omni를 먼저 시작하고 아래 명령을 실행한다.

```bash
spannercg setup --backend omni
spannercg census
spannercg index --store-source
spannercg install
```

Windows는 Windows Terminal/WSL2/Docker Desktop 환경에서 host networking 및 localhost:15000 연결, Agent MCP 프로세스의 네트워크 경계, 메모리 사용량을 검증해야 한다. 본 조사에서 Windows 구동 테스트는 수행하지 않았다. 공식 발표는 Omni Developer edition 90일 실험을 안내하므로 장기 사용 및 상업 사용 라이선스는 별도 확인한다.

## 성능 근거 및 제약

Google Cloud 2026-12-19 공식 소개는 오픈소스 저장소 대상 내부 A/B에서 표준 파일 검색 대비 최대 50% 토큰 감소, 최대 65% tool call 감소를 보고한다. 최대값이며 독립 재현 결과, 평균값 또는 SLA가 아니다. 언어/저장소 구조/모델 effort/출력 제한에 따라 편차가 발생한다.

현재 열린 이슈 사례:
- [#25](https://github.com/cloudspannerecosystem/spannercg/issues/25): Omni 다중 hop 조회의 full scan과 지연 보고.
- [#28](https://github.com/cloudspannerecosystem/spannercg/issues/28): Rust SCIP impl method 파싱 문제.
- [#29](https://github.com/cloudspannerecosystem/spannercg/issues/29): stateless sync에서 Rust macro 호출 누락 보고.

이슈는 보고 상태이며 모든 환경에서 재현되었다거나 수정 완료되었다는 의미는 아니다.

## 비교 및 적용 판단 (분석)

| 방식 | 장점 | 제약 |
|---|---|---|
| grep / ripgrep / 파일 읽기 | 설치 부담 적고 실제 checkout에 직접 접근 | 여러 hop 탐색 시 반복 호출 및 Context 사용 |
| 원본 CodeGraph | 파생 프로젝트의 출발점; 개인 로컬 탐색 대안 검토 가치 | 현재 버전의 기능/성능은 별도 검증 필요 |
| SpannerCG | 공유 인덱싱, 레지스트리, CI sync, compiler-aware graph | Spanner 비용, IAM, 최신성, 정적 분석 한계, 초기 버전 |
| SpannerCG + Omni | GCP 없이 단일 머신 실험 | Docker 자원, 라이선스 및 네트워크 제약 |

업무 효율 개선 PoC로 여러 .NET/C# 프로젝트에 대해 Roslyn/MSBuild 기반 SCIP artifact 생성 가능성을 검증하고, Claude Code/Codex에서 동일 모델·effort·task를 고정하여 기존 검색과 비교한다. 동일 기준 commit으로 실제 함수 흐름, 영향 파일, 테스트 후보를 정답 세트와 대조하고 input/cache/output tokens, tool calls, wall time, 정확도, 인덱싱 시간 및 운영비를 기록한다. TeamCity merge 후 sync를 적용하는 방안은 제안이며 통합 테스트되지 않았다.

손익 기준(제안): 월 절감된 모델 입력/캐시 토큰 비용과 탐색 시간 가치를 월 Spanner/CI/운영비와 비교한다. 소수의 작은 repo라면 기존 파일 검색이나 로컬 그래프가 경제적일 수 있다.

보안: 중앙 그래프 자체에 민감한 심볼/경로가 포함된다. 원문 저장은 정보보안 승인 후 활성화하고 secrets, generated/fixture 파일 제외 범위, 데이터 리전, IAM, repo별 권한 분리, 삭제 및 보존 정책을 점검한다. MCP 조회 결과가 Agent 모델에 전달되는 것은 별도 데이터 경계이며 사내 Spanner 보관만으로 외부 모델 전송 방지가 보장되지는 않는다. 실제 테스트 및 가격 산정은 수행하지 않았다.

## 참고 자료

- [GitHub 원본 및 README](https://github.com/cloudspannerecosystem/spannercg)
- [Google Cloud 공식 발표 (2026-12-19)](https://cloud.google.com/blog/products/databases/cut-ai-coding-agent-token-costs-with-code-graphs-on-spanner)
- [Google Codelab](https://codelabs.developers.google.com/spannercg-code-graphs-ai-agents)
- [Agent 가이드](https://github.com/cloudspannerecosystem/spannercg/blob/main/using-spannercg.md)
- [Repo 운영](https://github.com/cloudspannerecosystem/spannercg/blob/main/repo-management.md)
- [SCIP build recipes](https://github.com/cloudspannerecosystem/spannercg/tree/main/docs/examples/scip-build-recipes)
- [SCIP](https://github.com/sourcegraph/scip)
- [Spanner schema](https://github.com/cloudspannerecosystem/spannercg/blob/main/src/db/schema.spanner.sql)
- [CLI 구현](https://github.com/cloudspannerecosystem/spannercg/blob/main/src/bin/codegraph.ts)
- [Terraform](https://github.com/cloudspannerecosystem/spannercg/tree/main/terraform)
- [Spanner Graph](https://docs.cloud.google.com/spanner/docs/graph/overview)
- [Omni editions](https://docs.cloud.google.com/spanner-omni/editions-overview)
- [CodeGraph upstream](https://github.com/colbymchenry/codegraph)
