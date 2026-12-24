---
title: Claude Code 세션의 고정 비용 재기와 줄이기
category: tips
tags:
  - claude-code
  - token-optimization
  - context-management
  - subagent
  - mcp
  - plugins
source:
  - https://code.claude.com/docs/en/memory.md
  - https://code.claude.com/docs/en/sub-agents.md
  - https://code.claude.com/docs/en/prompt-caching.md
  - https://code.claude.com/docs/en/plugins/loading.md
  - https://code.claude.com/docs/en/skills.md
  - https://code.claude.com/docs/en/settings
  - https://code.claude.com/docs/en/permissions.md
  - https://code.claude.com/docs/en/mcp
  - 직접 측정 (2026-12-23, Claude Code CLI 2.1.346, Windows 11)
updated: 2026-12-23
---

# Claude Code 세션의 고정 비용 재기와 줄이기

> Claude Code 세션은 첫 요청부터 지시 파일, 에이전트 목록, 스킬 목록, MCP 도구 이름을 싣고 시작한다.
> 서브에이전트도 지시 파일을 싣고, 도구 목록에 따라 스킬 목록과 MCP 도구 이름까지 싣는다.
> 무엇이 얼마나 실리는지는 새 프로세스를 한 번 띄우면 잴 수 있다.
> 레포 여러 개를 모아 둔 작업 폴더에서 재 보니, 크게 줄일 수 있는 것은 `CLAUDE.md`가 아니라
> 쓰지 않는 MCP 커넥터, 에이전트를 많이 담은 플러그인, 서브에이전트의 도구 목록이었다.

아래 수치는 한 작업 폴더에서 2026-12-23에 잰 값이다. 환경이 다르면 값도 다르다. 재는 방법을 가져가고 수치는 예시로 본다.
"측정"이라고 적은 것은 직접 확인한 동작이고, "공식 문서"라고 적은 것은 문서에서 읽은 내용이다.

## 무엇이 고정으로 실리나

| 항목 | 실리는 때 | 줄이는 곳 |
|---|---|---|
| 시스템 프롬프트 | 항상 | 줄일 수 없다 |
| 기본 도구 정의 | 항상 | 쓰지 않는 도구를 권한 규칙으로 가린다 |
| `CLAUDE.md` 계층(사용자, 프로젝트, `@`로 가져온 파일)과 `paths` 없는 규칙 파일 | 세션과 서브에이전트가 시작할 때 | 파일 내용 |
| 메모리 색인(`MEMORY.md`) | 세션과 서브에이전트가 시작할 때 | 색인 줄 수 |
| 에이전트 목록(이름과 설명) | 세션이 시작할 때. 서브에이전트에는 실리지 않았다 | 플러그인 끄기 |
| 스킬 목록(이름과 설명) | 세션이 시작할 때. 서브에이전트는 도구 목록을 적지 않았거나 목록에 `Skill`이 있을 때 | 상한이 있어 잘 줄지 않는다(아래) |
| MCP 도구 이름 목록(처음부터 싣도록 표시된 도구는 정의까지) | 세션이 시작할 때. 서브에이전트는 도구 목록을 적지 않았을 때 | 권한 규칙, 커넥터 끄기, 서브에이전트 정의의 `tools`나 `disallowedTools` |
| MCP 서버 안내문 | 세션이 시작할 때 | 권한 규칙으로는 빠지지 않는다 |
| 훅이 넣는 문맥(`SessionStart` 등) | 훅마다 다르다 | 플러그인, 훅 설정 |
| 하위 폴더의 `CLAUDE.md`, 경로 한정 규칙 | 맞는 파일을 읽을 때 | 고정 비용이 아니다 |

MCP 서버를 빼고 잰 세션 하나의 첫 요청은 55,412 토큰이었다. 그 안에서 크기를 셀 수 있는 덩어리는 이랬다.

| 덩어리 | 글자 수 |
|---|---|
| 스킬 목록 (147개) | 28,774 |
| 에이전트 목록 (57종) | 16,720 |
| 프로젝트 `CLAUDE.md` | 5,910 |
| 사용자 규칙 파일 12개 | 4,824 |
| 메모리 색인 | 4,010 |
| `SessionStart` 훅이 넣은 문맥 | 3,405 |

여기에 들지 않은 기본 도구 정의(약 47,000자)와 시스템 프롬프트(약 11,000자)가 전체 글자 수의 절반 가까이를 차지했다.
MCP 서버를 연결하면 지연 도구 이름이 15개에서 758개로 늘고(그중 MCP 도구가 740개, 31,876자) 서버 안내문 14개(8,514자)가 더해져 77,175 토큰이 됐다.
커넥터 하나의 도구 3개는 이름에 더해 정의까지 실렸다(정의 1,884자).

## 재는 법

명령은 Bash 기준이다(Windows에서는 Git Bash). PowerShell 5.1에서 `>`로 저장한 파일은 인코딩이 달라 아래 스크립트가 읽지 못할 수 있다.

### 1. 새 프로세스로 첫 요청을 잰다

```bash
claude -p "OK라고만 답하라" --model haiku --output-format json > out.json
```

- 답이 한 턴으로 끝나므로 결과의 `usage`가 곧 첫 요청이다. `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`를 더한다.
- 모델은 재려는 세션과 컨텍스트 창 크기가 같은 것 가운데 가장 싼 것을 쓴다. 스킬 목록의 상한이 창 크기의 1%라서 창이 다르면 목록 크기가 달라질 수 있다.
  창 크기는 결과의 `modelUsage`에 있는 `contextWindow`로 확인한다(여기서 쓴 haiku는 1,000,000이었다).
  데스크톱 앱 세션(내장 버전 2.1.354)에서 스킬 목록과 MCP 도구 이름이 실리지 않는 서브에이전트를 모델만 바꿔 띄웠을 때는
  26,063과 26,036 토큰으로 거의 같았다(CLI에서는 모델을 바꿔 재지 않았다).
- 재려는 작업 폴더에서 실행한다. 사본이나 빈 폴더에서 재면 값이 달라진다(아래 "측정이 틀어지는 경우").
- 다른 Claude Code 세션의 셸에서 띄울 때는 그 세션이 넘겨준 환경 변수를 지우고 띄운다.
  `CLAUDE`, `ANTHROPIC`, `MCP_`로 시작하는 변수 가운데 일부가 자식 프로세스를 부모 세션에 묶는다. 아래 한 줄은 그 접두사의 변수를 그 셸에서 모두 지운다.
  API 키, 게이트웨이 주소, 설정 폴더를 이 접두사의 변수로 직접 지정해 쓰고 있다면(`ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, `CLAUDE_CONFIG_DIR` 등) 그 변수는 남긴다.

```bash
for v in $(env | cut -d= -f1 | grep -E '^(CLAUDE|ANTHROPIC|MCP_)'); do unset "$v"; done
```

### 2. 한 번에 하나만 바꾼다

- **MCP 변동 없애기**: MCP 서버는 연결되는 시점이 실행마다 달라서 값이 흔들린다. 빈 설정으로 MCP를 빼고 잰다. MCP의 효과는 따로 잰다.

  ```bash
  echo '{"mcpServers":{}}' > empty-mcp.json
  claude -p "OK라고만 답하라" --model haiku --output-format json --strict-mcp-config --mcp-config empty-mcp.json
  ```

- **설정 하나의 효과**: `--settings <파일>`은 그 실행에만 설정을 덧씌운다. 프로젝트 파일을 고치지 않고 켜고 끈 차이를 볼 수 있다.

  ```bash
  echo '{"enabledPlugins":{"<플러그인>@<마켓플레이스>":false}}' > variant.json
  claude -p "OK라고만 답하라" --model haiku --output-format json --settings variant.json
  ```

- **지시 파일의 효과**: 그 파일만 다른 폴더 두 개를 만들어 각각에서 잰다. 여기서는 작업 폴더 안의 하위 폴더 두 개에 옛 파일과 새 파일을 두고 쟀다.
  상위 폴더의 지시 파일도 함께 실리므로 절댓값이 아니라 두 값의 차이만 쓴다. 두 파일이 실제로 실렸는지는 3번 방법으로 확인한다
  (임시 폴더의 사본에서는 실리지 않은 적이 있다. 아래 "측정이 틀어지는 경우").
- **역할 정의의 효과**: `--agents <JSON 파일>`은 그 실행에만 쓰는 서브에이전트 역할을 정의한다. 에이전트 정의 파일을 고치지 않고 `tools`나 `disallowedTools`를 바꿔 가며 잴 수 있다.

  ```bash
  echo '{"probe":{"description":"probe","prompt":"Answer with one word.","disallowedTools":["mcp__*"]}}' > agents.json
  claude -p "Agent 도구로 probe 서브에이전트를 하나 띄워 OK라고만 답하게 하라" --model haiku --output-format json --agents agents.json > out.json
  ```

- **흔들림 확인**: 같은 프롬프트로 두 번 잰다. 여기서는 MCP를 빼면 값이 같았고(55,434와 55,434, 55,412와 55,412), MCP를 연결해도 연결 상태가 같으면 같았다(70,123과 70,123).
  MCP 없이 같은 설정으로 잰 열 번(프롬프트 문장은 여덟 가지)은 55,412 ~ 55,496이었다.

### 3. 무엇이 실렸는지 본다

세션 안에서는 `/context`가 보여 준다. 세션 밖에서는 세션 기록 파일을 읽는다.
기록은 `~/.claude/projects/<폴더 경로를 바꾼 이름>/<세션 ID>.jsonl`에 있고, 첫 답 앞에 놓인 `attachment` 줄이 첫 요청에 실린 덩어리다.
`CLAUDE_CONFIG_DIR`를 지정했으면 `~/.claude` 대신 그 폴더에 있다(공식 문서).
아래 스크립트는 1번의 결과 파일을 받아 덩어리별 글자 수를 큰 순서로 찍는다. 기록 형식은 공개된 규격이 아니라서 버전이 바뀌면 고쳐야 한다.

```js
// usage: node first-request.mjs out.json
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const parsed = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const result = Array.isArray(parsed) ? parsed.find((x) => x.type === 'result') : parsed;
const projects = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
const dir = fs.readdirSync(projects).find((d) => fs.existsSync(path.join(projects, d, result.session_id + '.jsonl')));
if (!dir) throw new Error('no transcript for session ' + result.session_id);

const sizes = {};
const add = (key, text) => { sizes[key] = (sizes[key] || 0) + String(text ?? '').length; };
const joined = (value) => [].concat(value ?? []).join('\n');
let first = null;
for (const line of fs.readFileSync(path.join(projects, dir, result.session_id + '.jsonl'), 'utf8').split('\n')) {
  if (!line) continue;
  const row = JSON.parse(line);
  if (row.type === 'assistant' && row.message?.usage) {
    const u = row.message.usage;
    first = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    break; // everything before the first answer is what the first request carried
  }
  const a = row.type === 'attachment' ? row.attachment : null;
  if (!a) continue;
  if (a.type === 'instructions') for (const f of a.files || []) add('instructions: ' + path.basename(path.dirname(f.path)) + '/' + path.basename(f.path), f.content);
  else if (a.type === 'agent_listing_delta') add('agent listing (' + (a.addedTypes || []).length + ' types)', joined(a.addedLines));
  else if (a.type === 'skill_listing') add('skill listing (' + a.skillCount + ' skills)', a.content);
  else if (a.type === 'deferred_tools_delta') {
    add('deferred tool names (' + (a.addedNames || []).length + ')', joined(a.addedNames));
    // tools marked to load up front arrive with their full definitions, on top of their names
    for (const d of a.surfacedDefinitions || []) add('tool definitions loaded up front (' + a.surfacedDefinitions.length + ')', JSON.stringify(d.definition));
  }
  else if (a.type === 'mcp_instructions_delta') add('mcp server instructions (' + (a.addedBlocks || []).length + ' servers)', joined(a.addedBlocks));
  // a hook that prints JSON shows up as hook_additional_context; one that prints plain text shows up as hook_success with content
  else if (a.type === 'hook_additional_context') add('hook context: ' + (a.hookName || a.hookEvent), joined(a.content));
  else if (a.type === 'hook_success' && a.content) add('hook output: ' + (a.hookName || a.hookEvent), joined(a.content));
}
console.log('first request input tokens: ' + first);
for (const [key, chars] of Object.entries(sizes).sort((x, y) => y[1] - x[1])) console.log(String(chars).padStart(8) + ' chars  ' + key);
```

- **훅 문맥**: 훅이 넣는 문맥은 두 가지로 남는다. JSON으로 넣는 훅은 `hook_additional_context`에, 일반 출력으로 넣는 훅은 `hook_success`의 `content`에 남는다. 스크립트는 둘 다 센다.
- **서브에이전트**: 서브에이전트의 기록은 `<세션 ID>/subagents/agent-*.jsonl`에 따로 남는다. 첫 `assistant` 줄의 `usage`가 그 서브에이전트의 첫 요청이다.
  탐침 프롬프트는 "Agent 도구로 `<역할>` 서브에이전트를 하나 띄워 OK라고만 답하게 하라"로 충분하다.
- **훅과 설정**: `--debug-file <경로>`를 주면 어떤 설정 파일에서 권한 규칙을 실었는지와 어떤 훅이 실행됐는지가 로그에 남는다.
  `Applying permission update`와 `Hooks:`가 들어 있는 줄을 찾는다.
- **결과 파일 다루기**: 디버그 로그에는 로컬 경로와 설정 내용이 남는다. 결과 파일과 로그는 저장소 밖이나 git이 무시하는 폴더에 두고, 공유하기 전에 내용을 확인한다.

### 4. 끄기 전에 쓰는지 조사한다

- 세션 기록에서 그 플러그인의 스킬, 에이전트, MCP 도구 호출 횟수를 센다.
- 지시 파일, 직접 만든 스킬, 에이전트 정의가 그 플러그인을 가리키는지 찾는다.
  호출 기록이 0회였던 플러그인 하나는 직접 만든 스킬이 가리키고 있어서 다시 켰다.
- 진단만 하는 플러그인(LSP 등)은 호출 기록이 남지 않는다. 기록이 없다고 안 쓰는 것이 아니다.

## 측정 결과

첫 요청 토큰의 변화다. 한 번에 하나씩 바꿔 가며 쟀다.

| 바꾼 것 | 변화 |
|---|---|
| 프로젝트 `CLAUDE.md`를 8,565자에서 5,910자로 (한국어) | −1,732 |
| 쓰지 않는 플러그인 7개 끄기 (에이전트 6종, 스킬 16개) | −555 |
| 에이전트 30종을 담은 플러그인 1개 끄기 | −3,325 |
| 스킬 43개와 에이전트 3종을 담은 플러그인 1개 끄기 | −511 |
| 쓰지 않는 커넥터 11개를 권한 규칙으로 막기 (도구 이름 340개) | −8,212 |
| 도구 이름이 330개인 커넥터 1개 막기 | −7,974 |
| 쓰지 않는 기본 도구 1개를 권한 규칙으로 가리기 (도구 정의 4,660자) | −1,695 |
| 쓰지 않는 기본 도구 3개를 권한 규칙으로 가리기 (도구 정의 9,099자) | −3,248 |
| 스킬 목록 예산을 절반으로 | −5,548 (권하지 않는다) |

서브에이전트의 첫 요청은 역할 정의의 도구 목록에 따라 갈렸다.

| 서브에이전트 | MCP 없음 | MCP 연결 |
|---|---|---|
| `tools`에 7개를 적은 역할 (`Skill` 없음) | 24,278 | 24,278 |
| `tools`에 10개를 적은 역할 (`Skill` 포함) | 37,524 | 37,524 |
| `tools`를 적지 않은 역할 | 39,082 | 60,078 |

`tools`를 적지 않았거나 `Skill`을 넣은 역할에는 스킬 목록이 통째로 실렸다. MCP 도구 이름 목록은 `tools`를 적지 않은 역할에만 실렸다.
이 역할의 두 값의 차이(약 21,000 토큰) 가운데 MCP 도구가 차지한 것은 약 19,400 토큰이었다(아래 표의 59,387 → 40,019).
대부분은 도구 이름 목록이고, 정의까지 함께 실린 MCP 도구 3개(정의 1,884자)가 들어 있다.
나머지는 MCP를 연결했을 때 이 역할에 더 실린 기본 도구 정의 두 개였다.
공식 문서는 `tools`를 생략하면 MCP 도구를 포함해 서브에이전트가 쓸 수 있는 도구를 모두 물려받는다고 적는다.
`tools`에 MCP 도구를 적은 역할은 재지 않았다. 어느 서브에이전트에도 에이전트 목록은 실리지 않았다.

`tools`를 적지 않은 역할에서 MCP 도구 이름을 빼는 길은 둘이었다(측정, MCP 연결). 표의 앞 두 줄과 뒤 두 줄은 서로 다른 역할로 재서 기준값이 다르다.

| 바꾼 것 | 서브에이전트 첫 요청 |
|---|---|
| 세션의 권한 규칙으로 커넥터 11개를 막기 | 60,078 → 51,866 (세션 쪽과 같은 −8,212) |
| 커넥터 1개를 더 막기 | 51,866 → 43,892 (세션 쪽과 같은 −7,974) |
| 역할 정의의 `disallowedTools`에 `mcp__*` 적기 | 59,387 → 40,019 (MCP 도구의 이름과 정의가 모두 빠진다) |
| 역할 정의의 `disallowedTools`에 서버 둘을 `mcp__<서버 이름>`으로 적기 | 59,387 → 48,139 (그 서버의 도구 이름만 빠진다) |

`disallowedTools`로 MCP를 뺀 역할에도 기본 도구와 스킬 목록은 그대로 실렸다.
정의 파일의 frontmatter에 `disallowedTools: mcp__*`를 적어도 같았다(다른 폴더에서 59,139 → 39,691).

## 측정하며 확인한 동작

**지시 파일**

- 세션이 떠 있는 동안 `CLAUDE.md`를 고치면, 그 세션은 컨텍스트가 압축될 때 새 내용을 다시 실었다(측정).
  압축 전에 띄운 서브에이전트는 옛 내용을 받은 때도 있고 새 내용을 받은 때도 있었다(측정, 원인은 확인하지 못했다).
  공식 문서는 프로젝트와 사용자 `CLAUDE.md`를 세션을 시작할 때 읽어 메모리에 두고 `/clear`, `/compact`, 재시작 때 다시 읽는다고 적는다.
  그래서 전후 비교는 새 프로세스로 한다.
- 서브에이전트는 `CLAUDE.md` 계층 전체를 받는다(측정, 공식 문서). 내장 Explore, Plan, web-fetch는 받지 않고,
  정의에 `omitClaudeMd`를 적은 서브에이전트는 관리 정책 파일만 받는다(공식 문서).
  `CLAUDE.md`에서 줄인 양은 서브에이전트 수만큼 곱해진다.
- `@`로 가져온 파일은 그것을 가져오는 `CLAUDE.md`와 함께 실린다. 나눠도 줄지 않는다(공식 문서). `paths`가 없는 규칙 파일도 시작할 때 실린다(공식 문서).
- 하위 폴더의 `CLAUDE.md`는 그 폴더의 파일을 Read할 때 실리고, 거기서 `@AGENTS.md`로 가져온 파일도 함께 실린다(측정).
  상위 폴더에 `CLAUDE.md`가 있으면 `AGENTS.md`만 있는 폴더의 `AGENTS.md`는 기본 설정에서 읽히지 않는다(공식 문서).

**경로 한정 규칙** (`.claude/rules/*.md`의 `paths`)

- `paths`에 맞는 파일을 Read하면 실린다. git이 무시하는 폴더의 파일이어도 실린다(측정).
- 공식 문서는 Read, Write, Edit와 일부 Bash 읽기 명령만 적는다. 파일을 읽지 않고 빌드나 배포 명령만 돌리는 작업에서는 실리지 않는다고 봐야 한다.
- 컨텍스트가 압축되면 사라졌다가 맞는 파일을 다시 읽을 때 실린다(공식 문서).
- 그래서 어기면 되돌릴 수 없는 규칙(확인 게이트, 금지)은 경로 한정 규칙에 두지 않는다. 놓쳐도 다시 하면 되는 실행 요령만 둔다.

**스킬과 에이전트 목록**

- 스킬 목록에는 상한이 있다. 기본값은 컨텍스트 창의 1%이고 `skillListingBudgetFraction`으로 바꾼다(공식 문서).
  상한에 걸려 있으면 플러그인을 꺼도 목록의 글자 수는 줄지 않는다. 빠진 자리만큼 남은 스킬의 설명이 길어진다
  (측정: 스킬 163개에서 147개로 줄였을 때 28,710자에서 28,774자. 설명이 잘린 스킬은 104개에서 95개로 줄었는데, 그중 7개는 빠진 스킬이고 전부 실리게 된 것은 2개다).
- 예산을 절반으로 줄이면 147개 가운데 116개가 설명 없이 이름만 남았다. 직접 만든 스킬 여러 개가 여기에 들었고, 기본 제공 스킬의 긴 설명은 그대로 남았다(측정).
  토큰은 줄지만 스킬이 제때 불리지 않을 위험이 커진다.
- 에이전트 목록은 잘리지 않고 그대로 실렸다(측정: 63종 18,016자). 에이전트를 많이 담은 플러그인을 끄면 그만큼 준다.
- 프로젝트 `.claude/settings.json`의 `enabledPlugins`에 `false`를 적으면 사용자 수준에서 켠 플러그인이 그 프로젝트에서만 꺼진다(측정, 공식 문서).

**MCP**

- `permissions.deny`에 `mcp__<서버 이름>`만 적으면 그 서버의 도구 이름이 첫 요청에서 빠진다(측정, CLI).
  서버 안내문은 그대로 남는다(측정).
- 세션의 권한 규칙은 그 세션이 띄운 서브에이전트에도 적용됐다(측정).
- MCP 도구는 보통 이름만 실리고 정의는 필요할 때 불러온다. 서버가 도구의 `_meta`에 `anthropic/alwaysLoad`를 `true`로 두면 그 도구가,
  사용자가 서버 설정에 `alwaysLoad: true`를 적으면 그 서버의 도구가 정의까지 처음부터 실린다.
  서버 설정에 `alwaysLoad: false`를 적으면(v2.1.287 이상) 서버가 표시한 도구도 지연된다. 여기까지는 공식 문서의 내용이다.
  여기서는 커넥터 하나의 도구 3개가 정의째 실렸다(정의 1,884자, 측정. 그 표시 때문인지는 확인하지 못했다).
  서브에이전트 정의에 `disallowedTools: mcp__*`를 적자 이 정의도 함께 빠졌다(측정).
- 데스크톱 앱은 커넥터 도구 이름에 서버 이름 대신 ID를 쓴다. 같은 규칙이 앱에서도 듣는지는 확인하지 못했다.

**기본 도구**

- `permissions.deny`에 도구 이름만 적으면 그 도구의 정의가 요청에서 빠진다(공식 문서).
  도구 하나(정의 4,660자)를 가리자 1,695 토큰, 셋(9,099자)을 가리자 3,248 토큰이 줄었다(측정, CLI).
  `Bash(rm *)`처럼 범위를 적은 규칙은 도구를 남겨 두고 맞는 호출만 막는다(공식 문서).
- 가린 도구를 쓰는 기능은 그 프로젝트에서 쓸 수 없다. 세션 기록에 호출이 없고 어떤 기능이 쓰는지 아는 도구만 고른다.

**설정 파일이 읽히는 범위**

- 프로젝트 `.claude/settings.json`은 세션을 시작한 폴더의 것만 읽혔다(측정, Windows).
  공식 문서도 공유 설정 파일은 세션의 기본 작업 폴더에서 읽으니 저장소 루트의 파일을 쓰려면 거기서 시작하라고 적는다.
  `CLAUDE.md`와 `.claude/agents`는 상위 폴더에서도 찾았다(측정).
- 그래서 상위 폴더 설정에 둔 훅, 읽기 차단 규칙, 플러그인 끄기는 하위 폴더에서 시작한 세션에 적용되지 않았다.
  디버그 로그에서 상위 폴더의 차단 규칙을 싣는 줄과 훅 실행 줄이 빠져 있었다.
- 어디서 시작해도 적용돼야 하는 안전장치는 사용자 수준 설정에 두거나, 세션을 늘 같은 폴더에서 시작한다.

## 측정이 틀어지는 경우

- **세션 안에서 전후를 비교한다.** 고친 지시 파일이 그 세션과 그 서브에이전트에 언제 반영되는지 일정하지 않았다.
- **빈 폴더에서 잰다.** 어떤 플러그인의 `SessionStart` 훅은 빈 폴더에서만 약 13,000자를 넣었다.
  그 플러그인을 끈 효과가 빈 폴더에서는 −5,686 토큰, 실제 작업 폴더에서는 −511 토큰으로 나왔다.
- **임시 폴더의 사본에서 잰다.** 신뢰하지 않은 임시 폴더의 사본에서는 `permissions.allow`가 무시됐고 프로젝트 `CLAUDE.md`도 실리지 않았다.
  `CLAUDE.md`가 빠진 원인은 확인하지 않았다.
- **MCP를 연결한 채 잰다.** 늦게 연결되는 서버가 첫 요청 전에 붙었는지에 따라 약 1,200 토큰이 흔들렸다(77,175 ~ 78,419).
  커넥터 여러 개의 효과를 차례로 잴 때 연결 상태가 실행마다 다르면 차이가 섞인다. 같은 연결 상태의 실행끼리 비교한다.
- **`claude -p`의 MCP 구성을 다른 세션의 것으로 본다.** 주소가 같은 MCP 서버가 플러그인과 claude.ai 커넥터 양쪽에 있으면 한 번만 연결된다.
  플러그인 쪽이 우선하지만 `claude -p`에서는 커넥터 쪽이 우선한다(공식 문서).
  여기서도 같은 서비스가 양쪽에 있었는데, `claude -p` 탐침에는 커넥터 쪽 도구 이름만 실렸고 플러그인 쪽 서버는 인증이 필요한 서버 목록에도 없었다.
  같은 날 데스크톱 앱 세션에는 플러그인 쪽 서버가 인증이 필요한 서버로 올라 있었다(측정).
  플러그인 쪽과 커넥터 쪽은 도구 이름의 접두사가 다르므로, 권한 규칙으로 막을 때는 쓰는 세션 종류의 기록에서 실리는 이름을 확인하고 적는다.

## 줄이는 순서

1. 먼저 잰다. `CLAUDE.md`는 생각보다 작다. 한국어 2,655자를 줄여 얻은 것이 1,732 토큰이다.
2. 쓰지 않는 MCP 커넥터를 가린다. 도구 이름 목록이 가장 큰 덩어리였고, `tools`를 적지 않은 서브에이전트도 함께 준다.
3. 에이전트를 많이 담은 플러그인 가운데 쓰지 않는 것을 끈다. 스킬 목록이 상한에 걸려 있으면, 스킬이 대부분인 플러그인은 꺼도 토큰이 조금만 준다.
4. 서브에이전트 정의에서 MCP 도구를 뺀다. `tools`를 적지 않은 역할은 MCP 도구 이름을 통째로 싣는다.
   `disallowedTools`에 `mcp__*`를 적거나, `tools`에 쓸 도구만 적는다(스킬이 필요한 역할은 `Skill`을 넣는다).
5. 호출 기록이 없는 기본 도구를 권한 규칙으로 가린다. 절감은 작고, 그 도구를 쓰는 기능을 잃는다.
6. `CLAUDE.md`는 확인 게이트와 금지를 남기고, 목록과 절차는 `docs/`로, 레포 하나에서만 쓰는 실행 요령은 경로 한정 규칙으로 옮긴다.

끈 것마다 근거(사용 기록, 가리키는 곳 조사)와 되돌리는 방법을 적어 둔다. 규칙을 옮기거나 줄였으면 옛 문서와 줄 단위로 대조한다.
