---
title: CrowdGPT — 커뮤니티 분산 LLM 학습
category: tools
tags: [llm, distributed-training, federated-learning, gpu, opensource]
source: https://crowdgpt.net
updated: 2026-12-01
---

# CrowdGPT

## 핵심 요약
개인 PC의 연산 자원을 활용해 공개 언어 모델을 공동 사전학습하는 프로젝트다. 중앙 GPU 클러스터 대신 자원봉사자의 GPU를 사용하지만 작업 할당 및 병합에는 중앙 Coordinator가 필요하다. 코드 라이선스는 GPL-3.0으로 README에 표시된다. 모델·데이터 라이선스는 별도 확인해야 한다.

## 구조
```mermaid
flowchart TD
 H[Hugging Face 공개 데이터 및 가중치] --> W[참여자 GPU]
 C[Coordinator] -->|작업 할당| W
 W -->|Weight Delta| V[검증 및 병합]
 V --> H
```
공식 사이트와 README에 근거한 개념도. 공식 설명상 약 10MB 데이터 조각을 받아 로컬 학습하고 가중치 차이를 압축해 업로드한다. README는 호환 하드웨어의 참여자 3명을 한 풀로 배정하고 동일 데이터와 seed 및 step 수로 교차 검증한다고 설명한다. 서버는 이상치를 제거하고 결과를 병합한다. NaN/Inf, 크기, norm 검사는 방어 수단이지 공격 방지 보장은 아니다.

## 구현과 현재 상태
- Python/PyTorch, client.py, crowd_diloco.py, crowd_mosaic.py, crowd_dust.py 등.
- README의 v4.1 변경 기록은 v1.5 학습 시작 및 backprop, SOLO, ReLoRA, DUST, MOSAIC 옵션을 설명한다. 기본 경로는 backprop이며 sparse delta 압축과 multi-token prediction은 선택 사항이다.
- 공식 사이트는 1B 모델, 24층, Qwen3 tokenizer, BF16을 표기하지만 README는 Crowd-v1을 658M decoder, 2048 context, engram lookup table로 설명한다. 표기 차이의 원인과 정확한 총 파라미터 수는 미검증이다.
- 사이트 로드맵: v1 공개, v1.5 진행 중, v2 계획. README의 배지와 변경 기록 버전 표기도 일치하지 않아 최신 릴리스 버전은 확정하지 않는다.
- 공개 벤치마크는 일반 영어 성능 중심이며 개발자도 모델 지능을 증명하지 않는다고 주의한다. 실제 성능 및 현재 실시간 학습량은 독립 검증하지 않았다.

## 실행
Windows/Linux/macOS, CUDA/ROCm/DirectML/MPS/XPU/CPU 지원을 문서에 명시한다. 디스크 약 6GB, 안정적인 인터넷 필요. CPU는 느리다. Linux Docker 옵션도 제공한다.
설치 전 스크립트 및 의존성을 검토하고 격리된 개인 환경을 사용한다. 설치 후 다음 명령으로 환경 진단 및 제한된 라운드 시험이 가능하다.
```bash
crowdgpt --doctor
crowdgpt --headless --anon --rounds 1
```
실행 자체는 이번 조사에서 수행하지 않았다.

## 평가
장점: 공개 학습 과정, 이기종 자원 참여, 가중치 및 데이터 공개, 분산 학습 실험 가능.
제약: 중앙 서버 및 Hugging Face 의존, WAN 전송 지연, 이기종 GPU 편차, 중복 검증 연산, 악성 업데이트 및 데이터 오염 가능성. 0달러는 프로젝트의 목표이며 전력·통신·장비 마모·운영 비용까지 0이라는 뜻이 아니다. 탄소 절감도 독립 측정이 필요하다. 개인 파일을 사용하지 않는다는 공식 주장은 보안 감사 결과로 간주할 수 없다.
업무 적용: 사내 유휴 GPU 활용 연구의 참고 구조로 가치가 있지만 외부 공개 학습망에 기업 장비를 연결하기 전 보안 및 IT 정책 승인이 필요하다. 코딩 에이전트나 ChatGPT 대체 서비스로 즉시 도입하기보다 분산 사전학습 PoC로 평가한다.
비교 관점: BOINC/Folding@home은 자원봉사 컴퓨팅, Petals는 분산 모델 실행 중심, CrowdGPT는 공동 모델 학습 중심이다.

## 출처
- https://crowdgpt.net
- https://github.com/Vxtzq/CrowdGPT
- https://github.com/Vxtzq/CrowdGPT/blob/main/docs/ARCHITECTURE.md (추가 조사 대상)
- https://huggingface.co/Vxtzq/Crowd-v1 (README 링크, 모델 카드 별도 검증 필요)
- https://github.com/Vxtzq/CrowdEval (README 링크, 벤치마크 별도 검증 필요)
