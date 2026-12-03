#!/usr/bin/env bash
# Gói site tĩnh cho GitHub Pages preview — không prepare-cf-assets / Worker.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/.pages-dist}"
rm -rf "$OUT"
mkdir -p "$OUT"
for f in index.html admin-oauth.html favicon.svg .nojekyll; do
  if [[ -f "$ROOT/$f" ]]; then
    cp "$ROOT/$f" "$OUT/"
  fi
done
for d in css js img; do
  cp -a "$ROOT/$d" "$OUT/"
done
echo "Staged GitHub Pages preview → $OUT"