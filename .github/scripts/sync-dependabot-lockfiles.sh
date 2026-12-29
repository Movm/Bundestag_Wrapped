#!/usr/bin/env bash
# Dependabot does not always update the shared root pnpm-lock.yaml; CI then fails
# with ERR_PNPM_OUTDATED_LOCKFILE. Regenerates and pushes it on its npm branches.
# Reads with GH_TOKEN, pushes with WRITE_TOKEN (a PAT, so that CI starts).
set -euo pipefail

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
start="$(git rev-parse HEAD)"

branches="$(gh api "repos/$GITHUB_REPOSITORY/pulls?state=open&base=main&per_page=100" | jq -r '.[]
  | select(.user.login == "dependabot[bot]" and .head.repo.full_name == .base.repo.full_name)
  | .head.ref | select(startswith("dependabot/npm_and_yarn/"))')"

failed=0
for branch in $branches; do
  echo "== $branch"
  git fetch --quiet --depth=1 origin "$branch"
  git checkout --quiet --force --detach FETCH_HEAD
  # No token in the environment of a tool that reads the branch's files.
  if ! env -u GH_TOKEN -u WRITE_TOKEN pnpm install --lockfile-only --no-frozen-lockfile --ignore-scripts; then
    echo "::warning::Could not regenerate the lockfile of $branch"
    failed=1
    continue
  fi
  if git diff --quiet -- pnpm-lock.yaml; then echo "in sync"; continue; fi
  if [[ -n "${DRY_RUN:-}" ]]; then echo "would push a new lockfile"; continue; fi
  git add pnpm-lock.yaml
  # The marker lets Dependabot keep rebasing a branch that has this extra commit.
  git commit --quiet -m "chore(deps): sync pnpm-lock.yaml" -m "[dependabot skip]"
  if ! GH_TOKEN="$WRITE_TOKEN" git -c credential.helper= -c credential.helper='!gh auth git-credential' \
    push origin "HEAD:refs/heads/$branch"; then
    echo "::warning::Could not push the lockfile of $branch"
    failed=1
  fi
done

git checkout --quiet --force "$start"
exit "$failed"
