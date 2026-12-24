# ADB로 안드로이드 앱 화면을 자동 조작하기 — 명령 패턴과 함정

> 2026-12-25, USB로 연결한 공기계의 앱에서 "파일 고르기 → 올리기 → 확인"을 PC에서 자동으로 돌리며 정리.
> 루팅이나 앱 수정 없이 `adb`만으로 화면을 읽고 누르는 방법. Windows + Git Bash 기준.

## 기본 틀: 읽고 → 확인하고 → 누른다

화면의 글자와 위치를 `uiautomator dump`로 읽고, 기대한 글자가 있을 때만 그 가운데를 누른다.

```sh
export MSYS_NO_PATHCONV=1
ADB="$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe"
"$ADB" shell input keyevent KEYCODE_WAKEUP; sleep 1.5
"$ADB" shell wm dismiss-keyguard; sleep 1
"$ADB" shell uiautomator dump /sdcard/ui.xml
"$ADB" pull /sdcard/ui.xml ui.xml && "$ADB" shell rm -f /sdcard/ui.xml
"$ADB" shell "dumpsys window | grep mCurrentFocus=Window"     # 지금 어느 화면인지
# 글자가 있는 노드만: bounds | text | content-desc | resource-id
grep -o '<node [^>]*>' ui.xml | grep -Ev ' text="" [^>]*content-desc=""' \
  | sed -E 's/.* text="([^"]*)".* resource-id="([^"]*)".* content-desc="([^"]*)".* bounds="([^"]*)".*/\4 | \1 | \3 | \2/'
"$ADB" shell input tap 540 2343                               # bounds의 가운데
```

스크린샷은 `screencap -p /sdcard/sc.png` 뒤 `pull`. 절반 크기로 줄여 보면 그림 좌표 x2가 누를 좌표다.

## 함정

1. **Git Bash가 `/sdcard/...`를 Windows 경로로 바꾼다.** `export MSYS_NO_PATHCONV=1`을 먼저 한다.
2. **`while read` 루프 안의 adb가 표준 입력을 먹어 루프가 한 번만 돈다.** 루프 안의 모든 adb 호출에 `</dev/null`을 붙인다.
3. **깨운 직후의 첫 화면 읽기는 잠금화면일 수 있다.** 포커스가 `NotificationShade`로 나오면 그때 보낸 키(BACK 등)는 버려진다. 포커스를 다시 확인하고 보낸다. 화면 꺼짐 시간이 짧으면 누르기 직전마다 `KEYCODE_WAKEUP`을 보낸다.
4. **고정 좌표는 배너나 팝업이 끼면 엉뚱한 것을 누른다.** 좌표는 참고로만 두고, 매번 글자를 읽어 확인한 뒤 누른다. 광고 띠가 버튼 근처에 생기는 앱에서는 특히 그렇다.
5. **`adb push`한 파일이 갤러리나 앱의 고르는 화면에 안 보인다.** 미디어 등록을 직접 시킨다.
   ```sh
   "$ADB" shell "content call --uri content://media/ --method scan_file --arg '/sdcard/Movies/x/a.mp4'"
   "$ADB" shell "content query --uri content://media/external/video/media --projection _display_name:_size:is_pending"
   ```
   사진은 `images/media`. `adb push`는 파일 수정 시각을 그대로 옮긴다. 파일 이름의 날짜나 수정 시각으로 묶는 앱이면 PC에서 먼저 맞춰 둔다.
6. **폰에서 지운 뒤 목록에 남는 경우.** `/sdcard` 아래를 `rm`으로 지우면 Android 11 이상에서는 미디어 목록에서도 빠진다. 위 `content query`에 `--where "_data LIKE '%/x/%'"`를 붙여 남은 줄이 없는지 본다.

## 진행과 결과를 화면 밖에서 확인하기

- **알림 읽기**: 업로드 같은 긴 작업은 앱의 알림에 진행이 나온다.
  ```sh
  "$ADB" shell "dumpsys notification --noredact | grep -A6 'pkg=<패키지>' | grep -E 'android.title=|android.text=|android.progress='"
  ```
- **영상이 실제로 재생되는지**: 1.5초 간격으로 스크린샷 두 장을 찍어 비교한다. 같으면 멈춰 있는 것이다.
  ```sh
  ffmpeg -i a.png -i b.png -filter_complex psnr -f null - 2>&1 | grep -o "average:[0-9a-z.]*"   # inf = 같은 화면
  ```
- **앱이 서버에 올린 것인지 폰의 파일을 보여 주는 것인지**: 폰의 사본을 지우고 `am force-stop <패키지>`로 완전히 닫았다가 다시 열어 본다.

## 사람이 없을 때 돌릴 때의 원칙

- 되돌릴 수 없는 버튼(올리기, 보내기)은 **누르기 직전에 기록하고 한 번만** 누른다. 반응이 없어 보여도 다시 누르지 않고 결과부터 확인한다.
- 고른 개수, 버튼에 적힌 개수, 끝난 뒤의 완료 표시 개수를 기대값과 대조한다. 하나라도 다르면 진행하지 않는다.
- 로그인, 약관, 결제, 권한 요청처럼 사람이 정해야 하는 화면이 나오면 누르지 않고 멈춰서 화면의 글을 적는다.
- 지우는 것은 확인된 항목만, 이름을 하나씩 지정한다. PC 쪽은 휴지통으로 보낸다(PowerShell 5.1).
  ```powershell
  Add-Type -AssemblyName Microsoft.VisualBasic
  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($path, 'OnlyErrorDialogs', 'SendToRecycleBin')
  ```
- 단계별 상태를 파일에 남겨 다음 실행이 이어 할 수 있게 한다. "눌렀는데 결과를 모름" 상태는 다시 누르지 않는 상태로 따로 둔다.
