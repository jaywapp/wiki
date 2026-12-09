# AI Harness · Context/Token Optimization Scout — 2026-12-10

> 조사 기준: 2026-12-10 KST. 공개 릴리스·공식 문서·GitHub 커밋을 확인했다. 12/09 보고서의 반복 항목은 신규 발견으로 재포장하지 않는다. 공개 수치가 없는 절감량은 추정하지 않는다.

## 1. 오늘의 핵심 판정

| 항목 | 확인된 변화 | 비용/토큰 의미 | 평가 |
|---|---|---|---|
| Codex 0.175.0 Cloud exec/resume | 12/09 릴리스에서 CLI cloud task 실행, thread resume, JSON stream | handoff·재탐색 감소 가능, 절감량 미측정 | PoC |
| Codex Hooks lifecycle | model request·tool·compact·session·subagent 이벤트 공식화 | 계측·검증을 모델 context 밖으로 이동 | 바로 적용 |
| Claude Code 2.1.340 managed settings | effort lock, settings-loaded enforcement, gateway audit | effort/config drift 억제, 직접 절감량 미측정 | 바로 적용 |
| Anthropic tool search/programmatic calling/context editing | 공식 문서의 수치·구현 제약 확인 | schema와 중간 tool result를 context 밖으로 | PoC |
| Threshold compaction | 2026-01-12 beta strategy, 기본 trigger 150k input tokens | 장기 세션 history 누적 억제 | PoC |
| Codex resume/fork capability resolution | 최신 커밋에서 effective config에 따른 Search MCP/native fallback | resume 후 기능 drift와 재탐색 억제 | adapter 테스트 |

구분 원칙: context token 감소, 반복 입력 과금 감소(cache), 모델 왕복 감소, wall-clock 감소는 별도 지표다.

## 2. Codex 0.175.0: Cloud task를 durable continuation으로

근거:
- Release: https://github.com/openai/codex/releases/tag/rust-v0.175.0 (2026-12-09)
- 변경: codex exec --cloud로 스크립트에서 Cloud task 실행, 기존 Cloud thread resume, JSON stream 결과 수신.
- Agent Plugin은 plugin.json에서 hooks 선언 지원. /diff는 하위 디렉터리에서도 worktree 전체 staged/unstaged/untracked 변경 표시.
- 관련 커밋 https://github.com/openai/codex/commit/61a862e6b87b200f7719750c487f7739bcbc8768 : Search MCP 사용 여부를 thread effective config 기준으로 start/cold resume/warm resume/fork에서 결정하고 부적합하면 native search fallback.
- https://github.com/openai/codex/commit/a54d700dd8b59490c037d65884ffe90d2d7b7574 : MCP binding catalog의 source/tool count trace는 유지하면서 schema 전체 JSON 직렬화로 byte size를 재던 telemetry 제거.

**신규성/동작**: 단순 cloud 호출보다 thread ID를 유지하고 기존 실행을 재개하며 JSON stream으로 외부 orchestrator에 넘길 수 있다는 점이 중요하다. resume/fork 시점에도 실제 provider·search capability를 다시 평가한다.

**토큰/비용**: thread resume는 중복 탐색·프롬프트를 줄일 수 있지만 history가 커지면 input/cache 비용이 증가할 수 있다. 릴리스는 토큰 절감 수치를 제시하지 않는다. JSON stream은 orchestration latency와 parsing을 개선하지만 transcript 전체를 재주입하면 절감은 사라진다.

**Perforce 적용**
1. CL 단위 task_id, runtime_thread_id, attempt_id, workspace_revision, checkpoint ID를 외부 ledger에 보존.
2. 재개 시 effective model/provider/search/tool capability를 확인하고 설정 drift를 기록.
3. JSON 결과에서 status, changed_paths, test_receipts, artifact_refs, next_action만 다음 단계로 전달.
4. submit/resolve 전에 서버의 실제 CL 상태를 다시 조회하고 idempotency key 적용.

장점: 재개·handoff 일관성. 단점: stale history, provider capability drift, 중복 submit 위험. **판정: PoC**. 우선 read-only CL 분석과 TeamCity triage부터 적용.

## 3. Codex Hooks: lifecycle telemetry와 evidence verification

공식 문서: https://learn.chatgpt.com/docs/hooks (2026-12-10 확인)

이벤트:
- Turn: PreToolUse, PermissionRequest, PostToolUse, PreCompact, PostCompact, UserPromptSubmit, SubagentStop, Stop
- Model request attempt: PreModelRequest, PostModelRequest
- Session/subagent: SessionStart, SubagentStart, SessionEnd; Interrupt

설정은 hooks.json, config.toml, plugin manifest에서 발견된다. 같은 이벤트의 command hooks는 병렬 실행되므로 한 hook이 다른 hook의 시작을 막는다고 가정하면 안 된다. 비관리 hook은 정확한 정의 hash에 대한 review/trust가 필요하다. additionalContextLimit은 hook output이 제한을 넘을 때 전체를 디스크에 저장하고 짧은 preview만 모델에 보내는 제어다. MCP hook은 이미 연결된 서버를 호출하며 명시적인 blocking decision으로만 차단한다. timeout·오류·malformed response를 자동 차단으로 간주하면 안 된다.

**토큰 절감 원리**: hook이 token을 직접 줄이는 것이 아니라 로그·정책 검증을 결정론적 코드로 수행하고, 모델에는 짧은 상태와 artifact reference만 전달한다. PreModel/PostModel은 요청 단위 usage 계측점이 될 수 있으나 event payload가 모든 provider의 token fields를 보장한다고 가정하지 말고 실제 schema를 확인한다.

**Perforce recipe**
- PostToolUse(Write/Edit): 변경 경로와 diff hash를 ledger에 기록.
- Stop: P4 diff, 허용 경로, TeamCity/test receipt를 확인한 뒤 task 완료 판정.
- PreCompact/PostCompact: objective, unresolved items, artifact hash, checkpoint ID가 보존됐는지 확인.
- SubagentStop: 종료 status만 보지 말고 expected artifact 실재 여부 확인.
- 상세 로그는 artifact로 보관하고 모델에는 짧은 JSON summary만 제공.

장점: 모델이 할 필요 없는 측정·검증 제거. 단점: hook 병렬성, timeout, trust, 오류 시 fail-open 동작. hook은 권한 경계가 아니며 P4 서버 검증을 대체하지 않는다. **판정: 바로 적용**(관측·receipt·정책 검사).

## 4. Claude Code 2.1.340: managed effort와 settings enforcement

Release: https://github.com/anthropics/claude-code/releases/tag/v2.1.340 (2026-12-08)

변경:
- managed settings의 lockedEffortLevel로 조직 effort level 잠금.
- Gateway managed.require_loaded_settings는 조직 설정을 로드하지 않은 요청 거부.
- gateway audit event에 sign-in, 요청별 IP/user-agent 추가.
- plugin 설치 실패 및 claude -p transcript 저장 실패 경고.

**신규성/동작**: effort lock은 같은 모델이라도 사용자·환경별 reasoning effort가 달라 비용 비교가 왜곡되는 문제를 줄인다. settings enforcement는 정책을 전달했다고 가정하지 않고 실제 로드 여부를 gateway에서 확인한다. audit event는 실행 주체 추적이지 token telemetry 자체는 아니다.

**절감/품질 trade-off**: 낮은 effort는 단순 lookup/log triage 비용을 낮출 수 있으나 복잡한 merge conflict·크래시 분석에서 재시도와 오류가 증가할 수 있다. release notes에는 정량 절감량이 없다.

**적용**: lookup, log_triage, small_patch, cross_module_change, architecture_review로 task class를 나누고 model/effort policy를 버전 관리한다. requested_effort와 effective_effort, model ID, settings revision, retry count, verified outcome을 기록한다. 성공률 저하 없이 성공 task당 비용이 낮아질 때만 확대. **판정: 바로 적용**(settings enforcement), effort routing은 **PoC**.

## 5. Anthropic 공식 도구: tool search + programmatic calling + context editing

자료:
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-tool-context
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling
- https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-use-with-prompt-caching
- https://platform.claude.com/docs/en/build-with-claude/context-editing

### 5.1 Tool search / deferred loading
defer_loading=true로 도구 정의를 사전 prompt에서 빼고 tool search 결과로 필요한 도구만 로드한다. Anthropic 문서는 대규모 다중 서버 구성에서 약 55k tokens의 tool definitions를 예시로 들며 tool search가 통상 3~5개만 로드해 85% 초과 감소를 보고한다. 특정 구성 수치이며 모든 harness 보장은 아니다. 대가로 검색용 추가 latency/turn이 발생한다.

Perforce에서는 P4 read/history/annotate, CL, submit, TeamCity, crash, Slack을 domain catalog로 나누고 task에 필요한 read-only 도구부터 검색한다. submit/resolve는 tool discovery와 별도의 policy gate를 둔다. **판정: PoC**(tool schema baseline이 큰 MCP 환경).

### 5.2 Programmatic tool calling
모델이 sandbox 내 코드로 여러 도구를 호출하고 결과를 필터링·집계해 최종 결과만 대화에 반환한다. 여러 tool_use/tool_result 왕복 대신 하나의 programmatic call로 중간 결과가 conversation history에 쌓이지 않는다. Anthropic cost 문서는 agentic search benchmark에서 input tokens 24% 감소와 점수 향상을 보고한다. 특정 benchmark 결과이며 Perforce에 그대로 일반화할 수 없다.

Perforce 예: 여러 파일 history/annotate를 각각 모델에 반환하지 않고 sandbox에서 병렬 조회 → 변경자/CL/파일별 위험 신호 집계 → 상위 증거만 전달. 원본은 artifact로 보존하고 검색 범위·누락 수·기준·hash를 결과에 포함한다. 필터가 예외·반례를 지우지 않는지 검증해야 한다. **판정: PoC 최우선**(read-only 검색 체인).

### 5.3 Prompt cache와 deferred tool cache preservation
cache_control breakpoint로 stable tool prefix를 재사용한다. deferred tool은 초기 system prefix에 없고 발견 시 tool_reference로 history에 붙으므로 기존 prefix cache를 보존할 수 있다. Cache는 context token 수를 줄이지 않고 반복 입력의 과금만 줄인다. cache write markup 및 prefix invalidation 비용을 고려한다. 도구 schema/order/system prompt를 안정화하고 동적 task metadata는 뒤쪽 message로 이동한다. **판정: 바로 적용**(prefix 안정화·cache 진단).

### 5.4 Context editing / threshold compaction
Context editing은 오래된 tool_result를 선택 제거한다. Threshold compaction은 input token 기준에 도달하면 요약 block을 만들고 이후 요청에서 이전 history block을 대체한다. 공식 문서는 compact_20260112 beta strategy와 기본 150,000 input-token trigger를 명시한다: https://platform.claude.com/docs/en/build-with-claude/compaction-threshold

삭제할 결과는 다시 조회 가능한 artifact로 보존하고 요약에는 결정, unresolved items, file revision, evidence receipt를 남긴다. Context editing은 cache prefix를 무효화할 수 있다. clear_at_least로 충분한 양을 제거하지 않으면 cache write 비용만 증가할 수 있다. SDK client-side compaction과 Messages API server-side compaction 경로를 혼동하지 않는다. **판정: PoC**(전후 회수율·재조회·누적 input/cached input·성공률 측정).

## 6. Progressive disclosure / skills / subagents

공식 동작: https://code.claude.com/docs/en/how-claude-code-works
Skills는 시작 시 description만 제공하고 본문은 사용 시 로드한다. 수동 전용 skill은 disable-model-invocation=true로 description까지 초기 context에서 제외 가능. Subagent는 별도 context window에서 실행되어 tool call transcript가 parent에 누적되지 않고 완료 시 summary만 반환한다. fork는 기존 대화를 복사하므로 fresh subagent보다 context 비용이 크다. MCP tool definitions는 deferred/on-demand discovery 가능.

오늘 신규 릴리스·독립 benchmark는 확인하지 못했다. 기존 Wiki의 progressive disclosure/subagent isolation 논의와 중복되는 일반론은 새 발견으로 세지 않는다.

적용 규칙:
1. skill description은 선택 조건만, 본문은 절차·검증·예외 중심.
2. 상세 reference는 별도 파일로 두고 필요할 때만 읽기.
3. root instruction은 invariant/policy, task별 세부사항은 skill로 분리.
4. child에는 목적·허용 경로·input artifact/hash·output schema만 전달.
5. child summary는 evidence URI와 revision을 포함. “완료” 문장만으로 완료 처리 금지.

**판정: 바로 적용**(구성 원칙). 실제 절감량은 tokenizer/usage telemetry로 측정.

## 7. RAG / selective context

오늘 새롭고 재현 가능한 RAG retrieval algorithm 성과는 확인하지 못했다. Vector DB 도입 자체는 신규성으로 보지 않는다.

재현 가능한 적용:
- 1차 lexical filter: symbol, filename, CL, owner, branch.
- 2차 embedding retrieval은 결과가 과도하게 넓을 때만 실행.
- 3차 reranker로 evidence diversity와 token budget에 맞춰 상위 snippet 선택.
- 반환 형식: path, line range, depot revision, content hash, query, truncation marker.
- 요청 CL/revision 일치 확인 및 최신 head에서 stale result 재검증.
- “검색 결과 없음”과 “검색 도구/권한 오류” 구분.

측정: recall@k, evidence precision, stale hit rate, context tokens, 참조된 snippet 비율, 성공 task당 검색 비용. RAG가 파일 전체를 과도하게 가져오면 token cost가 증가한다. **판정: 아이디어 참고**(검색 알고리즘), revision-aware retrieval receipt는 **바로 적용**.

## 8. Durable state / handoff / ledger / task lifecycle

12/07~09의 empty child output, parent prompt contamination, GC 의존 suspend, event-driven wait, routing reward 사례는 중복 방지를 위해 오늘 신규 발견으로 재집계하지 않는다. Codex cloud resume와 hooks를 연결할 최소 계약:

- Identity: task_id, attempt_id, parent_task_id, runtime, runtime_thread_id.
- Workspace: P4 CL/Git SHA, input artifact URI/hash, expected artifact scope.
- Effective runtime: model, effort, tool catalog hash, provider/search capability.
- Durable checkpoint: checkpoint ID, timestamp, artifact hashes, event cursor.
- Evidence: P4 diff, TeamCity/test receipt, report URI/hash.
- Acceptance: pending/passed/rejected, policy version.
- Usage: input, cached input, output, tool bytes, requests, retries.
- Next action: 모델에 전달할 짧은 continuation.

상태 전이:
- running→waiting: child 대기 중 모델 polling 대신 event 또는 결정론적 status query.
- waiting→running: 중복 event 제거 후 child state/revision 재조회.
- running→checkpointed: 복원 가능한 상태와 artifact hash를 durable store에 기록한 경우만.
- checkpointed→verifying: runtime 종료코드와 별도로 P4 diff, tests, expected artifact 검사.
- verifying→succeeded: acceptance receipt 필수. 모델의 완료 발언은 증거가 아님.
- failed: model/tool/permission/infra failure 분리. 유형별 retry budget과 idempotency 적용.

Ledger 전체를 매 요청에 보내지 말고 현재 상태·마지막 checkpoint·unresolved items·관련 evidence reference만 검색한다. **판정: 바로 적용**(외부 ledger/evidence gate), cloud thread resume는 **PoC**.

## 9. Token/cost 측정 프로토콜

동일 P4 CL fixture를 baseline/최적화로 각각 최소 30회 실행하는 제안(아직 수행하지 않음). 모델, effort, prompt/skill hash, tool catalog hash, source revision, context budget 고정. cold/warm cache 분리.

기록:
- 요청별 input, cache creation/read, output, reasoning tokens(제공되는 경우)
- 실제 provider 비용 또는 quota 단위, 요청·재시도 수
- tool schema/output bytes와 tokenizer 기준 tokens, artifact offload bytes, retrieval top-k
- wall time, p50/p95, compaction 횟수
- evidence recall/precision, tests, policy violation, verified success
- 성공 task당 비용 = 모든 attempt의 실제 비용 합 / verified success 수

주의: cached input의 input total 포함 여부를 provider별 확인해 중복 합산 금지. AIC/quota/token/USD 혼합 금지. 높은 cache hit도 반복 호출/output 비용으로 총비용이 클 수 있다. bytes 감소는 token 감소와 같지 않다. 평균뿐 아니라 분산·실패율·재시도 비용 공개.

## 10. 확인하지 못한 것 / 제외

- 신규 RAG algorithm, prompt/skill compression benchmark, 별도 model-router 제품 기능의 확정 릴리스는 오늘 확인하지 못했다.
- Claude Code 2.1.340과 Codex 0.175.0 release notes는 확인했으나 전체 source tree 및 모든 issue/discussion 전수 검토는 아니다.
- Anthropic의 24% input token 감소 및 tool search 85% 초과 감소는 특정 공식 benchmark/configuration 수치이지 독립 재현 결과가 아니다.
- Threshold compaction은 beta이며 SDK/API별 지원 경로를 확인해야 한다.
- 12/07~09의 Deep Agents pagination, empty child completion, durable suspend/GC, parent prompt contamination, gh-aw cost breakdown/routing reward는 중복 제외.
- canonical 12/10 파일은 저장 전 develop에서 404를 확인했다. 신규 파일로 생성한다.

## 11. 우선순위

1. **바로 적용**: Codex hooks telemetry, evidence gate, Claude managed settings enforcement, artifact-first handoff.
2. **PoC 1**: Programmatic tool calling으로 P4/TeamCity 중간 결과를 sandbox에서 집계하고 핵심 evidence만 전달.
3. **PoC 2**: Codex Cloud exec/resume + JSON stream을 durable ledger에 연결.
4. **PoC 3**: Claude threshold compaction/context editing을 task ledger와 함께 평가.
5. **아이디어 참고**: RAG는 새 vector DB보다 revision-aware evidence receipt와 hybrid retrieval 계측에 집중.

## 참고 자료

- Codex 0.175.0: https://github.com/openai/codex/releases/tag/rust-v0.175.0
- Codex hooks: https://learn.chatgpt.com/docs/hooks
- Codex AGENTS.md: https://learn.chatgpt.com/docs/agent-configuration/agents-md
- Codex subagents: https://learn.chatgpt.com/docs/agent-configuration/subagents
- Claude Code 2.1.340: https://github.com/anthropics/claude-code/releases/tag/v2.1.340
- Claude Code context: https://code.claude.com/docs/en/how-claude-code-works
- Anthropic manage tool context: https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-tool-context
- Tool search: https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool
- Programmatic calling: https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling
- Tool prompt cache: https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-use-with-prompt-caching
- Context editing: https://platform.claude.com/docs/en/build-with-claude/context-editing
- Threshold compaction: https://platform.claude.com/docs/en/build-with-claude/compaction-threshold
- Cost optimization: https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence
- Long-running harnesses: https://www.anthropic.com/research/effective-harnesses-for-long-running-agents
