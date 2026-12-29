#!/usr/bin/env bash
# The wira-check action: builds the tool in the checkout this file belongs to, then measures one token.
# Exit codes: 0 done, 1 a result named in fail-on, 2 wrong input. No answer from a public RPC endpoint is a notice and 0.
set -uo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd) || exit 1
folder=$(mktemp -d) || exit 1
trap 'rm -rf "$folder"' EXIT

annotate() { printf '::%s title=Wira::%s\n' "$1" "$2"; }

if [ ! -f "$root/packages/cli/dist/main.js" ]; then
  if ! node -e 'const [a, b] = process.versions.node.split("."); process.exit(a > 22 || (a == 22 && b >= 12) ? 0 : 1)'; then
    annotate error "Node 22.12 or later is needed. Add actions/setup-node before this step."
    exit 1
  fi
  echo "::group::Build wira"
  # Only the tool, not the site. No package may run an install script.
  (cd "$root" && npm ci --no-audit --no-fund --ignore-scripts --include-workspace-root \
    --workspace @wira/core --workspace @wira/cli && npm run --silent build)
  built=$?
  echo "::endgroup::"
  if [ "$built" -ne 0 ]; then
    annotate error "The tool could not be built. The log above says why."
    exit 1
  fi
fi

options=("--network=${WIRA_NETWORK:-mainnet}" "--save=$folder/measurement.json")
if [ "${WIRA_FAIL_ON:-none}" != none ]; then options+=("--fail-on=$WIRA_FAIL_ON"); fi
"$root/wira" check "${options[@]}" -- "${WIRA_TOKEN:-}" >"$folder/report" 2>&1
code=$?

# A token chooses its own name. Until the marker comes back, the runner reads no command from the report.
marker=$(node -p 'crypto.randomUUID()') || exit 1
printf '::stop-commands::%s\n' "$marker"
cat "$folder/report"
printf '\n::%s::\n' "$marker"

if [ -f "$folder/measurement.json" ]; then
  node -e '
    const { record } = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    console.log("w=" + record.verdict.w + "\nm=" + record.verdict.m);
  ' "$folder/measurement.json" >>"${GITHUB_OUTPUT:-/dev/null}" || exit 1
  # A backtick in the name would end the code block.
  { echo '```text'; tr '`' "'" <"$folder/report"; echo; echo '```'; } >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
fi

case $code in
  0) ;;
  1)
    if [ -f "$folder/measurement.json" ]; then
      annotate error "The token has a result named in fail-on. The report above shows the evidence."
    else
      annotate error "The check stopped before it had a result. The report above says why."
    fi
    ;;
  2) annotate error "The input is wrong. The report above says what." ;;
  3)
    annotate notice "No public RPC endpoint answered, so the token was not measured."
    exit 0
    ;;
esac
exit "$code"
