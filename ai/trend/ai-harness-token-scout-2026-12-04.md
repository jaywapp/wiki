# AI Harness · Context/Token Optimization Scout — 2026-12-04

## 조사 범위
12월 3일 UTC 생성 이슈를 Codex, Claude Code, OpenCode, gh-aw, Deep Agents에서 검색했다. Wiki develop의 12/02 및 12/03 원문을 직접 비교하고 이전 대화의 조사 결과도 참고했다. 전체 Wiki, 공식 릴리스 및 커밋 전수 검사는 아니다. 신규성은 공개 계측 및 재현 제안에 있으며 정식 기능 출시를 의미하지 않는다.

## 1. Codex: 작은 작업의 Context 증폭과 도구 탐색 예산
원본: https://github.com/openai/codex/issues/65431 (12/03).
18KB XLSX 재구성 작업에서 541초 동안 고유 모델 응답 20개, 입력 2,308,215, 그중 cached 2,190,848, uncached 117,367, 출력 15,524(추론 2,230 포함)를 기록했다. 합계 2,323,739 tokens. 입력은 첫 요청 58,164에서 마지막 143,304로 약 2.46배 증가했다. 캐시 비율 약 94.9%. 관측된 5시간 사용량 한도가 0%에서 100%로 변했고 최종 검증은 미완료였다. 신고자가 고유 response ID와 turn usage를 대조한 수치이며 서버 청구나 다른 동시 사용량의 영향은 확인되지 않았다.
신규성: 이전 polling 사례와 달리 subagent 없이 도구 탐색, 문서 재조회, 호환성 복구가 연쇄적으로 context를 증가시킨 사례다. 광범위한 도구 검색과 잘린 문서의 재조회가 관측되었다. 개별 원인의 비용 기여도는 미확정.
적용: Claude Code/Codex adapter에서 도구 검색 결과를 이름/짧은 설명으로 제한하고 선택한 schema만 로딩한다. P4 diff 및 TeamCity 로그는 원본 artifact를 보존하고 파일별 오류 위치/범위/해시만 반환한다. 동일 artifact revision의 중복 조회를 계측하되 변경 후 조회는 허용한다. task별 누적 입력 및 context 증가율을 기록하고 예산 경고 시 검증된 checkpoint를 남긴다.
장점: 초기 도구 schema 및 반복 입력 감소. 단점: 검색 recall 저하, 잘린 결과의 재조회 증가, cache 재사용 변화. 절감량 미측정.
PoC: 18KB 합성 workbook 또는 P4 30파일 fixture에서 전체 도구 검색/2단계 검색, 전체 로그/오류 인덱스 비교. 동일 검증 조건 30회, 누적 input, cached/uncached, 도구 호출, 재조회, 완료율 측정. 평가: PoC.

## 2. Codex: 아키텍처 실패를 중단시키는 비용-품질 게이트
원본: https://github.com/openai/codex/issues/65465 (12/03).
신고자는 약 2주간 PRD 분해 시스템을 개발하며 680 세션 약 2.93B 누적 tokens, 별도 엔진 실행 11.6M 초과 tokens, 사용량 한도 초기화 4회를 보고했다. 116개 카드, 3,720 fact assignment, 88.9% pairwise overlap, 사용 가능한 카드 0개라는 자체 평가다. 395개 schema/unit test 통과에도 최종 산출물 품질은 낮았다고 한다. 서로 다른 토큰 집계 범위는 합산하지 않는다. 원본 첨부 및 독립 재현은 미검토.
신규성: 완료 선언 검증을 넘어 설계 자체의 경제성과 end-to-end 품질을 중간에 재평가해야 한다는 사례다. 신고된 48KB prompt cap과 약 11KB global AGENTS/skill metadata 주입은 해당 바이트 예산의 약 23%다. 실제 token 비율은 아니다. 모델/effort fallback 주장도 독립 확인되지 않았다.
원리: 고정 바이트 한도를 실제 모델 token budget으로 오인하면 불필요한 분할 및 조합 호출이 증가한다. pairwise 처리의 경우 N*(N-1)/2 호출 후보가 생긴다. N=30이면 435쌍, N=60이면 1770쌍으로 약 4.07배(합성 계산). 모든 쌍 비교가 실제 실행됐다는 의미는 아니다.
적용: P4 리뷰 및 UE5 분석에서 대규모 분해 전 대표 CL 1개를 end-to-end 검증하고 예상 호출 수와 비용을 계산한다. ledger에 baseline_quality, projected_cost, observed_cost, overlap_rate, effective_model, policy_revision을 기록한다. 예산 또는 품질 기준을 위반하면 checkpoint 후 설계를 재평가하고 무한 복구 루프를 막는다. 필수 AGENTS/보안 정책은 제거하지 않고 선택적 문서만 분리한다.
장점: sunk-cost 루프 및 불필요한 분할 감소. 단점: 조기 중단이 유효한 장기 작업을 방해할 수 있고 overlap 자체가 오류를 뜻하지는 않는다. 절감량 미측정.
PoC: 동일 PRD fixture에서 전체 입력/계층적 분해/pairwise 비교, 실제 tokenizer 및 schema overhead 측정. 대표 산출물 acceptance test를 먼저 실행하고 예산 초과 시 중단하는 조건 비교. 평가: PoC 최우선.

## 3. OpenCode Code Mode: 독립 도구 호출 배치와 Windows 경로 계약
원본: https://github.com/anomalyco/opencode/issues/68036 (12/03, v2.3.0, Windows 11 PowerShell 5.1).
신고자는 execute 한 번에 독립 호출을 묶지 않고 6~10회 연속 단일 호출을 수행하며 git status를 반복한다고 설명한다. JavaScript 문자열에서 Windows 역슬래시가 잘못 해석되어 drive-relative 경로가 되는 문제도 지적했다. AGENTS.md에 배치 및 경로 규칙을 추가한 후 오류와 중복 turn이 감소했다고 보고했으나 정량 비교는 없다.
신규성: 단순 tool output 축약이 아니라 Code Mode 내부의 호출 묶음과 경로 직렬화 계약에 대한 구체적 재현이다.
원리: 독립 읽기 6~10개를 한 execute로 묶으면 해당 구간 execute turn은 이론상 83.3~90% 감소한다. 실제 전체 모델 호출이나 토큰 절감률은 아니다. 병렬 출력 합계가 커지면 오히려 context가 증가할 수 있다.
적용: P4 opened/describe, TeamCity 상태, 독립 파일 읽기는 read-only batch로 묶고 결과별 크기 제한, 오류, source revision을 반환한다. 의존 관계가 있거나 workspace를 수정하는 명령은 순차 실행하고 승인 경계를 유지한다. Windows 경로는 구조화된 인자 또는 안전한 serializer를 사용한다. Claude Code/Codex에서 지원되는 병렬 도구 호출 또는 외부 adapter로 구현하며 OpenCode 전용 execute API를 가정하지 않는다.
장점: 왕복 및 반복 prefix 처리 감소, 경로 오류 방지. 단점: 병렬 경합, 부분 실패, 큰 출력. PoC: 독립 읽기 8개와 의존 명령 2개 fixture, 순차/배치 비교, 호출 수·latency·token·경로 정확도·부분 실패 복구 측정. 평가: 바로 적용 원칙(읽기 전용), 비용 절감 PoC.

## 4. gh-aw: 실행 환경별 실제 모델 가용성 확인
원본: https://github.com/github/gh-aw/issues/83917 및 https://github.com/github/gh-aw/issues/83999 (12/03 검색 결과).
자동 생성 장애 보고서는 standalone CLI에서 허용된 모델도 agentic-workflows integration에서 제공되지 않을 수 있으며 번들 catalog가 실제 접근을 보장하지 않는다고 설명한다. 동일한 unavailable model 사례는 하나로 묶었다. 실제 provider catalog와 run log는 독립 조회하지 않았다.
신규성: 기존 routing provenance와 달리 실행 전 integration/token/repository별 capability 확인이 핵심이다. 직접 절감량 없음.
적용: Claude Code/Codex runtime adapter에서 지원되는 모델 및 effort를 사전 검증하고 미확인 상태는 unknown으로 기록한다. 실제 실행 모델 receipt와 대조하며 정책을 우회하지 않는다. P4/TeamCity 작업의 fallback은 사전 승인된 범위에서만 수행한다. 장점은 실패 재시도 방지, 단점은 catalog 조회 비용 및 stale 정보. 평가: 바로 적용 원칙.

## 5. 중복 제외 및 측정 계약
gh-aw #83979의 terminal safe output 누락은 12/03 Goal 완료 검증과 같은 방향이라 별도 신규 항목으로 계산하지 않았다. Claude Code 및 Deep Agents 검색에서 본문에 포함할 신규 독립 검증 자료를 확보하지 못했다.
workflow/orchestration: read-only batch 및 설계 게이트. skills/hooks/progressive disclosure/prompt 경량화: 도구 schema 선택 로딩과 global instruction overhead 관측. selective context/RAG/tool output: 범위 제한 제안이며 신규 retrieval benchmark 없음. cache/token/cost: Codex 누적 사용량 계측. routing/runtime adapter: 실제 모델 가용성 및 Windows 경로 계약. durable state/handoff/ledger/task lifecycle/evidence: 비용-품질 게이트와 checkpoint 제안. pruning/compaction/subagent isolation: 별도 신규 검증 자료 미확보.
공통 측정: P4 리뷰, UE5 빌드 로그 분석, TeamCity 장애 대응 각 동일 fixture 30회. response ID 기준 중복 제거, cached input과 reasoning subset 중복 합산 금지. 총비용/검증 완료 작업 수, 완료율, p95 latency, 재조회, 중복 submit, 승인 누락, artifact hash를 기록한다. 독립 비용 절감 benchmark 및 신규 릴리스 확인은 없다. 우선순위는 비용-품질 게이트, 제한된 도구 탐색, read-only batch다.
