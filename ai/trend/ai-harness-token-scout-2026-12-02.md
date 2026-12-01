# AI Harness · Context/Token Optimization Scout — 2026-12-02

## 조사 범위와 결론
11월 30일 이후 생성된 GitHub 이슈 검색 결과를 대상으로 Claude Code, Codex, OpenCode, Deep Agents, gh-aw를 조회했다. Wiki develop의 11/25 원문을 확인했고 11/30, 12/01 및 오늘 경로는 HTTP 404였다. 대화에 남은 11/26~30 조사 내용도 중복 판단에 활용했다. 전체 Wiki 전수 비교는 아니다. 아래는 원본 이슈의 신고 및 실험이며 정식 릴리스나 독립 재현으로 간주하지 않는다. 신규 독립 비용 절감 벤치마크는 확보하지 못했다.

## 1. Claude Code: cache 만료 전 idle compaction의 실행 자격과 복구 상태
원본: https://github.com/anthropics/claude-code/issues/113068 및 https://github.com/anthropics/claude-code/issues/113174
신규성: 이전 Scout의 compaction payload/cache prefix 문제와 달리 idle timer 자체가 실행되지 않는 두 경로다.
#113068 신고자는 2.1.332 번들을 분석하여 remote-control worker가 --print --sdk-url 및 sdk-cli entrypoint로 시작하므로 attended 판정에서 제외된다고 설명한다. 300k 이상 context를 밤새 방치해도 compaction이 발생하지 않았다고 보고했다. 대조 조건은 터미널에서 remote-control을 연결한 interactive session이다. 번들 소스 독립 검증은 하지 않았다.
#113174는 interactive resume 이후의 별도 사례다. 초기에는 약 55분 후 4회 compaction(206k~743k)이 발생했지만 이후 1시간 초과 idle gap 42회에서 0회 발생했다는 신고다. 780k context에서 30시간 후 재개 시 약 750k cache write가 관측되었다. 신고자의 warm turn 대비 약 34배 비용 주장은 독립 청구 검증이 아니다. artifact monitor 복구 실패가 원인이라는 가설도 미확정이다.
절감 원리: cache TTL 전에 유효한 요약을 만들면 재개 시 긴 prefix 재작성 부담을 줄일 수 있다. 다만 재개하지 않는 세션에서는 선제 요약 자체가 낭비이고 요약의 정보 손실도 있다. 1시간 TTL은 해당 신고 환경이며 모든 provider의 공통값이 아니다.
적용: Claude Code/Codex adapter에 last_request_at, observed_cache_ttl, idle_eligible, timer_armed, compact_attempt_id, verified_summary_hash를 기록한다. Perforce CL, 승인 및 TeamCity build ID를 별도 ledger에 보존하고 요약에서 유실되지 않도록 검증한다. 실제 CLI 내부 timer를 임의로 변경하지 않고 지원되는 세션 제어만 사용한다.
PoC: 200k/500k/750k 입력, interactive/remote/resume 조건에서 cold/warm 및 idle compaction을 비교. 요약 비용까지 포함한 재개 비용, 재개 확률, 정책 보존율, timer 누락률을 기록. 재개 확률 p에서 p*(cold_resume_cost-compacted_resume_cost)>summary_cost일 때만 경제성이 있다. 평가: PoC 최우선.

## 2. OpenCode: 단일 지침 변경 이벤트가 반복 응답을 유도하는 현상
원본: https://github.com/anomalyco/opencode/issues/67592
신규성: 이전 Scout의 지침 누락/중복 주입과 달리 실제 전달은 한 번인데 모델이 반복 전달로 오인하는 사례다. v2.4.2~2.4.3 신고.
내부 동작: 신고자는 scratch AGENTS.md를 한 번 수정하고 proxy에서 outbound request의 message role/index를 관측했다. notice는 각 요청 history에 한 개, index 3, user role로 유지되며 새 메시지로 재삽입되지 않았다. 긴 세션에서 기존 acknowledgement가 후속 acknowledgement를 유도한다는 설명이다. 짧은 context에서는 같은 모델이 정상 반응했다. 인과 관계는 가설이다.
정량: 첫 notice 이후 다음 notice 전까지 17회 acknowledgement, 다음 두 구간 8회와 6회. 신고자가 집계한 낭비는 약 7.6k output + 2.4k reasoning tokens. 전체 작업 품질 및 비용 대비 비율은 미확인.
원리: 정책 변경 이벤트와 사용자 요청을 구분하고, 현재 정책 snapshot과 revision을 전달하여 오래된 diff 및 반복 확인 문구가 불필요하게 context를 점유하지 않도록 한다. provider가 지원하는 role만 사용하고 정책의 권한을 낮추지 않는다. 장점은 출력 및 불필요한 turn 감소, 단점은 실제 정책 변경에 대한 확인 누락 및 role 호환성 문제다.
적용: CLAUDE.md/AGENTS.md 변경은 instruction_revision, source_hash, effective_at, requires_ack를 가진 이벤트로 관리. 모델이 아닌 runtime에서 적용 여부를 기록한다. P4 submit 승인과 사용자 정정은 단순 정보 이벤트로 축소하지 않는다.
PoC: 2줄 AGENTS.md, 한 번 수정, 30개 turn, 짧은/긴 context 및 background wakeup 조건. 기존 user-role diff와 명시적 비응답 안내, 지원되는 metadata 표현을 비교. proxy에는 원문/인증정보 대신 role/index/hash만 기록. 반복 acknowledgement 수, 실제 지침 준수, output/reasoning, 전체 비용을 측정한다. 평가: PoC.

## 3. Claude Code: 실제 auto-compact threshold의 관측 가능성
원본: https://github.com/anthropics/claude-code/issues/113056
신규성: 설정값을 재계산하는 대신 runtime에서 최종 적용된 threshold를 노출하자는 구체적 API 제안. 구현 완료는 확인되지 않았다.
제안은 $.session.usage().context.autoCompactWindow에 실제 유효 토큰 한도를 반환하고 비활성 시 생략하는 방식이다. 모델별 설정, 환경 변수, override 우선순위를 외부에서 복제하는 위험을 줄인다. subagent별 값도 제안되었다.
절감 원리: 잘못된 threshold 예측으로 인한 조기 요약 또는 overflow를 줄일 가능성. 직접 절감량 미측정. 장점은 adapter의 설정 중복 제거, 단점은 API 의존 및 미지원 runtime의 관측 공백.
적용: effective_threshold와 configured_threshold를 분리하고 미지원이면 unknown으로 기록한다. Claude Code/Codex의 threshold를 동일하다고 가정하지 않는다. P4 대형 diff/TeamCity 로그 입력 전 budget 검사와 연동한다. 평가: 아이디어 참고.

## 4. 중복 제외 및 범주별 결과
OpenCode #67268의 sleep polling은 11/28 event-driven orchestration과 동일 개선 방향이므로 신규 항목으로 계산하지 않았다. #67533의 session full-text search HTTP 노출은 기능 요청이며 새 retrieval benchmark가 없어 본문에서 제외했다.
- workflow/orchestration, durable state, lifecycle: idle timer 및 resume 상태 관측.
- skills/hooks, progressive disclosure, prompt 경량화: instruction revision과 role 표현 실험.
- pruning/compaction/cache: idle compaction 및 effective threshold.
- runtime adapter/handoff/evidence: resume 상태와 정책 revision, summary hash 검증.
- subagent isolation: threshold 개별 노출 제안 외 신규 검증 자료 미확보.
- RAG/selective context, tool output 축약, model routing: 신규 독립 검증 자료 미확보.
- token/cost: cache write 및 반복 output/reasoning 신고 수치. 동일 품질 작업당 청구 비용 절감률 미확보.

## 5. 공통 측정 계약
task_id, attempt_id, session_id, parent_id, provider_request_id, model, instruction_revision, context_tokens, effective_threshold, cache_read, cache_write, output_tokens, reasoning_tokens(중복 집계 방지), summary_cost, failure_cost, artifact_hash, verified_completion을 수집한다.
P4 리뷰, UE5 빌드 로그 분석, TeamCity 장애 진단 각각 동일 fixture 30회 반복. 성공 여부는 모델 선언이 아니라 실제 테스트 및 artifact 확인으로 판정한다. 총 비용/검증 완료 작업 수를 기준으로 비교하고 실패·재시도·요약 비용을 포함한다. 승인 누락과 중복 submit은 0건을 요구한다.
오늘 우선순위는 idle compaction 관측 및 resume 회귀 테스트, instruction event 표현 실험이다. 신규 릴리스/패치 병합이나 전체 소스 검토는 확인하지 못했다.
