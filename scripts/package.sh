#!/bin/sh
# Builds dist/flick-ratings-<version>.zip for the Chrome Web Store.
# Includes config.js (the bundled OMDb key) if present; leaves out tests,
# docs and scripts.
set -e
cd "$(dirname "$0")/.."

if [ ! -f config.js ]; then
  echo "No config.js — the package will have no shared key (users must add their own)." >&2
elif grep -q 'omdbKey: ""' config.js; then
  echo "config.js has an empty omdbKey — the package will have no shared key." >&2
fi

node test/parse-trailer-title.test.js >/dev/null
node test/matching.test.js >/dev/null

VERSION=$(node -p "require('./manifest.json').version")
OUT="dist/flick-ratings-$VERSION.zip"
mkdir -p dist
rm -f "$OUT"
FILES="manifest.json background.js matching.js common.js content.css options.html options.js \
  netflix.js youtube.js primevideo.js disneyplus.js appletv.js icons/icon16.png icons/icon48.png icons/icon128.png"
[ -f config.js ] && FILES="$FILES config.js"
zip -q "$OUT" $FILES
echo "Built $OUT"
