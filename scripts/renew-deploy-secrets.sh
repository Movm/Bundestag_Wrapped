#!/usr/bin/env bash
# Renews the deploy secrets of the publish workflows and restarts the failed
# runs. Also sets up the token of the data workflow.
#
#   GHCR_PAT           classic PAT of Movm with write:packages — pushes the
#                      images to ghcr.io/movm/* (GITHUB_TOKEN cannot, the
#                      packages belong to the user account)
#   COOLIFY_API_TOKEN  Coolify Cloud API token — triggers the redeploy
#   WRAPPED_DATA_PAT   fine-grained PAT of Movm for this repository only,
#                      Contents + Pull requests write — lets wrapped-refresh.yml
#                      push data branches and open their pull requests, and
#                      security-fixes.yml / dependency-merge.yml open and
#                      merge dependency updates
#
# Neither GitHub nor Coolify can create tokens via API, so the script opens
# their pages, you paste the token, and it is checked before it is stored.
# Tokens are never echoed or written to disk.
#
# Usage: scripts/renew-deploy-secrets.sh [ghcr|coolify|data]
#        (default: ghcr and coolify)
# Needs: gh (logged in as Movm), curl, docker (optional, for the GHCR check)

set -euo pipefail

REPO="Movm/Bundestag_Wrapped"
COOLIFY_URL="${COOLIFY_URL:-https://app.coolify.io}"
WHAT="${1:-both}"

die() { printf '✗ %s\n' "$*" >&2; exit 1; }
ok() { printf '✓ %s\n' "$*"; }

open_url() {
  printf '\n→ %s\n' "$1"
  if command -v open >/dev/null; then open "$1"; elif command -v xdg-open >/dev/null; then xdg-open "$1"; fi
}

read_secret() {
  local token
  read -r -s -p "$1: " token </dev/tty
  printf '\n' >&2
  [[ -n "$token" ]] || die "no token entered"
  printf '%s' "$token"
}

store() {
  printf '%s' "$2" | gh secret set "$1" --repo "$REPO" >/dev/null
  ok "$1 stored in $REPO"
}

command -v gh >/dev/null || die "gh is missing"
gh auth status >/dev/null 2>&1 || die "gh is not logged in (gh auth login)"

renew_ghcr() {
  echo "== GHCR_PAT =="
  echo "Create a classic token: scope write:packages is pre-selected."
  echo "Set the expiry to 1 year and note the date."
  open_url "https://github.com/settings/tokens/new?scopes=write:packages&description=Bundestag_Wrapped%20GHCR%20publish"
  local token user
  token="$(read_secret 'Paste the new token (ghp_…)')"

  # Owner and scope check against the GitHub API.
  local headers
  headers="$(curl -sS -D - -o /dev/null -H "Authorization: token $token" https://api.github.com/user)"
  grep -qi '^HTTP/[0-9.]* 200' <<<"$headers" || die "GitHub rejects the token"
  grep -qi '^x-oauth-scopes:.*write:packages' <<<"$headers" || die "token lacks write:packages"
  user="$(curl -sS -H "Authorization: token $token" https://api.github.com/user | sed -n 's/.*"login": *"\([^"]*\)".*/\1/p')"
  [[ "$user" == "Movm" ]] || die "token belongs to '$user', not Movm (the packages live under Movm)"

  if command -v docker >/dev/null && docker info >/dev/null 2>&1; then
    printf '%s' "$token" | docker login ghcr.io -u Movm --password-stdin >/dev/null || die "ghcr.io refuses the login"
    docker logout ghcr.io >/dev/null
    ok "ghcr.io login works"
  fi

  store GHCR_PAT "$token"
}

renew_coolify() {
  echo "== COOLIFY_API_TOKEN =="
  echo "Create a token under Keys & Tokens → API tokens with permission 'deploy'"
  echo "(or read + deploy)."
  open_url "$COOLIFY_URL/security/api-tokens"
  local token status
  token="$(read_secret 'Paste the new Coolify token')"

  status="$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $token" "$COOLIFY_URL/api/v1/version")"
  [[ "$status" == "200" ]] || die "Coolify rejects the token (HTTP $status)"
  ok "Coolify accepts the token"

  store COOLIFY_API_TOKEN "$token"
}

renew_data() {
  echo "== WRAPPED_DATA_PAT =="
  echo "Create a fine-grained token. Under 'Repository access' pick 'Only select"
  echo "repositories' → $REPO. Contents and Pull requests (read and write) are"
  echo "pre-selected. Note the expiry date."
  open_url "https://github.com/settings/personal-access-tokens/new?name=Wrapped%20data%20PRs&contents=write&pull_requests=write&expires_in=366"
  local token status
  token="$(read_secret 'Paste the new token (github_pat_…)')"

  # Both probes change nothing. git-receive-pack is refused without write access
  # to the contents; a pull request from main into main is rejected as invalid
  # (422) only after the permission check has passed.
  status="$(curl -sS -o /dev/null -w '%{http_code}' -K - \
    "https://github.com/$REPO.git/info/refs?service=git-receive-pack" <<<"user = \"x-access-token:$token\"")"
  [[ "$status" == "200" ]] || die "token cannot push to $REPO (HTTP $status)"
  status="$(curl -sS -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $token" \
    -d '{"title":"permission probe","head":"main","base":"main"}' "https://api.github.com/repos/$REPO/pulls")"
  [[ "$status" == "422" ]] || die "token cannot open pull requests in $REPO (HTTP $status)"
  ok "token can push and open pull requests"

  store WRAPPED_DATA_PAT "$token"
}

rerun_failed() {
  local wf id
  for wf in publish-mcp.yml publish-wrapped.yml; do
    id="$(gh run list --repo "$REPO" --workflow "$wf" --branch main --limit 1 \
      --json databaseId,conclusion --jq '.[] | select(.conclusion=="failure") | .databaseId')"
    if [[ -n "$id" ]]; then
      gh run rerun "$id" --repo "$REPO" >/dev/null
      ok "restarted $wf (run $id): https://github.com/$REPO/actions/runs/$id"
    fi
  done
}

case "$WHAT" in
  ghcr) renew_ghcr ;;
  coolify) renew_coolify ;;
  data) renew_data; exit 0 ;;
  both) renew_ghcr; echo; renew_coolify ;;
  *) die "usage: $0 [ghcr|coolify|data]" ;;
esac

echo
rerun_failed
echo
echo "Check the live result: https://bundestag-wrapped.de/build-info.json (sourceCommit)"
