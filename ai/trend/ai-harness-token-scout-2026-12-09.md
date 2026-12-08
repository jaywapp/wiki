# AI Harness · Context/Token Optimization Scout — 2026-12-09

## 조사 범위
12월 8일 UTC 생성 GitHub 이슈를 Codex, Claude Code, Deep Agents, gh-aw, OpenCode에서 표본 검색했다. Wiki develop의 12/07~08 원문과 대화의 12/05~06 보고서를 비교했다. 전체 Wiki, 릴리스 및 커밋 전수 조사와 독립 실행은 미완료다. 아래는 공개 재현 또는 설계 제안이며 수정 릴리스로 확인된 것은 아니다.

## 1. Deep Agents: 축약된 컨텍스트의 접근 가능성 계약
원본: https://github.com/langchain-ai/deepagents/issues/8268 (12/08), 공식 문서 https://docs.langchain.com/oss/python/deepagents/overview#virtual-filesystem-access (이슈가 인용, 별도 열람 미실시).
deepagents 0.7.46에서 HarnessProfile.excluded_tools로 read_file을 제거해도 큰 사용자 메시지는 offload된다. 공개 EchoModel 재현은 API 키 없이 315,000자 입력이 1,376자 미리보기로 바뀌고 모델에는 task 도구만 남는 것을 보여준다. 문자 기준 99.56% 감소지만 나머지 원문을 읽을 수 없으므로 유효한 절감 성과가 아니다. FilesystemMiddleware의 직접 도구 설정에서는 read_file을 필수로 검사하지만 profile 경로에서는 그렇지 않다고 신고됐다.
신규성: 12/05의 과잉 축약, 12/07의 metadata 유실과 달리 실제 복원 권한/도구가 없는 상태의 참조 생성 문제다.
적용: P4 diff/TeamCity 로그를 artifact로 전환하기 전에 최종 effective tool catalog에서 읽기 도구와 해당 artifact의 접근 권한을 확인한다. 불가능하면 허용된 범위의 inline 전달 또는 명시적 budget 오류를 반환한다. subagent별 권한을 검증하고 원본 hash, 범위, revision, retrieval capability를 ledger에 남긴다. 장점: 정보 유실 및 무의미한 검색 방지. 단점: inline fallback 비용 및 큰 입력 거부 가능성. 실제 토큰/품질 절감 미측정. 평가: 바로 적용(계약 검사).

## 2. Deep Agents: 페이지 축약 알고리즘의 CPU 병목
원본: https://github.com/langchain-ai/deepagents/issues/8279 (12/08).
신고자는 0.7.44에서 read_file 한 번이 event loop를 최대 145초 막았으며 0.7.46에도 같은 코드가 있다고 설명한다. deepagents.middleware.filesystem._truncate_paginated_read가 줄 경계를 역순 순회하며 매번 _assemble_read로 전체 후보 문자열을 만들어 최악의 경우 이차 시간에 가까워진다. CPython 3.14 재현: 20k줄 0.4초, 50k줄 2.9초, 100k줄 12.3초. 기본 1,000줄은 영향이 없다고 보고됐다.
제안은 경계 위치와 헤더 길이만 계산하여 이분 탐색하고 마지막에 문자열을 한 번 조립하는 방식이다. 4,000개 무작위 window에서 결과 차이 없음, 개선안 300k줄 0.09초라는 신고자 계측이 있다. 서로 다른 입력 크기의 시간으로 정확한 배속을 계산하지 않는다. 토큰 절감은 동일 출력이므로 직접적으로 없다.
적용: P4/TeamCity 로그 adapter에서 요청 limit 상한, bounded pagination, offset 및 truncation receipt를 강제한다. 기존 구현과 결과 동등성 property test를 실행하고 빈 줄, 긴 줄, CRLF, UTF-8, budget 경계, 마지막 페이지를 포함한다. 장점: latency와 timeout 재시도 위험 감소. 단점: 헤더 길이 단조성 및 문자/토큰 예산 차이 검증 필요. 평가: 바로 적용(상한), PoC(알고리즘).

## 3. Claude Code: background subagent 대기 중 무의미한 모델 호출
원본: https://github.com/anthropics/claude-code/issues/115544 (12/08).
Windows Desktop Opus 환경에서 12/06 대기 시간에 echo idle 호출 645회가 발생했다고 신고됐다. no-op shell hook 차단 이후 12/08에는 실행 중인 loop가 없는 ScheduleWakeup stop 호출로 이동했다. 사용자 skill의 무응답 지침과 앱의 가시적 출력 요구 및 idle 알림이 충돌한 사례다. 실제 usage 수치와 요청별 input은 공개되지 않았다.
신규성: 12/08의 child 무산출물 종료와 달리 parent의 대기 상태 자체가 반복 추론을 일으킨다.
적용: 외부 orchestration ledger에 waiting_for_children 상태를 두고 완료 이벤트 또는 제한된 timeout까지 모델 재호출을 하지 않는다. 이벤트 유실에 대비한 결정론적 상태 조회는 모델 없이 실행한다. no-op 반복 검출은 도구 이름만이 아니라 상태 변화, 동일 결과 hash, 진행 가능한 작업 유무를 본다. 지원되지 않는 Claude Code 내부 제어를 가정하지 않고 외부 runner에서 적용한다. 장점: 반복 prefix 처리 감소. 단점: 이벤트 유실 시 지연, 정상 polling 오판. 절감량 미측정; 645회가 모두 제거 가능하다고 단정하지 않는다. 평가: PoC.

## 4. Claude Code: cloud scheduled child의 parent prompt 혼입
원본: https://github.com/anthropics/claude-code/issues/115578 (12/08).
2.1.339, Haiku 5.5, remote_cowork_trigger에서 child transcript 첫 user record에 부모의 저장 prompt가 isMeta=true, rowSource=harness로 들어가고 두 번째 record에 실제 Agent 지시가 들어간 공개 재현이다. child는 단순 문자열 응답 대신 부모의 Agent 호출 지시를 수행하려다 ToolSearch 실패 후 handback했다. 실제 API payload 독립 캡처나 다른 entrypoint 재현은 없다.
신규성: context isolation을 선언하는 것과 실제 child prompt 구성의 차이를 구체적으로 보여준다.
적용: P4 리뷰 child에게 작업 ID, 변경 범위, 필수 정책, 결과 계약만 전달하고 부모의 전체 orchestration 지시를 복제하지 않는다. 허용된 정책 상속은 유지한다. parent-only sentinel 및 child-only sentinel로 transcript와 가능한 실제 요청을 검사한다. 장점: 중복 context 및 역할 혼동 감소. 단점: 필요한 상위 제약 누락 가능성. 토큰 절감 미측정. 평가: PoC.

## 5. gh-aw: 모델 라우팅 보상의 결과 검증
원본: https://github.com/github/gh-aw/issues/86065 (12/08), 사례 https://github.com/github/gh-aw/actions/runs/48020251806 (이슈 인용).
agent job 성공, 출력 구조 및 threat detection만 확인하면 실제 safe-outputs 적용 실패도 routing success로 기록되는 문제다. 공개 사례에서 허용 범위 밖 파일 2개 수정으로 PR이 거절됐는데 routing win으로 기록됐다고 설명한다.
제안은 cancellation → agent 단계 인프라/제한 오류 → 모델 attribution 및 threat evidence → safe-output 결과 순서로 판정한다. 결정론적 모델 계약 위반은 failure, API/권한/push 장애 또는 불명확한 원인은 infrastructure skip으로 처리한다. 복구된 일시 오류는 최종 성공을 가리지 않도록 한다.
신규성: 12/08의 task acceptance를 adaptive model routing의 학습 보상에 연결하는 구체적 설계다.
적용: P4 허용 파일 범위, CL 검증, TeamCity 결과와 실제 반영 receipt를 모델별 성과 ledger에 연결한다. 비용은 실패 포함 전체 사용량으로 기록하되 모델 품질 보상과 인프라 장애는 분리한다. 장점: 저렴하지만 실패하는 모델의 과대평가 방지. 단점: 원인 분류 오류 및 skip 편향. 실제 비용 절감 미측정. 평가: PoC.

## 6. Runtime adapter 구성 일원화
원본: https://github.com/langchain-ai/deepagents/issues/8258 (12/08).
main 6dac17a28 기준 TUI/headless는 ServerConfig에서 create_cli_agent 인자 41개 중 38개를 연결하지만 ACP는 별도 경로에서 19개만 연결한다고 보고됐다. MCP 승인 관련 누락은 #8257에서 수정됐다고 이슈가 설명한다(독립 검증 미실시). 제안은 frozen SessionInputs와 순수 agent_kwargs(config, session) 함수, 명시적 transport-only 예외, 누락 인자 검사다.
적용: Claude Code/Codex adapter의 공통 TaskSpec과 runtime별 capability mapping을 분리하고 지원하지 않는 옵션은 명시적으로 거부한다. 정책, 모델, tool timeout, context budget, checkpoint 설정을 실제 effective config와 비교한다. 장점: 설정 drift와 재작업 감소. 단점: runtime 고유 기능의 과도한 공통화 위험. 절감 미측정. 평가: 바로 적용(계약 테스트), PoC(공통 builder).

## 7. 실험 계획과 중복 제거
우선순위는 artifact retrieval 계약, event-driven waiting, routing reward 검증, child prompt isolation, pagination 성능 순이다. 동일 P4 CL/TeamCity fixture로 baseline/개선 각 30회(제안)를 비교하고 cold/warm cache를 분리한다. 누적 input/cached input/output의 포함 관계를 확인하고 실제 비용, 호출 수, p95 latency, 검증 성공률, 성공 작업당 비용을 기록한다. mock으로 접근 불가 artifact, parent sentinel 혼입, child 이벤트 지연/중복, 모델 계약 거절, 인프라 오류를 재현한다. durable ledger에는 task/attempt/child ID, revision, artifact hash, event cursor, acceptance receipt, routing attribution을 보존한다.
gh-aw #86063의 13,061바이트 계약을 7,500바이트 이하로 축소하는 제안은 12/06~08 prefix 경량화 조사와 중복되어 독립 항목에서 제외했다. 실제 token 지표도 누락됐다. Codex의 높은 cache 적중률에도 quota가 소모된 #66454는 기존 사례와 중복되어 제외했다.
조사 범위: workflow/orchestration, hooks의 한계, selective context/tool output, subagent isolation, runtime adapter, durable state/handoff/ledger, evidence verification, task lifecycle, model routing을 다뤘다. RAG 검색 알고리즘, compaction, cache 정책, skill/prompt 경량화의 별도 신규 검증 자료는 확보하지 못했다. 공식 릴리스 및 논문 전수 조사, 소스 직접 검증, 독립 benchmark 실행은 미완료다.
