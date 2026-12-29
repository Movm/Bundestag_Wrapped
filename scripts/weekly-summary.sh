#!/usr/bin/env bash
# Summarises a sitting week for the /woche page: texts, archive index and sitemap.
# Nothing is committed or published. Proofread the texts, then open a pull request.
#
#   pnpm woche                      last week
#   pnpm woche 2026-03-18           the week of this day
#   pnpm woche 2026-03-18 --force   write a week again, dropping corrections made by hand
#
# Needs noun-analysis (pip install -e services/analysis) and a Mistral API key:
# from MISTRAL_API_KEY, otherwise the script asks for it.
set -euo pipefail
cd "$(dirname "$0")/.."

day="" force=""
for arg in "$@"; do
  case "$arg" in
    --force) force=1 ;;
    -*) echo "Unbekannte Option: $arg" >&2; exit 2 ;;
    *) [[ -z "$day" ]] || { echo "Bitte nur ein Datum angeben." >&2; exit 2; }; day="$arg" ;;
  esac
done

monday=$(python3 - "$day" <<'PY'
import sys
from datetime import date, timedelta
try:
    day = date.fromisoformat(sys.argv[1]) if sys.argv[1] else date.today() - timedelta(days=7)
except ValueError:
    sys.exit("Datum bitte als JJJJ-MM-TT angeben.")
print(day - timedelta(days=day.weekday()))
PY
)

data=apps/wrapped/public/data/woche
if [[ -e "$data/$monday.json" && -z "$force" ]]; then
  echo "Die Woche ab $monday gibt es schon. Mit --force wird sie neu geschrieben."
  exit 0
fi
command -v noun-analysis >/dev/null || { echo "noun-analysis fehlt: pip install -e services/analysis" >&2; exit 1; }
if [[ -z "${MISTRAL_API_KEY:-}" ]]; then
  [[ -t 0 ]] || { echo "MISTRAL_API_KEY ist nicht gesetzt." >&2; exit 1; }
  read -rsp "Mistral API Key: " MISTRAL_API_KEY; echo
fi
export MISTRAL_API_KEY

review=$(mktemp -d)
echo "Woche ab $monday wird zusammengefasst, das dauert einige Minuten."
noun-analysis --server "${MCP_SERVER:-https://bundestagapi.moritz-waechter.de/mcp}" \
  weekly-summary --week "$monday" -o "$review" --publish-to "$data"

if [[ ! -e "$review/woche-$monday.json" ]]; then
  echo "In dieser Woche gab es keine Sitzung, nichts geändert."
  exit 0
fi
node apps/wrapped/scripts/generate-sitemap.cjs

python3 - "$review/woche-$monday.json" <<'PY'
import json, sys
checks = json.load(open(sys.argv[1], encoding="utf-8"))["pruefung"]
for label, key in (("Fraktion ohne belegte Position", "ohne_position"), ("Verworfen", "verworfen")):
    for entry in checks[key]:
        print(f"{label}: {entry}")
PY
echo
echo "Zum Gegenlesen: $review/woche-$monday.md"
echo "Korrekturen gehören in $data/$monday.json, geänderte Titel der wichtigsten Debatten auch in index.json."
echo "Ansehen: pnpm dev:web, dann /woche/$monday"
