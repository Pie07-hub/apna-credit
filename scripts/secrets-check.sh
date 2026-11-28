#!/usr/bin/env bash
# Fails if any tracked file looks like it holds a secret. Run before every push.
set -u
cd "$(git rev-parse --show-toplevel)" || exit 2

fail=0
report() { echo "secrets-check: $1"; fail=1; }

# Tracked .env files (only .env.example is allowed)
envs=$(git ls-files | grep -E '(^|/)\.env($|\.)' | grep -v -E '(^|/)\.env\.example$' || true)
[ -n "$envs" ] && report "tracked env file(s): $envs"

# Files to scan: tracked, excluding this script, the lockfile and binaries
files=$(git ls-files | grep -v -E '^scripts/secrets-check\.sh$|^package-lock\.json$|\.(woff2?|ttf|ico|png|jpe?g|mp3|webm)$')

scan() {
  local label="$1" pattern="$2"
  # shellcheck disable=SC2086
  hits=$(echo "$files" | xargs grep -n -I -E -- "$pattern" 2>/dev/null || true)
  [ -n "$hits" ] && report "$label"$'\n'"$hits"
}

scan "OpenAI or Stripe style key (sk-...)"   'sk-[A-Za-z0-9_-]{16,}'
scan "live secret key (sk_live)"             'sk_live_[A-Za-z0-9]{8,}'
scan "sk_ followed by 20+ characters"        'sk_[A-Za-z0-9]{20,}'
scan "Google API key (AIza...)"              'AIza[0-9A-Za-z_-]{20,}'
scan "xi-api-key with a literal value"       'xi-api-key["'"'"']?[[:space:]]*[:=][[:space:]]*["'"'"'][A-Za-z0-9]{8,}'
scan "non-empty provider key assignment"     '(SARVAM_API_KEY|ELEVENLABS_API_KEY|OPENAI_API_KEY)=[A-Za-z0-9_-]{8,}'
scan "private key block"                     '-----BEGIN [A-Z ]*PRIVATE KEY-----'

if [ "$fail" -ne 0 ]; then
  echo "secrets-check: FAILED"
  exit 1
fi
echo "secrets-check: OK ($(echo "$files" | wc -l | tr -d ' ') tracked files scanned)"
