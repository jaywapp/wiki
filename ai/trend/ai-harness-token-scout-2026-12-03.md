# AI Harness · Context/Token Optimization Scout — 2026-12-03

## 조사 범위
2026-12-02 UTC 신규 GitHub 이슈를 Codex, Claude Code, OpenCode, gh-aw, Deep Agents에서 검색했다. develop의 12/02 원문을 직접 읽고 이전 대화의 11/25~30 조사와 비교했다. 11/30, 12/01 및 오늘 경로는 HTTP 404였다. 전체 Wiki 전수 비교 및 릴리스 전수 검사는 아니다. 이번 신규성은 공개 재현/계측 및 구체적인 구현 계약이며 신규 정식 출시를 뜻하지 않는다.

## 1. Claude Code: 반복 작업의 Cache TTL 변화와 비용 폭증
원본: https://github.com/anthropics/claude-code/issues/113599 (12/02, Windows, 2.1.330).
기존 #74547/#64485와 같은 계열이나 TTL 전환과 장시간 비용 계측이 추가됐다. 전일 idle compaction 문제와 달리 반복 작업 자체가 긴 세션을 계속 호출한다. 신고자는 570k context에서 파일 끝부분을 10분마다 확인하는 CronCreate 작업이 생성됐고, 1시간 cache에서 5분 cache로 바뀐 뒤 매번 대형 prefix를 재작성했다고 보고했다. extra usage와 TTL 전환의 인과는 미확정이다.
관측: 23.5시간 142회 실행, 그중 90회 200k 초과 cache write, 58.8M cache-write tokens, 189M cache-read tokens, 0.17M output, context 570k→950k. 리스트 가격 추산 약 $630, 개별 실행 $5~9.50. 실제 청구액 독립 확인은 아니다. 한 실행의 첫 요청은 write 512581/read 58112, 다음 요청 write 823/read 570693이었다. 단순 상태 조회의 모델 호출과 긴 prefix 재전송이 비용의 주원인 후보.
적용: TeamCity 상태/P4 CL 변화 확인은 결정론적 poller로 수행하고 변경 시에만 새 소형 context worker를 실행한다. schedule_id, interval, observed_ttl, max_cost, expiration, last_evidence_hash를 ledger에 기록하고 사용자 승인 없는 반복 작업을 생성하지 않는다. TTL 변경 시 재평가하고 예산 초과 시 중단한다. cache 유지를 위한 불필요한 호출은 금지한다.
장점: 무변경 확인 비용과 context 증가 억제. 단점: 이벤트 유실, polling 지연, 작은 context의 이전 판단 유실. 원본 상태와 마지막 checkpoint를 보존한다.
PoC: 동일 로그 fixture에서 10분 간격 24시간을 가상 시계로 재현, 기존 긴 세션/새 소형 세션/스크립트+변경 이벤트 비교. 1h→5m TTL 전환을 mock하고 실제 청구 단가는 별도 검증. no-change 100회에서 모델 호출 0회 목표, 변경 탐지 누락 0건. 평가: 바로 적용 원칙, 비용 절감량 PoC.

## 2. Codex: Goal 완료와 Turn 완료를 분리하는 evidence-bearing lifecycle
원본: https://github.com/openai/codex/issues/65331 (12/02, CLI 0.169.0).
신규성: 완료 상태 저장, 미완료 handoff, 별도 작업 끼어들기, 복귀 실패가 같은 trace에서 연결된다. compaction 이후에도 checkpoint가 남아 있었으므로 압축만의 문제는 아니다.
신고자는 review milestone에서 원래 Goal이 complete로 저장됐으나 production 요구사항이 남았고, 이후 일반 요청의 작업이 별도 배포 요청으로 중단된 뒤 재개되지 않았다고 설명한다. 별도 요청에 새 persisted Goal이 있었다는 증거는 없다. turn task_complete는 Goal 완료와 다르다.
정량: 별도 배포 구간 21m30s, 27,413,035 누적 tokens(27,095,296 cached input 포함), 이후 10h42m12s 동안 0 tokens, 조사 구간 4m10s/5,301,305 tokens. 배포는 실제 성과가 있었으므로 이 전체를 낭비로 계산하면 안 된다.
직접 소스 확인: https://github.com/openai/codex/blob/rust-v0.169.0/codex-rs/ext/goal/src/tool.rs#L265-L336 (blob 85e7433c5639ae5a2199a874c26d48b1e3f502d8). handle_update는 status 허용값을 검사하고 usage accounting 후 update_thread_goal에 status를 전달한다. 해당 경로에는 요구사항별 evidence 검증 인자가 없다. 다른 계층의 모든 검증 부재를 의미하지 않는다. 최신 버전 수정 여부 미확인.
적용: task_id와 goal_id를 분리하고 requirement_id별 expected artifact, verifier, evidence hash, state를 저장한다. interrupt 시 suspended 상태와 resume cursor를 기록하고 별도 작업 완료 후 pending 목록을 확인한다. complete는 모든 필수 검증 성공 또는 명시적 범위 변경 후에만 허용. P4 shelved CL과 TeamCity build ID를 검증하고 submit은 승인과 분리한다.
장점: 누락/재작업 감소, 모델 교체 후 복귀 가능. 단점: 검증기 유지비와 지나치게 엄격한 완료 조건. 직접 토큰 절감량 미측정.
PoC: A 작업에 필수 산출물 3개, 중간 milestone 1개, B 독립 작업 삽입, compaction 유무 비교. premature complete 0건, pending 유실 0건, 검증 완료당 비용 측정. 평가: PoC 최우선.

## 3. Claude Code: Durable Artifact에 기록하기 전 claim 검증
원본: https://github.com/anthropics/claude-code/issues/113618 (12/02).
신규성: 지침을 매 turn 읽어도 검증되지 않은 결론이 계획/DoD/작업 지시로 영속화되는 사례를 16회 기록했다는 신고. 독립적으로 원본 기록을 확인하지는 못했다. 병렬 세션 전체에 전달해야 할 쓰기 중지 메시지가 한 세션에만 전달돼 저장소 검증이 약 6회 반복됐다는 사례도 포함한다.
원리: 잘못된 premise를 downstream agent가 상속하면 context를 줄여도 재작업이 늘어난다. claim을 assumption/observed/verified로 분리하고 producer command, source revision, artifact hash를 연결한다. 문자열 검색 결과를 의미 검증으로 취급하지 않는다. broadcast는 대상 snapshot과 ack를 저장한다.
적용: P4 diff 및 TeamCity 로그 기반 계획을 작성할 때 근거 없는 단정은 assumption으로 표시. 검증 가능한 acceptance criterion은 실제 fixture/command와 연결. Claude Code hook/Codex adapter에서 구조화된 ledger 쓰기를 검사하되 자유로운 탐색 메모까지 차단하지 않는다.
장점: 잘못된 handoff의 확산 억제. 단점: 검증 호출 추가 비용, 주관적 판단은 자동 검증 곤란. 실제 절감률 미측정.
PoC: 주석에만 존재하는 함수명, 이미 존재하는 테스트, 불가능한 상태를 포함한 fixture로 기존 prompt-only와 evidence gate 비교. 잘못된 확정 claim, 재검증 횟수, 비용, false rejection 기록. 평가: PoC.

## 4. OpenCode: Plugin context contract와 빈 digest의 조용한 실패
원본: https://github.com/anomalyco/opencode/issues/67801 (12/02 생성).
신고자의 v2.2.6 실험에서 opencode run은 session.idle 대신 session.execution.succeeded로 종료 이벤트를 보냈으며, 해당 시점 context()에 방금 끝난 assistant turn이 없었다. messages()도 해당 버전에서 존재하지 않았다고 한다. 실제 item shape와 normalizer의 기대 shape가 달라 매 turn 저장 digest가 빈 값이 됐다. 최신 버전의 독립 재현은 확보하지 못했다. 신고 본문에는 조사 기준 시각 이후 날짜로 표기된 재확인 문구가 있어 그 부분은 신규 근거로 사용하지 않는다.
신규성: API 호출 성공과 handoff payload의 유효성 불일치라는 구체적 사례. context 축약을 통해 토큰을 줄여도 빈 요약은 재탐색을 초래한다.
적용: runtime/version별 event 및 payload schema contract test. 원본 nonempty인데 digest empty면 실패 처리하고 마지막 유효 snapshot 유지. sequence watermark, assistant turn ID, digest hash를 저장하고 resume 후 실제 payload를 검증한다. Claude Code/Codex adapter에도 동일 원칙 적용.
장점: silent data loss 방지. 단점: 버전별 fixture 유지, 보수적 실패로 작업 중단. 절감량 미측정. 평가: 바로 적용 원칙.

## 5. Deep Agents Talon: malformed hook config의 fail-open
원본: https://github.com/langchain-ai/deepagents/issues/8130 (12/02), 중복 #8129는 별도 계산하지 않음. 제안 PR https://github.com/langchain-ai/deepagents/pull/8126 (병합 여부 미확인).
신고자는 source inspection으로 deepagents-talon 0.1.2, deepagents-code 0.2.16, commit 729cb5d9c14a3955bd3a7096ae86ccd49e9f7532에서 hooks.json decode 오류가 empty hook snapshot으로 처리되어 PreToolUse deny가 적용되지 않는다고 보고했다. 독립 실행 검증은 하지 않았다.
신규성: 기존 skill manifest 누락과 달리 실행 제한 정책 자체가 조용히 사라지는 문제. 직접 토큰 절감보다 위험한 실행과 복구 작업 방지가 목적.
적용: P4 submit 및 destructive command 정책은 모델 prompt와 분리된 runtime guard에서 검증. malformed config 시 실행 중단 또는 검증된 마지막 정책 유지, policy hash와 loaded hook count 기록. 안전 정책의 실패를 단순 경고로 취급하지 않는다.
PoC: mock tool 대상으로 정상/손상/누락 config와 reload 경합 테스트, 차단 누락 0건. 장점은 정책 보존, 단점은 설정 오류로 가용성 감소. 평가: 바로 적용 원칙.

## 6. 범주별 결과 및 측정 계약
workflow/orchestration/cache: TTL-aware 반복 작업 격리. durable state/handoff/ledger/task lifecycle: Goal/Turn 분리, pending resume, plugin digest. evidence verification: claim provenance와 완료 검증. skills/hooks/runtime adapter: hook config 검증 및 event schema. subagent isolation: 반복 작업의 소형 worker 제안이며 신규 비교 benchmark는 없음. progressive disclosure, RAG/selective retrieval, prompt/skill 경량화, tool output 축약, pruning/compaction, model routing: 이번 검색에서 별도 신규 검증 자료 미확보. gh-aw 신규 검색 결과에서 본문에 포함할 독립 검증 자료 미확보.
공통 PoC는 P4 리뷰, UE5 빌드 로그 분석, TeamCity 장애 대응 동일 fixture 각 30회. task_id/attempt_id/parent_id/model/provider_request_id/cache_read/cache_write/uncached_input/output/reasoning(중복 제외)/failure_cost/evidence_hash/verified_completion 수집. 총비용을 검증 완료 작업 수로 나누고 실패·재시도·요약 비용 포함. 품질, 승인 누락, 중복 submit도 검사. 신규 독립 비용 절감 benchmark는 없다. 우선순위는 반복 작업 비용 guard, evidence-bearing completion, plugin/hook 계약 검증이다.
