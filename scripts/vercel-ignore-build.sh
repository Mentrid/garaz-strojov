#!/bin/sh
# Vercel Ignored Build Step pre Garaz strojov.
# Zmluva Vercelu:
#   exit 0 -> preskoci build (len ked sa od posledneho nasadeneho commitu zmenili vyhradne docs subory)
#   exit 1 -> pokracuje v builde (bezpecny fallback v kazdom nejasnom pripade)

set -uf

BASE_SHA="${VERCEL_GIT_PREVIOUS_SHA:-}"

if [ -z "$BASE_SHA" ]; then
  echo "vercel-ignore-build: VERCEL_GIT_PREVIOUS_SHA is unset -> proceed with build"
  exit 1
fi

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "vercel-ignore-build: not inside a git work tree -> proceed with build"
  exit 1
fi

if ! git cat-file -e "${BASE_SHA}^{commit}" 2>/dev/null; then
  echo "vercel-ignore-build: base commit ${BASE_SHA} is not in shallow clone -> proceed with build"
  exit 1
fi

CHANGED_FILES="$(git -c core.quotepath=false diff --no-renames --name-only "${BASE_SHA}" HEAD 2>/dev/null)" || {
  echo "vercel-ignore-build: git diff failed -> proceed with build"
  exit 1
}

if [ -z "$CHANGED_FILES" ]; then
  echo "vercel-ignore-build: empty diff vs ${BASE_SHA} (e.g. manual redeploy) -> proceed with build"
  exit 1
fi

OLD_IFS="$IFS"
IFS='
'
for file in $CHANGED_FILES; do
  case "$file" in
    AGENTS.md|DESIGN.md|docs/*)
      ;;
    *)
      IFS="$OLD_IFS"
      echo "vercel-ignore-build: non-doc file changed (${file}) -> proceed with build"
      exit 1
      ;;
  esac
done
IFS="$OLD_IFS"

echo "vercel-ignore-build: only documentation files changed since ${BASE_SHA} -> skip build"
exit 0
