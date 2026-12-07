# 웹 리더 검색·수집 성능 작업

orchestrator: Claude

| 작업 | owner | model | effort | depends_on | parallel_group | files | verification | status |
|---|---|---|---|---|---|---|---|---|
| 검색 정규화 결과 재사용 | Claude | opus | medium | 없음 | 없음(순차) | web/src/catalog.js | `node --check`, `node --test tests/catalog.test.mjs tests/runtime-hardening.test.mjs` | completed |
| 문서 읽기 동시 실행 | Claude | opus | medium | 없음 | 없음(순차) | web/scripts/sync-content.mjs | `node --check` | completed |

검증 결과(2026-12-07): 구문 검사 통과, 카탈로그 테스트 6/6, 실행 안정성 테스트 3/3 PASS. 전체 `npm test`, `npm run build:fresh`(원격 저장소 수집 포함), 브라우저 확인은 하지 않았다.
