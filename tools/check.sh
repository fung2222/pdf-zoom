#!/usr/bin/env bash
# 快圖PDF 快閘 — 唔開瀏覽器，幾秒內捉低級錯誤
# 用法：bash tools/check.sh
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

FAIL=0
ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; }
bad()  { printf '  \033[31m✗\033[0m %s\n' "$1"; FAIL=1; }
head_() { printf '\n%s\n' "── $1 ──"; }

head_ "JS 語法"
for f in js/app.js js/render-engine.js js/pdfium-engine.js sw.js preview/sw.js; do
  if [ ! -f "$f" ]; then
    bad "缺少 $f"
  elif node --check "$f" >/dev/null 2>&1; then
    ok "$f"
  else
    bad "$f 語法錯誤"
    node --check "$f" 2>&1 | sed 's/^/      /' | head -3
  fi
done

head_ "關鍵檔案"
for f in index.html css/app.css manifest.webmanifest \
         icons/icon-192.png icons/icon-512.png \
         vendor/pdfium/pdfium.js vendor/pdfium/pdfium.wasm; do
  if [ -s "$f" ]; then ok "$f"; else bad "缺少或空：$f"; fi
done
for d in vendor/cmaps vendor/standard_fonts; do
  if [ -d "$d" ]; then ok "$d/"; else bad "缺少 $d/"; fi
done

head_ "版本一致"
BUILD=$(sed -n "s/^const BUILD = 'v\([0-9]*\)';.*/\1/p" js/app.js | head -1)
SWV=$(sed -n "s/^const V = 'pdf-zoom-v\([0-9]*\)';.*/\1/p" sw.js | head -1)
PSWV=$(sed -n "s/^const V = 'pdf-zoom-preview-\([0-9]*\)';.*/\1/p" preview/sw.js | head -1)

[ -n "$BUILD" ] && ok "app.js BUILD = v$BUILD" || bad "app.js 搵唔到 const BUILD"
[ -n "$SWV" ]   && ok "sw.js 快取 = v$SWV"     || bad "sw.js 搵唔到 const V"
[ -n "$PSWV" ]  && ok "preview 快取 = v$PSWV"  || bad "preview/sw.js 搵唔到 const V"

if [ -n "$BUILD" ] && [ -n "$SWV" ]; then
  if [ "$BUILD" = "$SWV" ]; then
    ok "BUILD 同正式 SW 版本一致"
  else
    bad "BUILD(v$BUILD) ≠ SW(v$SWV) — 改動要一齊 bump"
  fi
fi
if [ -n "$PSWV" ] && [ -n "$SWV" ] && [ "$PSWV" != "$SWV" ]; then
  bad "preview 快取(v$PSWV) ≠ 正式(v$SWV) — preview 未同步"
fi

head_ "禁字（emoji）"
if python3 - <<'PY'
import glob, re, sys
files = ['index.html', 'css/app.css', 'manifest.webmanifest']
files += sorted(glob.glob('js/*.js'))
files += ['preview/index.html', 'preview/css/app.css']
files += sorted(glob.glob('preview/js/*.js'))
pat = re.compile('[\U0001F000-\U0001FAFF\uFE0F\u2705\u274C\u2757\u2753\u2B50\u2B55]')
hits = []
for f in files:
    try:
        lines = open(f, encoding='utf-8').read().splitlines()
    except OSError:
        continue
    for i, line in enumerate(lines, 1):
        if pat.search(line):
            hits.append(f'{f}:{i}: {line.strip()[:90]}')
if hits:
    print('\n'.join(hits[:10]))
    sys.exit(1)
PY
then
  ok "app 源碼無 emoji"
else
  bad "發現 emoji（全站禁用）— 見上"
fi

head_ "既定功能"
if grep -q 'const MAX_ZOOM_RATIO = 100;' js/app.js; then
  ok "MAX_ZOOM_RATIO = 100（10000%）"
else
  bad "MAX_ZOOM_RATIO 被改 — 10000% 係既定功能，唔准降"
fi
if grep -q "id=\"file\"" index.html || grep -q "id='file'" index.html; then
  ok "檔案輸入存在"
else
  bad "index.html 冇 #file 輸入"
fi

head_ "preview 同步"
if python3 - <<'PYEOF'
import importlib.util, sys
spec = importlib.util.spec_from_file_location('sp', 'tools/sync-preview.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
bad = []
for name in m.FILES:
    try:
        want = m.transform(name, open(name, encoding='utf-8').read())
        have = open('preview/' + name, encoding='utf-8').read()
    except OSError as e:
        bad.append(f'{name}: {e}')
        continue
    if want != have:
        bad.append(name)
if bad:
    print('\n'.join(bad))
    sys.exit(1)
PYEOF
then
  ok "preview 內容同 root 一致（已計路徑差異）"
else
  bad "preview 同 root 唔同步 — 跑 python3 tools/sync-preview.py"
fi

head_ "preview 完整"
for f in index.html css/app.css js/app.js js/render-engine.js js/pdfium-engine.js sw.js manifest.webmanifest; do
  if [ -s "preview/$f" ]; then ok "preview/$f"; else bad "缺少 preview/$f"; fi
done

if [ "$FAIL" -eq 0 ]; then
  printf '\n\033[32m全部通過\033[0m\n'
  exit 0
fi
printf '\n\033[31m有項目失敗\033[0m\n'
exit 1
