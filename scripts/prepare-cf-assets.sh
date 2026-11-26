#!/usr/bin/env bash
# Chuẩn bị thư mục assets cho Workers static (bỏ media R2 + Worker API).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/.cf-dist"
rm -rf "$DEST"
mkdir -p "$DEST"
# rsync nếu có; không thì Python copy
if command -v rsync >/dev/null 2>&1; then
  rsync -a \
    --exclude '.git/' \
    --exclude '.cf-dist/' \
    --exclude 'workers/' \
    --exclude '.cursor/' \
    --exclude 'docs/' \
    --exclude 'scripts/' \
    --exclude 'bot/' \
    --exclude 'node_modules/' \
    --exclude 'data/ảnh hoạt động/' \
    --exclude '.assetsignore' \
    --exclude 'wrangler.toml' \
    --exclude 'wrangler.json' \
    --exclude 'wrangler.jsonc' \
    "$ROOT"/ "$DEST"/
else
  python3 - <<'PY'
import os, shutil
root = os.environ.get("ROOT") or os.getcwd()
dest = os.path.join(root, ".cf-dist")
skip_dirs = {
    ".git", ".cf-dist", "workers", ".cursor", "docs", "scripts", "bot", "node_modules",
}
skip_files = {".assetsignore", "wrangler.toml", "wrangler.json", "wrangler.jsonc"}
activity = os.path.join("data", "ảnh hoạt động")
for dirpath, dirnames, filenames in os.walk(root):
    rel = os.path.relpath(dirpath, root)
    if rel == ".":
        dirnames[:] = [d for d in dirnames if d not in skip_dirs]
    else:
        parts = rel.split(os.sep)
        if parts[0] in skip_dirs:
            dirnames[:] = []
            continue
        if rel == activity or rel.startswith(activity + os.sep):
            dirnames[:] = []
            continue
    for name in filenames:
        if rel == "." and name in skip_files:
            continue
        src = os.path.join(dirpath, name)
        out_dir = os.path.join(dest, rel) if rel != "." else dest
        os.makedirs(out_dir, exist_ok=True)
        shutil.copy2(src, os.path.join(out_dir, name))
print("prepared", dest)
PY
fi
echo "CF assets ready: $DEST"
ls -la "$DEST" | head
