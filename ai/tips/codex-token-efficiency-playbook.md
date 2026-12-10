---
title: Codex Token Efficiency Playbook
category: tips
tags:
  - codex
  - token-optimization
  - context-engineering
  - agents-md
  - usage-monitoring
  - harness
source:
  - https://openai.com/index/unrolling-the-codex-agent-loop/
  - https://developers.openai.com/cookbook/examples/gpt-5/codex_prompting_guide
  - https://github.com/SeanXiao/codex-scope
  - https://github.com/Anish-Mndhr/codex-usage-monitor
  - https://github.com/xiufengsun/TokenTracker
  - https://github.com/giuliastro/token-harness
updated: 2026-12-10
---

# Codex Token Efficiency Playbook

> Codex의 토큰 사용량을 줄이려면 프롬프트 문장을 짧게 만드는 데 그치지 말고, 매 요청에 포함되는 Context·도구 정의·이전 대화·명령 출력을 통제하고 작업당 비용을 측정해야 한다.

## 한줄 요약

**AGENTS.md 최소화 + 필요한 정보만 읽기 + 작업 계약 명확화 + 불필요한 Tool/MCP 제거 + 세션 경계 관리 + 실제 토큰 계측**을 기본 운영 규칙으로 삼는다. 멀티 에이전트와 자동 압축은 무조건 켜는 최적화가 아니라 비용 대비 효과를 측정한 뒤 적용한다.

## 1. Codex에서 토큰이 소비되는 지점

OpenAI의 Codex agent loop 설명에 따르면 모델은 사용자 입력만 받는 것이 아니다. 이전 대화, 도구 호출과 도구 결과가 이어서 다음 모델 요청의 입력에 포함된다. Codex가 도구를 호출하고 결과를 다시 모델에 전달하는 과정이 반복되므로, 긴 명령 출력과 불필요한 도구 왕복은 Context를 키운다.

주요 입력 비용 항목은 다음과 같다.

- 시스템/개발자 지침 및 AGENTS.md
- 대화 이력과 이전 Tool Call/Result
- MCP 및 내장 도구의 정의·스키마
- 파일 Read, Search, Shell 명령 결과
- 빌드·테스트 로그와 반복 조회 결과
- 서브에이전트에 전달하거나 반환받는 Context

따라서 프롬프트를 짧게 쓰는 것만으로는 충분하지 않다. **모델 요청에 실제로 들어가는 전체 Context를 관리**해야 한다.

## 2. 바로 적용할 운영 규칙

### 2.1 AGENTS.md를 계층화한다

항상 적용해야 하는 규칙만 상위 지침에 남긴다.

| 위치 | 포함할 내용 |
|---|---|
| 사용자 전역 지침 | 공통 선호, 보안·안전 원칙, 범용 작업 규칙 |
| 저장소 루트 AGENTS.md | 프로젝트 개요, 핵심 제약, 빌드·테스트 명령, 디렉터리 안내 |
| 하위 AGENTS.md | 해당 모듈에만 적용되는 규칙 |
| 별도 문서 | 상세 설계, 긴 예제, 운영 매뉴얼 |
| Skill | 특정 종류의 작업에서만 필요한 절차 |

- 중복 규칙을 여러 파일에 복사하지 않는다.
- AGENTS.md에서 긴 문서를 통째로 인라인하지 말고 필요할 때 읽도록 경로와 읽기 조건을 안내한다.
- Codex가 실제로 어떤 지침을 읽는지 확인하고, 오래되거나 중복된 규칙을 제거한다.
- 지침 파일은 짧게 만드는 것 자체가 목적이 아니다. 누락으로 재작업이 늘지 않도록 필수 제약은 보존한다.

Codex의 지침은 전역·저장소·하위 디렉터리 단위로 적용될 수 있으므로, 규칙의 적용 범위에 맞춰 배치한다.

### 2.2 요청을 작업 계약으로 작성한다

요청에는 다음 항목을 명시한다.

1. 목표와 완료 조건
2. 수정 허용 범위
3. 지켜야 할 제약과 변경 금지 영역
4. 필요한 조사 범위
5. 실행할 테스트
6. 최종 보고 형식

예시:

```text
목표: 로그인 오류 수정

범위:
- src/auth/AuthService.cs
- src/api/LoginController.cs

제약:
- 기존 API 계약 유지
- 무관한 리팩터링 금지
- 관련 파일 외 수정 금지

절차:
1. 관련 코드와 호출부만 확인
2. 원인을 설명하고 최소 수정
3. 관련 테스트 실행

완료 조건:
- 관련 테스트 통과
- 변경 파일과 이유 보고
- 실패 테스트가 있으면 실패 원인만 상세 보고

탐색 중간 결과와 성공 로그는 최종 답변에 반복하지 않는다.
```

작업 범위와 완료 조건을 명확히 하면 무관한 탐색, 과도한 수정, 확인 질문과 재작업을 줄이는 데 도움이 된다.

### 2.3 필요한 파일과 출력만 읽는다

- 파일 전체보다 관련 함수·타입·호출부를 우선 확인한다.
- 대형 로그는 실패 구간, 오류 주변 문맥, 마지막 요약을 우선 제공한다.
- 검색 결과는 상위 N개로 제한하고, 필요한 후보만 상세 조회한다.
- 동일 명령을 반복 실행할 때 이전 결과 전체 대신 변경분을 비교한다.
- 단, 첫 실패 원인 분석에는 충분한 로그를 제공한다. 처음부터 과도하게 자르면 재실행 비용이 생긴다.
- Shell 출력 축약 시 종료 코드와 실패 의미가 보존되는지 확인한다.

### 2.4 세션 수명을 관리한다

- 서로 무관한 작업으로 전환할 때는 새 세션을 시작한다.
- 동일 작업을 계속하지만 대화와 Tool Output이 누적되면 `/compact`를 사용한다.
- 작업을 넘겨야 하면 목표, 수정 파일, 결정 사항, 테스트 결과, 남은 작업을 짧은 handoff로 남긴다.
- 새 세션에서 기존 대화 전체를 다시 붙이지 말고 handoff와 필요한 파일만 전달한다.
- Codex의 `/usage`, `/usage daily`, `/usage weekly`로 사용 추세를 확인한다.

Compaction은 과거 Context를 요약해 이어가는 수단이지, 무제한으로 긴 세션을 유지하는 전략은 아니다. 압축 후 핵심 제약과 검증 상태가 보존됐는지 확인한다.

### 2.5 Tool과 MCP를 정리한다

도구가 많을수록 모델이 선택할 수 있는 도구 정의와 스키마가 커질 수 있다.

- 현재 프로젝트에서 쓰지 않는 MCP 서버는 비활성화한다.
- 같은 기능을 제공하는 MCP를 여러 개 중복 연결하지 않는다.
- 단순한 로컬 조회를 위해 무거운 MCP를 호출하지 않는다.
- 모델이 선택할 필요가 없는 고정 절차는 Skill/스크립트/Hook으로 처리하는 방식을 검토한다.
- Tool 호출 결과는 구조화된 요약과 필요한 근거만 반환한다.

단, MCP를 제거해도 실제 요청에 포함되는 스키마가 줄었는지 계측해야 한다. 도구 수만 줄었다고 토큰 절감량을 단정하지 않는다.

## 3. 모델·서브에이전트 운영

### 3.1 작업 난이도에 맞는 모델과 reasoning effort

- 단순 검색·문서 수정·보일러플레이트: 낮은 비용의 설정부터 시도
- 일반 기능 구현: 기본 설정으로 시작
- 복잡한 디버깅·아키텍처·고위험 변경: 더 높은 추론 설정을 사용
- 테스트 실패나 재작업이 반복되면 더 강한 모델/추론 설정으로 전환

항상 낮은 설정이 경제적인 것은 아니다. 한 번의 성공 비용이 아니라 **완료된 작업당 총사용량**으로 판단한다.

### 3.2 서브에이전트는 선택적으로 사용한다

서브에이전트는 별도 Context에서 조사할 수 있어 메인 Context 오염을 줄일 수 있지만, 별도 호출·Context 복제·결과 통합 비용이 발생한다.

적합한 경우:
- 독립적인 조사와 분석이 병렬로 가능한 작업
- 대형 로그·코드베이스 탐색처럼 중간 결과가 큰 작업
- 파일 소유권을 명확하게 분리할 수 있는 다중 작업

부적합한 경우:
- 단일 파일의 작은 수정
- 의존성이 강한 순차 작업
- 메인 에이전트가 모든 결과를 다시 읽고 재검증해야 하는 작업

서브에이전트에는 목표, 범위, 금지사항, 산출물, 완료 조건을 전달하고, 메인에는 원문 전체가 아닌 결론·파일 경로·근거·테스트 결과를 반환하도록 한다.

## 4. 추천 도구

도구는 토큰을 자동으로 절약한다고 가정하지 말고, 먼저 사용량과 Context를 관찰하는 데 활용한다.

| 도구 | 주요 기능 | 추천 용도 |
|---|---|---|
| [Codex Scope](https://github.com/SeanXiao/codex-scope) | Codex 요청별 토큰 계측, Context 재구성·분류, Continue Card | Context가 커지는 원인 분석 |
| [codex-usage-monitor](https://github.com/Anish-Mndhr/codex-usage-monitor) | Codex 세션 JSONL, 토큰·캐시·Context·모델·사용량 표시, Stop Hook | 가벼운 CLI 계측 |
| [TokenTracker](https://github.com/xiufengsun/TokenTracker) | 여러 AI 코딩 도구의 로컬 사용량·비용 대시보드 | 여러 도구를 함께 사용하는 경우 |
| [Token Harness](https://github.com/giuliastro/token-harness) | 코딩 에이전트 Context/Tool Output 최적화와 효과 측정 | Optimizer를 연결하고 효과를 검증하는 경우 |

### Codex Scope

Codex 세션 데이터에서 모델 호출별 토큰 사용량을 확인하고, 실제 Context에 무엇이 포함됐는지 범주별로 살펴볼 수 있다. 새 세션으로 넘어가기 위한 Continue Card도 제공한다.

- 저장소: https://github.com/SeanXiao/codex-scope
- 로컬 `~/.codex/sessions` 및 관련 SQLite 상태를 분석하는 방식
- README 기준 Windows 패키지와 실행 스크립트 제공
- 프롬프트를 외부로 전송하지 않는 로컬 분석 방식이라고 프로젝트가 설명한다.

**평가: 가장 먼저 시험할 도구.** 토큰 절약 규칙을 추가하기 전에 어떤 Context가 입력을 차지하는지 확인하기 좋다. 비공식 커뮤니티 도구이므로 설치 파일과 권한, 로컬 로그 접근 범위를 검토한다.

### codex-usage-monitor

Codex CLI의 rollout JSONL을 읽고 토큰 종류, 모델, reasoning effort, cache hit rate, Context 사용량을 보여주는 경량 모니터다. SQLite에 정규화해 저장하고 Stop Hook으로 턴 종료 후 사용량을 표시하는 기능을 제공한다.

- 저장소: https://github.com/Anish-Mndhr/codex-usage-monitor
- API-equivalent 비용은 추정치이므로 실제 구독 한도나 청구액과 혼동하지 않는다.

### TokenTracker

Codex 외에도 여러 AI 코딩 도구를 함께 사용하는 경우 통합 대시보드 후보로 검토할 수 있다.

- 저장소: https://github.com/xiufengsun/TokenTracker
- 로컬 우선 사용량·비용 추적을 표방한다.
- 지원 도구 수와 플랫폼별 최신 지원 상태는 설치 전 릴리스에서 확인한다.

### Token Harness

반복되는 Tool Output, 불필요한 Context, Optimizer 효과를 측정하는 방향의 프로젝트다.

- 저장소: https://github.com/giuliastro/token-harness
- 토큰 감소율, 구독 사용량, 실제 API 청구 비용은 서로 다른 지표다. 프로젝트의 측정 정의를 구분해서 읽는다.
- Codex 단독 사용자에게 필수 도구라기보다 여러 에이전트의 최적화 정책을 실험할 때 적합하다.

## 5. 권장 Token Efficiency Harness

처음부터 복잡한 멀티 에이전트 시스템을 구축할 필요는 없다. 아래처럼 측정 → 정책 적용 → 재측정하는 작은 Harness부터 시작한다.

```mermaid
flowchart TD
    A[작업 요청] --> B[Task Classifier]
    B --> C[작업 범위와 위험도 결정]
    C --> D[필요한 AGENTS / Skill만 적용]
    D --> E[Codex 실행]
    E --> F[Tool Output 필터링 및 검증]
    F --> G[테스트와 결과 검증]
    G --> H[Usage Ledger 기록]
    H --> I{Context 과다 또는 작업 종료?}
    I -->|동일 작업 지속| J[핵심 상태 Compact]
    I -->|다른 작업| K[새 세션 + Handoff]
    J --> E
    K --> A
```

### 최소 구성요소

1. **Task Classifier**: 단순/일반/복잡/고위험으로 분류한다.
2. **Instruction Loader**: 작업 범위에 맞는 AGENTS.md와 Skill만 사용한다.
3. **Output Guard**: 로그와 검색 결과를 제한하되 오류·종료 코드·근거는 보존한다.
4. **Session Handoff**: 결정·변경 파일·테스트·남은 작업을 저장한다.
5. **Usage Ledger**: 세션·턴·모델별 실제 사용량을 기록한다.

### 측정 KPI

- 작업당 총 input/output token
- cached input과 uncached input
- reasoning token
- Tool 호출 수와 Tool Output 크기
- 세션/턴 수
- 완료된 작업 수와 성공률
- 작업당 토큰 = 전체 사용 토큰 / 완료된 작업 수
- 최적화 적용 전후 재시도율과 테스트 통과율

구독형 사용량, API 청구 비용, Context Window 점유율은 서로 다른 지표다. 이를 하나의 비용 숫자로 합치지 않는다. 캐시된 입력도 모델 요청의 Context에는 포함될 수 있으므로, Context 크기와 실제 과금/사용량을 별도로 관찰한다.

## 6. 도입 순서와 판단

| 단계 | 적용 항목 | 판단 |
|---|---|---|
| 1 | AGENTS.md 정리, 작업 계약 프롬프트, 세션 경계 | 바로 적용 가능 |
| 2 | Codex Scope 또는 usage monitor 설치 | 바로 적용 가능 |
| 3 | 반복 로그·검색 결과의 출력 제한과 handoff | 바로 적용 가능 |
| 4 | 모델/effort 라우팅과 선택적 subagent | PoC 가치 있음 |
| 5 | Hook 기반 자동 Rewrite, Context Cache, Knowledge Graph | 측정 후 PoC |

**권장 시작점:** Codex Scope로 최근 세션 3~5개를 분석하고, 입력 토큰 상위 요청의 원인을 분류한다. AGENTS.md, Tool Output, 대화 이력, MCP 정의 중 무엇이 가장 큰지 확인한 뒤 한 가지 정책만 변경해 같은 유형의 작업으로 비교한다.

최적화 전후에는 동일하거나 유사한 난이도의 작업을 사용하고, 품질·완료율·재시도 횟수도 함께 기록한다. 토큰만 줄고 작업 실패가 늘면 성공적인 최적화로 보지 않는다.

## 장점

- 프롬프트 길이만이 아닌 전체 Context 구성 요소를 관리한다.
- 사용량을 실제 Codex 세션 기록으로 분석할 수 있다.
- 복잡한 멀티 에이전트 도입 전에 저비용 운영 규칙부터 적용할 수 있다.
- 도구·모델 선택을 감이 아닌 작업당 사용량으로 개선할 수 있다.

## 단점 및 한계

- 사용량 모니터는 대개 관찰 도구이며 그 자체로 모델 토큰을 줄이지 않는다.
- 로컬 세션 로그에는 코드 경로, 프롬프트, 내부 정보가 들어갈 수 있으므로 접근 권한과 보관 정책을 확인해야 한다.
- 자동 출력 축약은 진단 근거를 훼손할 수 있다.
- 서브에이전트와 요약 호출은 추가 비용을 만들 수 있다.
- 모델별 캐시 정책과 구독 사용량 산정 방식은 다를 수 있어, 도구의 비용 추정치를 실제 청구액으로 간주하면 안 된다.

## 결론

**바로 적용 가능:** AGENTS.md 계층화, 작업 계약, 세션 경계, 출력 제한, Codex Scope를 통한 계측.

**PoC 가치 있음:** 선택적 모델 라우팅, 위험도 기반 reviewer, Hook 기반 출력 최적화, Continue Card와 handoff 자동화.

**현재 도입 가치 낮음:** 작은 작업까지 무조건 subagent를 생성하거나, 측정 없이 Context를 공격적으로 잘라내는 방식.

가장 먼저 해야 할 일은 토큰 절약 플러그인을 여러 개 설치하는 것이 아니라, Codex가 실제로 어떤 Context를 읽고 있는지 관찰하는 것이다.

## 참고 자료

- OpenAI, [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/)
- OpenAI, [Codex Prompting Guide](https://developers.openai.com/cookbook/examples/gpt-5/codex_prompting_guide)
- OpenAI, [Codex Developer Commands](https://learn.chatgpt.com/docs/developer-commands?surface=cli)
- [Codex Scope](https://github.com/SeanXiao/codex-scope)
- [codex-usage-monitor](https://github.com/Anish-Mndhr/codex-usage-monitor)
- [TokenTracker](https://github.com/xiufengsun/TokenTracker)
- [Token Harness](https://github.com/giuliastro/token-harness)
