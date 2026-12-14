#!/usr/bin/env bash
# 快圖PDF 出貨閘：快閘 → 真瀏覽器 → commit → push → 對 live md5
# 用法：sh tools/ship.sh "commit 訊息"
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

MSG="${1:-}"
if [ -z "$MSG" ]; then
  echo "用法：sh tools/ship.sh \"commit 訊息\""
  exit 1
fi

BRANCH=$(git rev-parse --abbrev-ref HEAD)
if [ "$BRANCH" != "main" ]; then
  echo "✗ 而家喺 $BRANCH，唔係 main"
  exit 1
fi

if [ -z "$(git status --porcelain)" ]; then
  echo "冇改動，唔使出貨"
  exit 0
fi

echo "── 將會入 commit ──"
git status --short

echo
echo "── 快閘 ──"
bash tools/check.sh || { echo "✗ 快閘失敗，停止"; exit 1; }

echo
echo "── 真瀏覽器測試 ──"
PY="${PWPY:-/opt/data/profiles/apps/cache/pwpy/bin/python}"
BROWSERS="${PW_BROWSERS:-/opt/data/profiles/apps/cache/pw/browsers}"
if [ ! -x "$PY" ]; then
  echo "✗ 搵唔到 Playwright python（$PY）— 當失敗"
  exit 1
fi
if [ ! -d "$BROWSERS" ]; then
  echo "✗ 搵唔到 Chromium（$BROWSERS）— 當失敗"
  exit 1
fi
PLAYWRIGHT_BROWSERS_PATH="$BROWSERS" "$PY" tools/ui-test.py || { echo "✗ 瀏覽器測試失敗，停止"; exit 1; }

echo
echo "── 檢查 staged 檔 ──"
git add -A
STAGED=$(git diff --cached --name-only)
if echo "$STAGED" | grep -qE '(^|/)(cache/|node_modules/|\.env|\.DS_Store)'; then
  echo "✗ 有唔應該入 commit 嘅檔："
  echo "$STAGED" | grep -E '(^|/)(cache/|node_modules/|\.env|\.DS_Store)'
  exit 1
fi
if echo "$STAGED" | grep -qE '^(index\.html|css/|js/|manifest\.webmanifest|icons/)' && ! echo "$STAGED" | grep -q '^sw\.js$'; then
  echo "✗ 改咗 app 但未 bump sw.js 快取版號（用戶會見到舊版）"
  exit 1
fi
git diff --cached --stat

if [ "${SHIP_DRY:-}" = "1" ]; then
  echo
  echo "（乾跑：閘全綠，唔 commit、唔 push）"
  git reset -q
  exit 0
fi

echo
echo "── Commit ──"
git commit -q -m "$MSG" || { echo "✗ Commit 失敗"; exit 1; }
SHA=$(git rev-parse --short HEAD)
echo "✓ $SHA"

echo
echo "── Push ──"
git push origin main || { echo "✗ Push 失敗（commit 已留喺本地）"; exit 1; }

echo
echo "── 等 GitHub Pages（最多 5 分鐘）──"
FILES="index.html js/app.js sw.js css/app.css preview/js/app.js preview/sw.js preview/css/app.css"
MISMATCH=""
for i in $(seq 1 20); do
  MISMATCH=""
  for f in $FILES; do
    want=$(md5sum "$f" | cut -d' ' -f1)
    got=$(curl -s -H 'Cache-Control: no-cache' "https://fung2222.github.io/pdf-zoom/$f?cb=$(date +%s)" | md5sum | cut -d' ' -f1)
    [ "$want" = "$got" ] || MISMATCH="$MISMATCH $f"
  done
  [ -z "$MISMATCH" ] && break
  sleep 15
done

echo
if [ -z "$MISMATCH" ]; then
  echo "✓ live 已對上（$FILES）"
  echo "✓ 出貨完成：$SHA"
  exit 0
fi
echo "✗ live 未對上：$MISMATCH"
echo "  （commit $SHA 已 push；Pages 可能仲喺 build，遲啲再 curl 對）"
exit 2
