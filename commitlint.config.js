// Conventional Commits 1.0.0 — https://www.conventionalcommits.org/ja/v1.0.0/
// Allowed types: feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert.
// The same rules check local commit messages and PR titles in GitHub Actions.
export default {
  defaultIgnores: false,
  extends: ['@commitlint/config-conventional'],
}
