#!/usr/bin/env bash
# Public repo guard: fails when a tracked file looks like a credential or holds personal data.
# Runs in CI (job "secret-scan") and as a local pre-commit hook. Prints file:line only, never the matched value.
set -u
cd "$(dirname "$0")/.."
bad=0
fail() { echo "SECRET-SCAN: $1"; bad=1; }
git ls-files | grep -iE '(^|/)(credentials?|\.env($|\.)|.*\.pem$|.*\.key$|id_rsa|.*\.p12$|.*\.sqlite$)' | grep -v '\.env\.example$' | while read -r f; do echo "SECRET-SCAN: forbidden file tracked: $f"; done | grep -q . && bad=1
scan() { # pattern, label
  local hits; hits=$(git grep -nIE -e "$1" -- . ':!scripts/verify-secrets-tree.sh' ':!package-lock.json' 2>/dev/null | cut -d: -f1,2 | head -5)
  [ -n "$hits" ] && { fail "$2"; echo "$hits"; }
}
scan '-----BEGIN [A-Z ]*PRIVATE KEY' 'private key'
scan 'AKIA[0-9A-Z]{16}' 'AWS key'
scan 'gh[pousr]_[A-Za-z0-9]{30,}' 'GitHub token'
scan 'xox[baprs]-[A-Za-z0-9-]{10,}' 'Slack token'
scan '[Bb]earer [A-Za-z0-9._-]{40,}' 'bearer token'
scan "(api[_-]?key|secret|token|passw(or)?d|global_api_key)[\"']?[[:space:]]*[:=][[:space:]]*[\"'][A-Za-z0-9/+_=.-]{20,}[\"']" 'hard-coded secret'
scan '\b[0-9a-f]{37}\b' 'Cloudflare global key shape'
scan 're_[A-Za-z0-9]{20,}' 'Resend key'
scan 'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}' 'JWT'
scan '/home/[a-z]+/' 'local home path'
scan '[A-Za-z0-9._%+-]+@(gmail|seznam|email|centrum|outlook|icloud|hotmail)\.[a-z]{2,}' 'personal e-mail'
[ "$bad" = 0 ] && echo "secret-scan OK" || { echo "secret-scan FAILED — remove the data (secrets live only in credentials/ and GitHub secrets)"; exit 1; }
