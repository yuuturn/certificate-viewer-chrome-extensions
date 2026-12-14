#!/bin/sh
# Checks that a branch is named <type>/<kebab-case>, e.g. feat/chain-export.
# Used by local Git hooks and by .github/workflows/pr-checks.yml.
set -eu

branch="${1:-$(git symbolic-ref --short -q HEAD || printf 'HEAD')}"

case "$branch" in
  # The default branch, a detached HEAD, and bot branches are not ours to name.
  main | HEAD | dependabot/*) exit 0 ;;
esac

pattern='^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)/[a-z0-9]+(-[a-z0-9]+)*$'
if printf '%s\n' "$branch" | grep -Eq "$pattern"; then
  exit 0
fi

echo "Branch name '$branch' does not follow <type>/<kebab-case>." >&2
echo "  type: feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert" >&2
echo "  e.g.  feat/chain-export, fix/sct-timestamp" >&2
echo "Rename it with: git branch -m <type>/<summary>" >&2
exit 1
