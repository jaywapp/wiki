# 웹 리더 읽기 흐름·첫 로딩 작업

orchestrator: Claude

| 작업 | owner | model | effort | depends_on | parallel_group | files | verification | status |
|---|---|---|---|---|---|---|---|---|
| 콘텐츠 나누기 | Claude | 기본 | medium | 없음 | 없음(순차) | web/scripts/split-content.mjs, web/scripts/sync-content.mjs, web/scripts/package-vercel.mjs, web/vercel.json, web/.gitignore | `node --test tests/reading-flow.test.mjs` | completed |
| 필요할 때 받기 | Claude | 기본 | medium | 콘텐츠 나누기 | 없음(순차) | web/src/content-source.js, web/src/main.js, web/src/updates.js | 같은 테스트, 화면 흐름 확인 | completed |
| 읽기 화면·위치 기억·정렬 | Claude | 기본 | medium | 필요할 때 받기 | 없음(순차) | web/src/view-state.js, web/src/main.js, web/src/style.css | 같은 테스트, 화면 흐름 확인 | completed |
| 실제 브라우저 확인 | Claude | 기본 | medium | 위 전체 | 없음(순차) | 없음 | Vercel 미리보기에서 1440px·500px 확인 | completed |

검증 결과(2026-12-23): 구문 검사 통과. 읽기 흐름·카탈로그·실행 안정성 테스트 14/14 PASS. 가상 DOM에 마크다운 라이브러리 대역을 넣고 실제 문서 419개로 문서 열기, 목록 복귀 위치, 문서 간 이동, 검색 정렬, 없는 문서, 받기 실패와 재시도를 확인했다. `npm ci`가 필요한 전체 `npm test`와 빌드는 로컬에서 하지 않았다.

미리보기 확인(2026-12-24, 커밋 `a266c56`): Vercel 빌드 성공. 1440px에서 문서 열기, "목록으로"로 같은 위치 복귀, 문서 주소 바로 열기, 없는 문서 안내, 다이어그램을 확인했다. 500px에서 목록 중간 문서를 열고 뒤로 가기로 같은 위치 복귀, 검색 관련도순("supabase" 14개), 업데이트 화면을 확인했다. 실제 휴대폰과 500px보다 좁은 화면은 확인하지 않았다.
