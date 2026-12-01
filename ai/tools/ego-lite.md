---
title: ego (lite) — Agent-native Browser
category: tools
tags: [ai, agent, browser, chromium, automation, skill]
source: https://lite.ego.app/ko
updated: 2026-12-02
---

# ego (lite)

## 개요
사용자와 AI 에이전트가 하나의 Chromium 브라우저에서 별도 작업 공간(Space)을 사용하도록 설계된 웹 자동화 도구다. 기존 로그인 세션을 활용하고 도구 호출 왕복 및 사용자 탭 조작 충돌을 줄이는 것이 목적이다.

## 기능과 구조
- ego-browser Skill을 통해 Claude Code, Codex, Cursor, Gemini CLI, OpenClaw 등 셸 실행 가능한 에이전트와 연결한다.
- Chrome 프로필, 로그인 세션, 확장 프로그램 등을 가져올 수 있다고 안내한다.
- 엔진 내부 시맨틱 Snapshot과 ref 기반 요소 조작, JavaScript 일괄 실행을 제공한다.
- 교차 출처 iframe, Shadow DOM 및 임베디드 위젯 접근을 지원한다고 설명한다.
- Space별 병렬 실행이 가능하다. Space는 작업 분리 기능이며 보안 격리 경계인지는 미검증이다.

공식 기능을 바탕으로 재구성한 논리 구조(내부 구현 미검증):

```mermaid
flowchart TD
 A[Claude Code / Codex / 기타 Agent] --> B[ego-browser Skill]
 B --> C[Chromium Runtime]
 C --> D[Agent Space A]
 C --> E[Agent Space B]
 C --> F[User Space]
 D --> G[브라우저 프로필 및 로그인 세션]
 E --> G
 F --> G
 G --> H[웹 서비스]
```

## 공식 자체 벤치마크
2026-12-02 홈페이지 확인 수치. 독립 재현 실험은 수행하지 않았다.

| 도구 | 평균 시간(초) | 완전 성공률 | 평균 비용(USD) |
|---|---:|---:|---:|
| ego-browser | 398 | 93.5% | 1.64 |
| chrome-devtools-cli | 587 | 61.3% | 4.95 |
| agent-browser | 605 | 62.9% | 2.66 |
| browser-harness | 615 | 77.4% | 2.43 |
| playwright-cli | 648 | 71.0% | 3.42 |

agent-browser 대비 시간 약 34%, 비용 약 38% 감소(공개 평균값 기준). 개별 업무에서의 재현성은 미확인이다.

## 대안과 도입 판단
Playwright는 결정적인 반복 테스트 및 코드 기반 자동화에 적합하고, agent-browser는 CLI 기반 브라우저 제어에 적합하다. ego는 사용자 로그인 환경과 병렬 Space를 결합한 대화형 자동화에 강점이 있다. 기존 도구의 세션 재사용 가능성을 배제해서는 안 된다.

## 설치 및 활용
공식 문서는 macOS용으로 안내하며 Windows 다운로드는 확인되지 않았다. Windows 출시 알림이 안내되어 있다. Linux 지원도 확인되지 않았다. 브라우저 무료 안내와 모델 실행 비용은 구분해야 한다.
온보딩 후 에이전트에서 /ego-browser 명령과 자연어 작업 지시를 사용한다.

업무 적용 후보: 로그인 후 자료 조사, 사내 웹 시스템 조회, 청구서 다운로드, SaaS 데이터 정리, 웹 앱 탐색 테스트. Windows 업무 환경에서는 지원 확인 후 PoC를 권장한다.

## 보안 및 한계
제조사는 브라우저 데이터의 로컬 저장을 안내하지만, 에이전트가 읽은 데이터가 외부 모델에 전달되는지는 별도 검토해야 한다. 전용 최소권한 계정, 읽기 전용 시작, 외부 전송 제한, 변경/결제 승인, 프롬프트 인젝션 방어 및 실행 감사가 필요하다. Chromium 패치 주기와 기업 정책 호환성도 검증해야 한다. 소스코드, 라이선스, 실제 설치 및 성능 재현은 이번 조사에서 확인하지 않았다.

## 출처
- https://lite.ego.app/ko
- https://lite.ego.app/document/ko/docs/product-introduce
- https://github.com/citrolabs/ego-lite (기존 문서의 참고 링크, 이번 조사에서는 저장소 내용 미검증)

조사일: 2026-12-02.
