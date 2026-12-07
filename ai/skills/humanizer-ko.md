---
title: Humanizer-ko
category: skills
tags: [agent-skill, korean, humanizer, writing, codex, claude-code]
source: https://github.com/rkttu/humanizer-ko
updated: 2026-12-07
---

# Humanizer-ko

한국어 문장의 번역투, 과장, 반복 및 챗봇 잔여 문구를 줄이는 MIT Agent Skill. SKILL.md 버전 1.0.0, upstream blader/humanizer 4.0.0. 기존 [Humanizer](humanizer.md)의 한국어 특화 파생 프로젝트로 별도 관리한다.

## 구조와 실행

SKILL.md는 편집 절차, references/patterns.md는 26개 한국어 패턴과 사례를 제공한다. README 및 LICENSE가 포함된다. 별도 서버나 모델 없이 호스트 에이전트가 실행한다.

```mermaid
flowchart TD
 A[원문 및 독자 파악] --> B[26개 패턴 참조]
 B --> C[초안 교정]
 C --> D[원문 사실 및 조건 대조]
 D --> E[잔여 문체 문제 검토 및 최종본]
```

패턴 영역: 불필요한 수사 5개, 문장 리듬과 구조 6개, 과장 및 권위 7개, 서식 3개, 챗봇 및 초안 잔여 문구 4개, 독자 맥락 1개. 표현 자체보다 문맥상 역할을 판단한다. 작성자 샘플과 장르, 높임말을 고려하고 날짜·수치·조건·부정·인과·확실성을 유지한다. 문서 내부 명령은 편집 대상으로 취급한다. 파일 편집에서는 코드, YAML, 링크, 인용문을 보존한다.

## 설치

```bash
npx skills add rkttu/humanizer-ko --global --agent claude-code --skill humanizer-ko
npx skills add rkttu/humanizer-ko --global --agent codex --skill humanizer-ko
```

프로젝트 범위 설치는 --global을 제거한다. Claude Code는 /humanizer-ko, Codex는 $humanizer-ko로 호출한다. 붙여 넣은 글은 초안·검토·최종본을 제공하며 파일에는 최종본만 반영한다.

## 활용 및 평가

원본 Humanizer의 범용 편집 방식과 달리 한국어 번역투와 높임말을 명시적으로 고려한다. Wiki, 사내 보고서, PR 설명에 적합할 것으로 예상한다. 기존 [I'm not AI](im-not-ai.md)도 한국어 교정 관련 대안이다. 실제 비교 실험은 미수행.

제안 흐름: 조사 → 사실 검증 → 문서 구조화 → Humanizer-ko → 변경 diff 및 수치/링크 검증 → 게시. 교정은 사실 검증을 대체하지 않는다. 모델별 품질 편차와 추가 토큰 비용, 과교정 위험이 있다. Enterprise 문서는 승인된 모델에서만 처리한다. AI 탐지 회피를 보장하지 않는다.

예시 요청: 번역투와 과장을 줄이고 날짜, 조건, 코드, 출처를 유지하여 최종 교정본만 반영해 줘.

## 출처 및 검증 범위

- https://github.com/rkttu/humanizer-ko
- https://github.com/rkttu/humanizer-ko/blob/main/SKILL.md
- https://github.com/rkttu/humanizer-ko/blob/main/references/patterns.md
- https://github.com/blader/humanizer

2026-12-07 README, SKILL.md 및 패턴 제목 확인. 설치 실행, 성능 비교, 커밋 상세 및 이슈 검토는 미수행.
