# Expo·React Native에서 아이콘 라이브러리가 번들을 키울 때 (Metro barrel shim)

## 증상

Expo(SDK 54) 앱의 Android JS 번들이 11.1MB였고, Hermes 바이트코드는 14.0MB였다. 소스맵으로 원본 파일별 크기를 집계해 보니 `phosphor-react-native`가 5.6MB, `lucide-react-native`가 1.6MB였다. 둘을 합치면 번들의 65%다. 앱이 실제로 쓰는 아이콘은 lucide 92개와 phosphor 25개뿐이었다.

## 원인

Metro는 production 번들에서도 barrel 진입점(`import { X } from "lucide-react-native"`)을 tree-shaking하지 않는다. 그래서 패키지가 내보내는 아이콘 수천 개가 모두 번들에 들어간다. phosphor는 `react-native` 필드가 `src/index.tsx`를 가리켜서, 모든 아이콘의 TSX 원본까지 함께 들어간다.

## 해결: Metro `resolveRequest`로 앱 import만 shim에 연결

소스 파일 수십 개의 import를 고치는 대신, 다음 세 가지를 만든다.

1. **생성 스크립트**: 앱 소스의 named import를 모아 `src/ui/icon-shims/{lucide,phosphor}.ts`를 만든다. 두 패키지는 아이콘별 경로를 공식 `exports`로 제공한다.
   - lucide: `lucide-react-native/icons/<kebab>`, default export. 이름과 파일의 대응(별칭 포함, 예: `Trash2` → `trash`, `AlertCircle` → `circle-alert`)은 `dist/esm/lucide-react-native.mjs`의 `export { default as A, default as B } from './icons/x.mjs'` 줄을 파싱해 얻는다.
   - phosphor: `phosphor-react-native/src/icons/<Name>`, named export(`Name`, `NameIcon`).
2. **`metro.config.js`**: 출발 파일이 앱 소스(`App.tsx`, `src/`)이고 모듈 이름이 두 패키지 중 하나면 shim 파일을 돌려준다. node_modules 안의 import는 건드리지 않는다.
3. **동기화 테스트**: verify에 `node scripts/icon-shims.mjs --check`를 넣는다. 새 아이콘을 쓰고 shim을 다시 만들지 않으면 테스트가 실패한다.

```js
// metro.config.js (요지)
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const shim = iconShims[moduleName];
  const origin = shim && context.originModulePath ? path.normalize(context.originModulePath).toLowerCase() : "";
  if (shim && (origin === appEntry || (origin.startsWith(appSource) && !origin.startsWith(shimDir))))
    return { type: "sourceFile", filePath: shim };
  return (resolveUpstream ?? context.resolveRequest)(context, moduleName, platform);
};
```

결과: JS 번들 11,106,393B → 3,662,720B, Hermes 14,044,582B → 5,860,358B, Android export 27.2MB → 19.0MB.

## 주의할 점

- **TypeScript**: shim 파일을 tsconfig에 넣으면 phosphor `.tsx` 원본까지 타입 검사되어, 패키지 내부에서 오류가 난다. shim은 앱 코드가 import하지 않고 Metro만 쓰므로 tsconfig `exclude`에 넣는다. 앱 코드는 원래대로 패키지 타입으로 검사된다.
- **런타임 undefined**: shim에 없는 이름을 import하면 TypeScript는 통과한다. 그러나 번들에서는 그 값이 `undefined`가 되어 화면을 그릴 때 "Element type is invalid" 오류가 난다. 동기화 테스트가 이것을 막는 유일한 장치다. 그래서 생성기는 다음을 지킨다.
  - 재export(`export { X } from`), 동적 import, default import, `require`는 따라가지 못하므로 조용히 넘기지 말고 오류로 처리한다.
  - `import type { … }`는 값이 아니므로 허용한다.
  - import 목록 안의 주석은 지우고 파싱한다.
  - phosphor 파일마다 그 이름이 실제로 export되는지 확인한다.
- **스캔 범위와 리다이렉트 범위를 같게** 한다. Metro가 돌리는 파일을 생성기가 훑지 않으면, 그 파일의 아이콘은 테스트를 통과하고도 런타임에 `undefined`가 된다.
- 웹(Next.js)은 `optimizePackageImports`가 이 두 패키지를 기본으로 처리하므로 같은 문제가 없다.

## 크기 측정 방법

`expo export --platform android --source-maps --no-bytecode`로 JS 번들과 소스맵을 만든다. 소스맵이 `sections` 형식(인덱스 맵)일 수 있으니 섹션별 offset을 반영해 VLQ를 디코딩하고, 생성된 바이트를 원본 파일·패키지별로 합산한다.

출처: 경충FC 앱 성능 점검(2026-11-30), gyungchung PR #375.
