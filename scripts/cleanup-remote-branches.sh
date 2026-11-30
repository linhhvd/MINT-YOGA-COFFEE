#!/usr/bin/env bash
# Xóa nhánh remote trên origin, giữ main + unpublished-version (và nhánh KEEP_* nếu đặt).
set -euo pipefail

REMOTE="${REMOTE:-origin}"
DRY_RUN=1
if [[ "${1:-}" == "--execute" ]]; then
  DRY_RUN=0
elif [[ "${1:-}" != "--dry-run" && -n "${1:-}" ]]; then
  echo "Usage: $0 [--dry-run|--execute]" >&2
  exit 1
fi

git fetch "$REMOTE" --prune

KEEP_REGEX='^(main|unpublished-version)$'
if [[ -n "${KEEP_BRANCHES:-}" ]]; then
  # Extra comma-separated names, e.g. KEEP_BRANCHES=foo,bar
  IFS=',' read -r -a extra <<< "$KEEP_BRANCHES"
else
  extra=()
fi

should_keep() {
  local b="$1"
  if [[ "$b" =~ $KEEP_REGEX ]]; then
    return 0
  fi
  for k in "${extra[@]}"; do
    [[ "$b" == "$k" ]] && return 0
  done
  return 1
}

mapfile -t to_delete < <(
  git branch -r |
    grep -v 'HEAD ->' |
    sed -n "s|^[[:space:]]*${REMOTE}/||p" |
    grep -v '^HEAD$' |
    while read -r b; do
      [[ -z "$b" ]] && continue
      should_keep "$b" || echo "$b"
    done
)

echo "Remote: $REMOTE"
echo "Giữ: main, unpublished-version${KEEP_BRANCHES:+, $KEEP_BRANCHES}"
echo "Sẽ xóa: ${#to_delete[@]} nhánh"
if ((${#to_delete[@]} == 0)); then
  exit 0
fi

if ((DRY_RUN)); then
  printf '  %s\n' "${to_delete[@]:0:20}"
  ((${#to_delete[@]} > 20)) && echo "  ... và $(( ${#to_delete[@]} - 20 )) nhánh nữa"
  echo "Chạy: $0 --execute"
  exit 0
fi

failed=0
for b in "${to_delete[@]}"; do
  if ! git push "$REMOTE" --delete "$b" 2>/dev/null; then
    echo "FAILED: $b" >&2
    failed=$((failed + 1))
  fi
done

echo "Xong. Thất bại: $failed"
exit "$(( failed > 0 ? 1 : 0 ))"