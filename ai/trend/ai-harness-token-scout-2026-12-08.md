# AI Harness · Context/Token Optimization Scout — 2026-12-08

## 범위 및 판정
12월 7일 UTC 생성 이슈를 Codex, Claude Code, Deep Agents, gh-aw, OpenCode에서 표본 검색했다. Wiki develop 12/04, 12/07 원문 및 대화의 12/05~06 보고서와 비교했다. 12/05~06 canonical은 404. 전체 Wiki 및 릴리스/커밋 전수 검사는 아니다. 아래는 신규 공개 계측·재현·설계 제안이며 수정 릴리스 확인이 아니다.

## 1. gh-aw: 성공한 반복 workflow의 비용 분해
원본: https://github.com/github/gh-aw/issues/85604 (12/07).
12/01~07 Daily A/B Testing Advisor 7회 모두 성공, Codex gpt-6.1-sol. 769.6 AIC, 평균 109.9 AIC/run(38.7~166.5), 총 40.6M tokens, 평균 누적 입력 5.79M, peak context 125k, cache-read 97.1%, 평균 요청 82회(34~160), rebuild factor 18.6~60.0배. AIC와 누적 입력 상관 r=0.99. AIC는 USD가 아니다.
신규성: 기존 높은 cache 적중률 사례와 달리 성공한 동일 정기 workflow 7회의 비용을 도구 출력 종류별로 분해했다.
- 초기 setup 읽기: tool-output bytes 약 55%, 매회 help 4~7회. 필요한 experiments.md만 읽고 이미 알려진 help 및 중복 skill 읽기 제거 제안. 추정 29.5 AIC/run.
- 불필요한 인프라 조사: 약 15%, 최근 실행에서 이미 구현된 필드 3개를 확인하려 10회 검색. 결정론적 존재 검사 및 조기 종료 제안. 추정 18.8 AIC/run.
- 검증 로그: 약 13%, 일부 실행 40% 이상. 중간 검사는 경량화하고 최종 검증은 유지하며 로그 원본을 파일로 보존. 추정 7.5 AIC/run.
- 선언된 inline subagent 2개는 7회 모두 실제 호출되지 않았다. 제거 또는 명시적 dispatch 비교; 절감 미계측.
합산 약 56 AIC/run(51%)은 19 AIC/백만 누적 입력 및 regex 기반 출력 비율로 추정한 값이며 실제 개선 후 A/B 결과가 아니다. 분류 중복, 높은 분산, 단일 workflow 한계. 관련 source 경로는 .github/workflows/ab-testing-advisor.md, pkg/workflow/compiler_experiments.go, actions/setup/js/pick_experiment.cjs, pkg/cli/experiments_analyze_statistics.go (이슈가 지목, 직접 소스 검증 미실시).
실행 근거: https://github.com/github/gh-aw/actions/runs/47800278342 (160 requests, 138.9 AIC), https://github.com/github/gh-aw/actions/runs/47315939818 (166.5 AIC).
적용: P4 CL 및 TeamCity 반복 작업에서 revision별 capability manifest를 생성하고 필수 정책은 유지하되 중복 help/선택적 skill 읽기를 제거한다. 실패 로그는 종료 코드, 오류 위치, artifact hash와 함께 반환하고 필요 시 범위 조회. Claude Code/Codex adapter에서 phase별 누적 input/cached/uncached, output, tool bytes, 호출 수, 검증 성공을 기록한다. 장점: 반복 prefix 처리 및 불필요한 탐색 감소. 단점: manifest stale, 로그 누락, cache prefix 변경, subagent 비용 증가 가능. 평가: PoC 최우선.
관련 https://github.com/github/gh-aw/issues/85676 은 4회 표본, WSRF 최대 2.32, 603자 budget 지침 지연 로딩 제안. proxy payload 부재 및 audit 실패로 실제 모델 노출 검증 불가. 12/06 instruction prefix 연구와 중복이므로 독립 발견으로 집계하지 않는다.

## 2. OpenCode: subagent 종료와 실제 산출물 성공의 분리
원본: https://github.com/anomalyco/opencode/issues/68946 (12/07, v2.4.5), 관련 선행 https://github.com/anomalyco/opencode/issues/55378 .
신고자의 로컬 OpenAI-compatible reasoning provider에서 병렬 파일 작성 child 5개가 모두 finish=stop, content=[], write 호출 0인데 idle_outcome=succeeded로 기록됐다. child별 reasoning 19k~30k, 재실행 2/5 회복, 사람 발견까지 약 70분. 역사 표본 227개 중 output 5 이하 silent failure 9개(약 4.0%), 정상 output 100 초과 201개, 명시 오류 13개; 나머지 4개 미분류. 단일 환경의 자기 보고이며 일반 실패율이 아니다.
신규성: 기존 evidence gate의 구체적 subagent 비용 및 실패 계측. reasoning-only 종료 자체는 선행 이슈가 있으므로 신규 기능으로 분류하지 않는다.
적용: parent ledger에 runtime_outcome, acceptance_outcome, expected_artifacts, observed_revision, verification_receipt, retry_budget을 분리한다. 파일 작성 task는 P4 opened/diff와 파일 내용·테스트 결과를 확인한 뒤 verified로 전이한다. read-only 분석은 구조화 결과 계약을 사용한다. stop/짧은 output만으로 실패를 확정하지 않고 작업 유형별 evidence를 검사한다. Mock provider로 empty output, 정상 무수정, 부분 수정, 재시도 한도 fixture를 재현한다. 장점: 실패 은폐 및 무의미한 반복 추론 방지. 단점: 검증 비용과 false positive, 병렬 CL 충돌. 토큰 절감 미측정. 평가: 바로 적용(완료 계약), PoC(자동 재시도).

## 3. OpenCode: durable handoff의 GC 의존성 제거
원본: https://github.com/anomalyco/opencode/issues/68958 (12/07), 관련 #68386.
execute-durable.test.ts의 버려진 fetch response가 suspend를 막지 않아야 하는 테스트가 450회 중 42회 실패(9.33%). 한 프로세스에서 150회씩 반복한 공개 계측. CodeModeTool.suspend가 WeakRef 생존 여부를 사용하고 suspendAll이 Bun.gc(true)를 호출하지만 host function/WeakMap 참조로 수거되지 않을 수 있다는 이슈 설명이다. 결과적으로 실제 저장 가능한 실행도 handoff 거부 후 interrupted가 될 수 있다.
신규성: durable state의 저장 가능 여부가 GC 타이밍에 의존하는 구체적 회귀 테스트. 개선 구현 병합 여부 미확인.
적용: runtime adapter에서 명시적 resource ownership/close 상태와 snapshot reachable resource를 검사한다. 미소비 response 등 실제 복원 불가능 자원은 차단하고 마지막 verified checkpoint 및 idempotency key를 보존한다. P4 submit 등 비가역 작업은 재개 시 실제 서버 상태부터 확인한다. Claude Code/Codex 내부 snapshot API를 가정하지 않고 외부 task ledger로 구현한다. 장점: 불필요한 재시작 및 재탐색 방지. 단점: 자원 수명 관리 복잡성, 잘못된 snapshot 허용 위험. 절감량 미측정. 평가: PoC.
관련 https://github.com/anomalyco/opencode/issues/68934 는 ACP parent reload 후 기존 child의 status/text/completion 이벤트가 누락되는 dev 57f28ac6 재현. durable child ID와 재구독/상태 재조회 계약의 회귀 fixture로 추가한다.

## 4. Codex: 모델에 노출된 tool identity와 durable automation 계약
원본: https://github.com/openai/codex/issues/66230 (12/07), downstream https://github.com/openclaw/openclaw/issues/214806 .
Codex 0.174.0 release commit 2d42293d1d32079068f1e4ed8aa70fdbf146ec01에서 mcpServerStatus/list는 raw identity를 반환하지만 모델 호출 이름은 sanitize/shorten/disambiguate될 수 있다는 제안. OpenClaw 테스트에서 automation 저장 요청이 거절되어 job 0개임을 Gateway API/DB로 확인했다고 신고했다. 첫 실패는 exec_command였으므로 MCP 단독 실패는 미입증. 지목된 source는 codex-rs/codex-mcp/src/tools.rs 및 codex-rs/codex-mcp/src/mcp/mod.rs, callable_name/callable_namespace. 직접 소스 검증 미실시.
신규성: 12/07 catalog generation과 달리 이름 변환 및 지속 실행 시 identity 계약 문제. API 확장 요청이지 출시 기능 아님.
적용: raw server/tool ID, effective callable name/namespace, catalog revision, schema hash를 별도 기록하고 재개 시 권한 및 실제 지원 도구를 재검증한다. 이름 변환 규칙을 추측해 호출하지 않는다. 장점: 잘못된 도구 재탐색/실패 감소, 단점: runtime별 매핑 유지 및 API 지원 한계. 절감 미측정. 평가: 아이디어 참고(공식 API 확장), 바로 적용(ledger identity 분리).

## 5. 재현 및 도입 계획
1. 동일 P4 CL review/TeamCity failure fixture에서 baseline과 phase별 context 최적화 각각 30회, 모델·effort·revision 고정. cold/warm cache 분리.
2. 비용 지표: 누적 input, cached input(포함 관계 확인), output/reasoning, 실제 provider 비용 또는 quota 단위, 요청 수, wall time, tool bytes, 성공 작업당 비용. AIC와 USD를 혼합하지 않는다.
3. 품질 지표: 오류 탐지 recall, 필수 정책 준수, artifact 검증, 최종 테스트, 재조회 수. 목표는 성공률 저하 없이 비용 감소이며 51%는 검증할 가설이다.
4. Mock provider로 reasoning-only 종료 및 child event 재구독 검증, durable resource fixture 반복 실행. 실제 모델 품질은 별도 평가한다.
5. 우선순위: phase별 비용 분해(PoC), child acceptance contract(바로 적용), durable resource lifecycle(PoC), tool identity ledger(바로 적용).

## 6. 범위와 한계
workflow/orchestration, skill 경량화, progressive disclosure, selective context, tool output, cache, token/cost, subagent 결과 검증, durable state, runtime adapter, handoff/ledger, task lifecycle을 다뤘다. RAG 검색 알고리즘, hooks, pruning/compaction, subagent context isolation 자체, model routing의 신규 독립 검증 자료는 확보하지 못했다. 기존 model availability 이슈는 중복 제외. 공개 이슈의 자체 계측을 사용했으며 독립 실행, 전체 Wiki 중복 검사, 공식 릴리스/커밋 전수 확인은 미실시. 과거 미반영 문서 복구는 이번 범위 밖이다.
