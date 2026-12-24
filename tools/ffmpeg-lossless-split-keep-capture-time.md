# ffmpeg로 영상을 재압축 없이 60초 미만으로 나누고 촬영 시각 유지하기

> 2026-12-24, 업로드 길이 제한이 있는 앱에 올리려고 긴 mp4 여러 개를 나누면서 정리했다.
> 확인 환경: Windows 11, ffmpeg 9.0.1 (gyan.dev full build), Python 3.12, Git Bash.

## 요약

- 화질을 건드리지 않으려면 `-c copy`와 segment muxer로 나눈다. 이 방식은 키프레임에서만 자를 수 있다.
- `-segment_times`에 키프레임 시각을 그대로 주면 **그다음 키프레임에서 잘린다.** 조금 앞 시각을 줘야 한다. ([함정](#함정-지정한-키프레임보다-하나-뒤에서-잘린다))
- 조각마다 촬영 시각을 `creation_time`(파일과 각 트랙), 파일 수정 시각, 파일 이름 세 군데에 넣는다.
- 패킷 수와 패킷별 체크섬으로 조각을 이어 붙인 것이 원본과 같은지 확인한다.

## 1. 원본 조사

길이와 촬영 시각(UTC)을 본다. `creation_time`은 파일과 각 트랙에 따로 들어 있다.

```bash
ffprobe -v error -show_entries "format=duration:format_tags=creation_time:stream=codec_type:stream_tags=creation_time" -of default=nw=1 input.mp4
```

키프레임 위치를 뽑는다. `flags`에 `K`가 있는 줄이 키프레임이다.

```bash
ffprobe -v error -select_streams v:0 -show_entries packet=pts_time,flags -of csv=p=0 input.mp4
```

확인한 파일들은 키프레임 간격이 3초였다. 그러면 자를 수 있는 지점도 3초 단위다.

## 2. 자를 지점 정하기

1. 조각 수 `N = ceil(길이 / 59.0)`. 한도가 59.5초라면 소리 프레임이 조금 넘치는 것을 감안해 59.0으로 계획한다.
2. 이상적인 지점 `i × 길이 / N`(i = 1..N-1)마다 가장 가까운 키프레임을 고른다.
3. 모든 조각이 한도 이하인지 확인하고, 넘으면 `N`을 하나 늘려 다시 고른다.

## 3. 분할

```bash
ffmpeg -i input.mp4 -map 0 -c copy -f segment -segment_times 56.5,113.5 \
  -reset_timestamps 1 -segment_format mp4 part_%02d.mp4
```

segment muxer는 패킷 하나를 정확히 한 조각에만 넣는다. 그래서 조각의 패킷 수를 합치면 원본과 같아진다.

### 함정: 지정한 키프레임보다 하나 뒤에서 잘린다

**증상.** 키프레임 pts가 57.033초여서 `-segment_times 57.033300`을 줬는데 60.033초에서 잘렸다. 모든 지점이 키프레임 하나(3초)씩 늦었고, 59.0초로 계획한 조각이 60.0초가 됐다. `-segment_time_delta 0.02`를 함께 줘도 같았다.

**관찰한 조건.** 영상 트랙 `start_time`이 0.0333초, 소리 트랙이 0초인 mp4였다.

**원인.** 확정하지 못했다. muxer가 보는 영상 타임스탬프가 영상 시작 오프셋(0.0333초)만큼 앞당겨져서, 57.033초 키프레임이 57.000초로 보이고 기준에 못 미친 것으로 추정한다.

**해결.** 키프레임 시각에서 여유를 뺀 값을 준다. 여유는 0.5초와 최소 키프레임 간격의 절반 중 작은 값으로 잡았다. muxer는 그 시각 이후 첫 키프레임에서 자르므로 원하는 키프레임에서 잘린다.

**확인.** 계획한 지점을 믿지 말고 결과로 확인한다. 조각별 영상 패킷 수를 누적하면 각 조각의 첫 패킷이 원본의 몇 번째 패킷인지 나오고, 그 패킷의 원본 pts가 실제로 잘린 지점이다.

## 4. 조각에 촬영 시각 넣기

segment muxer는 조각마다 다른 메타데이터를 넣지 못한다. 조각별로 한 번 더 복사하면서 넣는다.

```bash
ffmpeg -i part_01.mp4 -map 0 -c copy -map_metadata 0 \
  -metadata creation_time=2026-01-01T00:00:57.000000Z \
  -metadata:s:v:0 creation_time=2026-01-01T00:00:57.000000Z \
  -metadata:s:a:0 creation_time=2026-01-01T00:00:57.000000Z \
  -movflags +faststart 20260101_090057.mp4
```

- 값은 `원본 creation_time + 조각 시작 위치`다. mp4의 `creation_time`은 초 단위라 시작 위치를 초로 반올림한다.
- 파일 수정 시각도 같은 값으로 맞춘다. Python `os.utime(path, (ts, ts))`나 `touch -d "2026-01-01 00:00:57 UTC" 파일`.
- 파일 이름은 현지 시각 `YYYYMMDD_HHMMSS.mp4`로 짓는다. 사진·영상 앱 중에는 파일 이름 속 날짜를 메타데이터보다 먼저 읽는 것이 있다.
- 60초 이하라 나누지 않는 파일은 그대로 복사하고 이름과 수정 시각만 맞춘다.

## 5. 검증

| 확인할 것 | 방법 |
|---|---|
| 패킷 수 보존 | `ffprobe -v error -count_packets -show_entries stream=codec_type,nb_read_packets input.mp4`의 값이 조각 합과 같은지 |
| 패킷 내용 보존 | `ffmpeg -v error -i f -map 0:v:0 -c copy -f framecrc -`(소리는 `0:a:0`)의 크기·crc 열을 원본과 조각 이어 붙인 것끼리 순서대로 비교 |
| 재생 가능 | `ffmpeg -v error -i 조각 -f null -`가 아무 오류도 내지 않는지 |
| 조각 길이 | `ffprobe -v error -show_entries format=duration` 값이 한도 이하인지 |
| 시작점 | 조각의 첫 영상 패킷이 키프레임인지, 영상·소리 시작 차이가 한 프레임 이내인지 |
| 원본 보존 | 작업 전후 SHA-256과 수정 시각이 같은지 |

패킷 수만 같아도 순서나 내용이 바뀌었을 수 있다. `framecrc` 비교까지 해야 "재압축 없이 나눴다"고 말할 수 있다.

## 6. 주의할 점

- 안드로이드에서 만든 mp4의 `creation_time`은 촬영을 시작한 시각이 아닐 수 있다. 앱이 영상을 변환하거나 저장하면서 파일을 다시 만든 시각이 들어가기도 한다. 파일만 봐서는 구분할 수 없다.
- `creation_time`이 없으면 파일 이름의 날짜를 촬영일로 추정하지 않는다. 내려받거나 저장한 날짜인 경우가 많다.
- 키프레임에서만 자를 수 있으므로 조각 길이는 키프레임 간격만큼 들쭉날쭉하다.
- Git Bash에서 Python을 돌릴 때 한글 경로는 인자로 넘기고, 출력은 `sys.stdout.reconfigure(encoding="utf-8")`로 맞춘다.

## 스크립트

위 과정을 묶은 것이다. 원본 폴더는 읽기만 하고, 결과는 결과 폴더에 촬영 시각 이름으로 쓴다. 검증에 걸린 항목은 마지막 줄 `PROBLEMS`에 나온다.

```bash
python -I split_videos.py <원본 폴더> <결과 폴더> <임시 폴더>
```

```python
"""Split videos longer than 60 s into <=59.5 s pieces without re-encoding.

usage: python -I split_videos.py <src_dir> <dst_dir> <tmp_dir>
Originals in src_dir are only read. Results go to dst_dir, named by capture time (KST).
"""
import sys, os, json, math, shutil, subprocess, hashlib, datetime as dt

sys.stdout.reconfigure(encoding="utf-8")
SRC, DST, TMP = sys.argv[1:4]
LIMIT = 59.5    # hard limit per piece, seconds
TARGET = 59.0   # planning limit; leaves margin for an audio frame overhanging the cut
KST = dt.timezone(dt.timedelta(hours=9))


def run(cmd):
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        raise RuntimeError("command failed: %r\n%s" % (cmd, r.stderr.decode("utf-8", "replace")))
    return r.stdout.decode("utf-8", "replace")


def probe(path):
    j = json.loads(run(["ffprobe", "-v", "error", "-count_packets", "-show_entries",
                        "format=duration:format_tags=creation_time:"
                        "stream=index,codec_type,nb_read_packets:stream_tags=creation_time",
                        "-of", "json", path]))
    assert len(j["streams"]) == 2, "expected exactly one video and one audio stream"
    info = {"duration": float(j["format"]["duration"]),
            "ct": j["format"].get("tags", {}).get("creation_time")}
    for s in j["streams"]:
        info[s["codec_type"]] = {"packets": int(s["nb_read_packets"]),
                                 "ct": s.get("tags", {}).get("creation_time")}
    return info


def keyframes(path):
    out = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
               "packet=pts_time,flags", "-of", "csv=p=0", path])
    ks = []
    for line in out.splitlines():
        f = line.strip().split(",")
        if len(f) >= 2 and "K" in f[1]:
            ks.append(float(f[0]))
    return sorted(ks)


def video_pts(path):
    """pts of every video packet, in stored (decode) order."""
    out = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
               "packet=pts_time", "-of", "csv=p=0", path])
    return [float(x.strip().strip(",")) for x in out.splitlines() if x.strip()]


def first_packet_is_key(path):
    out = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-read_intervals", "%+#1",
               "-show_entries", "packet=flags", "-of", "csv=p=0", path])
    return "K" in out


def crcs(path, spec):
    """(size, crc) of every packet of one stream, in order, without decoding."""
    out = run(["ffmpeg", "-v", "error", "-i", path, "-map", spec, "-c", "copy", "-f", "framecrc", "-"])
    res = []
    for line in out.splitlines():
        if line.startswith("#") or not line.strip():
            continue
        f = [x.strip() for x in line.split(",")]
        res.append((f[4], f[5]))
    return res


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def choose_cuts(duration, kf):
    cand = [t for t in kf if 1.0 < t < duration - 1.0]
    n = max(2, math.ceil(duration / TARGET))
    while n <= 60:
        cuts = [min(cand, key=lambda t: abs(t - duration * i / n)) for i in range(1, n)]
        bounds = [0.0] + cuts + [duration]
        lens = [b - a for a, b in zip(bounds, bounds[1:])]
        if len(set(cuts)) == len(cuts) and max(lens) <= TARGET:
            return cuts
        n += 1
    raise RuntimeError("no valid cut plan")


used = set()


def unique_name(base):
    name, i = base + ".mp4", 1
    while name in used or os.path.exists(os.path.join(DST, name)):
        name = "%s(%d).mp4" % (base, i)
        i += 1
    used.add(name)
    return name


def iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%S.000000Z")


report, problems = [], []
os.makedirs(TMP, exist_ok=True)
for fn in sorted(os.listdir(SRC)):
    if not fn.lower().endswith(".mp4"):
        continue
    src = os.path.join(SRC, fn)
    stat0 = os.stat(src)
    sha0 = sha256(src)
    info = probe(src)
    if not info["ct"]:
        problems.append("%s: no creation_time (촬영일 없음) - skipped" % fn)
        continue
    ct = dt.datetime.fromisoformat(info["ct"].replace("Z", "+00:00"))
    entry = {"src": fn, "duration": info["duration"], "ct_utc": info["ct"],
             "ct_kst": ct.astimezone(KST).strftime("%Y-%m-%d %H:%M:%S"),
             "v_packets": info["video"]["packets"], "a_packets": info["audio"]["packets"],
             "track_ct": [info["video"]["ct"], info["audio"]["ct"]], "outputs": []}
    outs = []  # (path, start_offset_seconds, capture_time)
    if info["duration"] <= 60.0:
        entry["mode"] = "copy"
        name = unique_name(ct.astimezone(KST).strftime("%Y%m%d_%H%M%S"))
        dst = os.path.join(DST, name)
        shutil.copyfile(src, dst)
        outs.append((dst, 0, ct))
        if sha256(dst) != sha0:
            problems.append("%s: copy differs from original" % fn)
    else:
        entry["mode"] = "split"
        kf = keyframes(src)
        gaps = [b - a for a, b in zip(kf, kf[1:])]
        entry["keyframe_gap_max"] = round(max(gaps), 3)
        cuts = choose_cuts(info["duration"], kf)
        margin = min(0.5, min(gaps) / 2)  # ask slightly before the keyframe; the muxer cuts at the next keyframe
        entry["cuts"] = cuts
        tdir = os.path.join(TMP, os.path.splitext(fn)[0])
        if os.path.isdir(tdir):
            shutil.rmtree(tdir)
        os.makedirs(tdir)
        run(["ffmpeg", "-hide_banner", "-v", "error", "-i", src, "-map", "0", "-c", "copy",
             "-f", "segment", "-segment_times", ",".join("%.6f" % (c - margin) for c in cuts), "-reset_timestamps", "1", "-segment_format", "mp4",
             os.path.join(tdir, "part_%02d.mp4")])
        parts = sorted(os.listdir(tdir))
        if len(parts) != len(cuts) + 1:
            problems.append("%s: expected %d parts, got %d" % (fn, len(cuts) + 1, len(parts)))
        # where each piece really starts: pts of its first video packet in the original
        pts, acc, starts = video_pts(src), 0, []
        for part in parts:
            starts.append(pts[acc] if acc else 0.0)
            acc += probe(os.path.join(tdir, part))["video"]["packets"]
        if [round(x, 3) for x in starts[1:]] != [round(c, 3) for c in cuts]:
            problems.append("%s: cuts landed at %s, planned %s" % (fn, starts[1:], cuts))
        for part, start in zip(parts, starts):
            t = ct + dt.timedelta(seconds=round(start))
            name = unique_name(t.astimezone(KST).strftime("%Y%m%d_%H%M%S"))
            dst = os.path.join(DST, name)
            run(["ffmpeg", "-hide_banner", "-v", "error", "-i", os.path.join(tdir, part),
                 "-map", "0", "-c", "copy", "-map_metadata", "0",
                 "-metadata", "creation_time=" + iso(t),
                 "-metadata:s:v:0", "creation_time=" + iso(t),
                 "-metadata:s:a:0", "creation_time=" + iso(t),
                 "-movflags", "+faststart", dst])
            outs.append((dst, start, t))
        # packet-level check: counts and per-packet size+crc must equal the original, in order
        for spec, key in (("0:v:0", "video"), ("0:a:0", "audio")):
            orig = crcs(src, spec)
            joined = []
            for dst, _, _ in outs:
                joined += crcs(dst, spec)
            entry[key + "_packets_sum"] = len(joined)
            entry[key + "_identical"] = (orig == joined)
            if len(orig) != info[key]["packets"] or orig != joined:
                problems.append("%s: %s packets differ (orig %d, pieces %d)" % (fn, key, len(orig), len(joined)))
    for dst, start, t in outs:
        ts = t.timestamp()
        os.utime(dst, (ts, ts))
        p = probe(dst)
        o = {"name": os.path.basename(dst), "start": round(start, 3), "duration": round(p["duration"], 3),
             "size": os.path.getsize(dst), "ct": p["ct"], "v_ct": p["video"]["ct"], "a_ct": p["audio"]["ct"],
             "v_packets": p["video"]["packets"], "a_packets": p["audio"]["packets"],
             "mtime_kst": dt.datetime.fromtimestamp(os.stat(dst).st_mtime, KST).strftime("%Y-%m-%d %H:%M:%S"),
             "starts_on_keyframe": first_packet_is_key(dst)}
        entry["outputs"].append(o)
        want = iso(t)
        if entry["mode"] == "split" and not (o["ct"] == o["v_ct"] == o["a_ct"] == want):
            problems.append("%s: creation_time mismatch (want %s, got %s/%s/%s)" % (o["name"], want, o["ct"], o["v_ct"], o["a_ct"]))
        if o["duration"] > LIMIT:
            problems.append("%s: %.3f s exceeds %.1f s" % (o["name"], o["duration"], LIMIT))
        if not o["starts_on_keyframe"]:
            problems.append("%s: does not start on a keyframe" % o["name"])
    stat1 = os.stat(src)
    entry["original_unchanged"] = (sha256(src) == sha0 and stat1.st_mtime == stat0.st_mtime and stat1.st_size == stat0.st_size)
    if not entry["original_unchanged"]:
        problems.append("%s: original changed!" % fn)
    report.append(entry)

with open(os.path.join(TMP, "report.json"), "w", encoding="utf-8") as fh:
    json.dump({"report": report, "problems": problems}, fh, ensure_ascii=False, indent=1)

for e in report:
    print("== %s | %.3f s | capture %s KST | %s | v=%d a=%d | original_unchanged=%s" % (
        e["src"], e["duration"], e["ct_kst"], e["mode"], e["v_packets"], e["a_packets"], e["original_unchanged"]))
    if e["mode"] == "split":
        print("   max keyframe gap %.3f s | pieces v=%d a=%d | video identical=%s audio identical=%s" % (
            e["keyframe_gap_max"], e["video_packets_sum"], e["audio_packets_sum"], e["video_identical"], e["audio_identical"]))
    for o in e["outputs"]:
        print("   %-24s start %8.3f  dur %7.3f  v=%5d a=%5d  ct=%s  mtime=%s  key=%s" % (
            o["name"], o["start"], o["duration"], o["v_packets"], o["a_packets"], o["ct"], o["mtime_kst"], o["starts_on_keyframe"]))
print("PROBLEMS:", problems if problems else "none")
```
