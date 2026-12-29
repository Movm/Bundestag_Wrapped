# Input: the commits of a Dependabot pull request (REST API, array).
# True if only Dependabot and the lockfile sync wrote it (plus merges of main)
# and every update it announces is declared as a patch or a minor.
([.[] | select(.author.login == "dependabot[bot]") | .commit.message
  | (([scan("dependency-name:")] | length) as $names
     | [scan("update-type: version-update:semver-([a-z]+)")[0]]
     | . + [range(length; $names) | "undeclared"])[]]) as $levels
| all(.[]; (.author.login | IN("dependabot[bot]", "github-actions[bot]")) or (.parents | length) > 1)
  and ($levels | length) > 0
  and all($levels[]; IN("patch", "minor"))
