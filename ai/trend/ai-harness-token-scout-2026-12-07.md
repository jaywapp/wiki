# AI Harness · Context/Token Optimization Scout — 2026-12-07

## 조사 범위
12월 6일 UTC 생성 이슈를 Codex, Claude Code, gh-aw, Deep Agents, OpenCode에서 검색했다. Wiki develop의 12/03~04 원문과 대화에 남은 12/05~06 보고서를 비교했다. 12/05~07 canonical 파일은 HTTP 404였다. 전체 Wiki/릴리스/커밋 전수 검사는 아니며 아래는 공개 재현 사례이지 수정 출시 확인이 아니다.

## 1. MCP 동적 카탈로그의 세대 일관성 — Claude Code와 Codex 교차 검증
원본: https://github.com/anthropics/claude-code/issues/114451 및 https://github.com/openai/codex/issues/66039 (12/06).
재현 저장소: https://github.com/vaibhav11123/mcp-watchdog/tree/main/reproductions/MCP-003 및 https://github.com/vaibhav11123/mcp-watchdog/tree/main/reproductions/MCP-004 .
신규성: 12/04의 선택적 도구 검색과 달리 이번에는 검색 대상 자체가 stale 상태가 되는 동시성 문제를 로컬 mock provider로 계측했다.
Claude Code 2.1.337: 초기 tools/list 응답 대기 중 변경 알림이 오면 후속 조회가 생략되어 새 gamma 도구가 누락(3/3). 세대 검증 프록시를 둔 대조군은 3/3 성공. 제거된 beta가 두 번째 tools/list에서 빠졌는데도 모델 요청에 남는 현상 3/3. 동일 제거 fixture에서 Codex 0.174.0과 Gemini CLI 0.72.0은 제거 성공. 정상 idle 변경은 약 1.05초 debounce 후 반영된다고 신고됐다.
Codex 0.174.0의 실험 기능 mcp_tool_list_changed: startup_prewarm WebSocket 실패가 진행 중인 tools/list를 취소하면 이후 알림을 받아도 재조회하지 않음. 15초 관측에서 stale catalog 5/5, 재실행 5/5. prewarm을 유지하거나 동기화 후 실패시키는 대조군은 각각 5/5 수렴. 자연 발생 탐색 실험 7/41. 실제 모델 요청 payload를 캡처하는 무과금 재현이며 독립 실행은 하지 않았다.
적용: P4/TeamCity MCP adapter에 catalog_generation, dirty_generation, inflight_generation, effective_model_tools_hash를 기록한다. 조회 취소 시 inflight를 정리하고 dirty 상태 유지, 최신 snapshot으로 재조회. 삭제된 도구는 실제 실행 계층에서도 거부하며 권한을 우회하지 않는다. 모델에 노출된 schema와 서버 목록을 비교하되 의도된 필터/지연 로딩을 구분한다. 안정적인 catalog 순서와 hash는 불필요한 prefix 변동을 줄일 가능성이 있으나 cache 절감량 미측정. 장점은 재탐색 및 잘못된 도구 호출 방지, 단점은 갱신 지연과 재조회 비용. 평가: PoC 최우선.
추가 관측: https://github.com/anthropics/claude-code/issues/114473 에서 Windows Desktop Code 탭은 MCP 서버의 77개 중 7개만 ToolSearch에 노출, CLI는 77개 노출. 원인 미확정. 누락 70개(90.9%)는 절감률이 아니라 기능 누락률이다. 위 카탈로그 계약 테스트에 Desktop/CLI 비교를 추가한다.

## 2. Binary offloading이 이미지 비용 정책을 잃는 문제
원본: https://github.com/langchain-ai/deepagents/issues/8203 (12/06), 관련 변경 #8094.
deepagents 0.7.45, langchain-openai 1.8.6의 공개 Python 재현은 httpx.MockTransport와 InMemorySaver로 두 turn의 Chat Completions JSON을 캡처한다. offload 비활성화 시 detail=[low,low], 활성화 시 [low,None]. 이미지 URL 자체는 동일하다. 누락 시 auto로 처리될 수 있어 비용/품질 정책이 달라진다. 실제 이미지 토큰이나 청구액은 측정되지 않았다.
신규성: 12/05의 텍스트 offloading 크기 문제와 달리 binary 복원 시 의미 있는 provider metadata 유실이다.
적용: UE5 스크린샷 및 TeamCity 이미지 artifact를 외부화할 때 content_hash, mime, provider_block_type, detail, schema_version을 보존하고 복원 전후 의미 동등성을 검사한다. 기존 checkpoint 호환성도 확인한다. 장점은 의도하지 않은 비용/품질 변경 방지, 단점은 provider별 schema 유지 및 metadata overhead. 평가: 바로 적용 원칙(계약 검증), 실제 절감 PoC.
재현: 원본 이슈의 repro.py를 Python 3.12 및 명시 버전으로 실행하고 두 turn의 URL과 detail 일치 검사. 실제 모델 사용 없이 회귀 테스트 가능하다.

## 3. Single-skill progressive disclosure의 경로 계약
원본: https://github.com/langchain-ai/deepagents/issues/8202 (12/06), 관련 변경 #8188.
deepagents 0.7.45에서 FilesystemBackend virtual_mode=False일 때 단일 skill 상대 경로를 발견하더라도 read_file의 경로 정규화가 파일시스템 루트를 가리켜 실패한다고 신고됐다. 부모 폴더/절대 경로는 성공, 상대 단일 경로는 실패하는 3조건 재현 코드가 공개됐다.
신규성은 단일 skill source 지원 이후의 구체적 회귀 사례이며 기존 Skill ID resolver 제안과 중복되는 아키텍처는 재추천하지 않는다. P4 workspace 및 Windows 경로 fixture에 discovery→read 계약을 추가하고 실제 backend가 반환한 경로를 사용하되 허용 root 밖 접근은 차단한다. 장점은 재탐색 감소, 단점은 backend별 경로 규칙 유지. 토큰 절감 미측정. 평가: 바로 적용(회귀 테스트).

## 4. 실험 계획 및 한계
우선순위: MCP generation 계약 → binary metadata roundtrip → skill 경로 회귀. 공개 재현은 먼저 mock으로 실행하고 P4 CL 리뷰, UE5 로그/이미지 분석, TeamCity 장애 대응 fixture에서 baseline/개선 각각 30회 비교한다. 도구 목록 누락/잔존 0건, 취소 후 수렴, 이미지 detail 보존, skill 최초 조회 성공을 목표로 한다. 실제 token/cost는 provider usage에서 cached input과 reasoning subset 중복 합산 없이 기록하고 실패/재시도 포함 검증 완료당 비용, p95 latency, 품질을 비교한다.
workflow/orchestration/runtime adapter: 카탈로그 동시성. skills/progressive disclosure: 단일 skill 경로. tool output/context offloading: binary metadata. durable state/handoff/ledger/evidence: checkpoint metadata와 generation receipt 제안. task lifecycle: 취소 후 refresh 복구. cache/token/cost: 잠재 효과만 확인. RAG/selective retrieval, pruning/compaction, subagent isolation, hooks, model routing, prompt 경량화는 이번 제한된 검색에서 별도 신규 검증 자료 미확보. gh-aw 및 OpenCode 검색 결과에서 별도 신규 항목을 채택하지 않았다. 독립 실행, 실제 청구 검증, 관련 PR 병합 및 전체 소스 검증은 미완료.
