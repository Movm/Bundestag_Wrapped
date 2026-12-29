#!/usr/bin/env bash
# Works through low-risk dependency pull requests one at a time: updates the next
# one to main, waits for its checks, squash-merges it. One action per run, so every
# merge was tested on the main it lands on.
#
# Reads with GH_TOKEN; updates and merges with WRITE_TOKEN (a PAT, so that CI and
# the deployment start). That PAT belongs to an admin, whom branch protection does
# not stop, so all required checks are verified here. DRY_RUN=1 only prints.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="repos/$GITHUB_REPOSITORY"

required="$(gh api "$repo/branches/main" --jq '.protection.required_status_checks.contexts')"
if [[ "$(jq length <<<"$required")" == 0 ]]; then
  echo "::error::main has no required checks; refusing to merge anything"
  exit 1
fi

# Security fixes first, then oldest first.
pulls="$(gh api "$repo/pulls?state=open&base=main&per_page=100" | jq -r '
  [.[] | select(.head.repo.full_name == .base.repo.full_name and (.draft | not))
   | select(.head.ref == "automation/security-fixes"
       or (.user.login == "dependabot[bot]" and (.head.ref | startswith("dependabot/"))))]
  | sort_by(.head.ref != "automation/security-fixes", .number)[]
  | [.number, .head.ref, .head.sha] | @tsv')"

while IFS=$'\t' read -r number branch sha <&3; do
  [[ -n "$number" ]] || continue

  if [[ "$branch" == dependabot/* ]] && [[ "$(gh api "$repo/pulls/$number/commits?per_page=100" \
    | jq -f "$here/low-risk-dependabot.jq")" != true ]]; then
    echo "PR $number: needs a human (major or undeclared update, or foreign commits)"
    continue
  fi

  if [[ "$(gh api "$repo/pulls/$number" --jq .mergeable)" != true ]]; then
    echo "PR $number: conflict, or GitHub has not computed mergeability yet"
    continue
  fi

  if [[ "$(gh api "$repo/compare/main...$sha" --jq .behind_by)" != 0 ]]; then
    echo "PR $number: updating to main"
    [[ -z "${DRY_RUN:-}" ]] || exit 0
    if GH_TOKEN="$WRITE_TOKEN" gh api -X PUT "$repo/pulls/$number/update-branch" -f expected_head_sha="$sha" --silent; then exit 0; fi
    echo "::warning::PR $number could not be updated (the token may not change workflows)"
    continue
  fi

  state="$(gh api "$repo/commits/$sha/check-runs?per_page=100" | jq -r --argjson required "$required" '
    .check_runs as $runs
    | if any($runs[]; .status == "completed" and (.conclusion | IN("success", "skipped", "neutral") | not)) then "red"
      elif any($runs[]; .status != "completed") then "pending"
      elif all($required[]; . as $name | any($runs[]; .name == $name and .conclusion == "success" and .app.slug == "github-actions")) then "green"
      else "incomplete" end')"
  echo "PR $number: checks are $state"
  case "$state" in
    pending) exit 0 ;; # its turn; look again next hour
    green) ;;
    *) continue ;;
  esac

  [[ -z "${DRY_RUN:-}" ]] || { echo "PR $number: would merge"; exit 0; }
  # --match-head-commit: never merge a head whose checks were not looked at.
  if GH_TOKEN="$WRITE_TOKEN" gh pr merge "$number" --repo "$GITHUB_REPOSITORY" --squash --match-head-commit "$sha"; then exit 0; fi
  echo "::warning::PR $number could not be merged"
done 3<<<"$pulls"
