#!/bin/sh
# Builds dist/flick-ratings-<version>.zip for the Chrome Web Store.
# Leaves out tests, docs, scripts and the worker.
set -e
cd "$(dirname "$0")/.."

if grep -q 'const API_URL = "";' background.js; then
  echo "Warning: API_URL in background.js is empty — users will need their own OMDb key." >&2
fi

node test/parse-trailer-title.test.js >/dev/null
node test/matching.test.js >/dev/null
node test/background.test.js >/dev/null
node worker/test.mjs >/dev/null 2>&1

VERSION=$(node -p "require('./manifest.json').version")
OUT="dist/flick-ratings-$VERSION.zip"
mkdir -p dist
rm -f "$OUT"
zip -q "$OUT" manifest.json background.js lookup.js matching.js common.js content.css \
  options.html options.js netflix.js youtube.js primevideo.js disneyplus.js appletv.js \
  icons/icon16.png icons/icon48.png icons/icon128.png
echo "Built $OUT"
