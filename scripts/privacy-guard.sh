#!/usr/bin/env bash
# Privacy guard for a repo that must contain only fictional personal data.
#  1. every email-shaped string must end in example.com
#  2. every phone-shaped string in content/source must use the 555 exchange
#  3. no line of the (gitignored, owner-maintained) .privacy-denylist may appear anywhere
set -u
cd "$(dirname "$0")/.."
status=0
EXCL=(--exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.git --exclude-dir=.npm-cache
      --exclude-dir=.superpowers --exclude-dir=.history --exclude-dir=test-results --exclude-dir=playwright-report
      --exclude=package-lock.json --exclude=.privacy-denylist)

emails=$(grep -rhoE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' . "${EXCL[@]}" | grep -viE '@example\.com$' | sort -u)
if [ -n "$emails" ]; then
  echo "privacy: email not on example.com:"; echo "$emails" | sed 's/^/  /'; status=1
fi

# Phone-shaped = digit/space/()/./- run of 9+ digits (rule ids like "7.18.5-2 (4" have fewer).
phones=$(grep -rnoE --exclude='*.css' '\+?[0-9][0-9 ().-]{7,}[0-9]' data src test/unit test/e2e README.md 2>/dev/null \
  | awk -F: '{ m=$0; sub(/^[^:]*:[^:]*:/, "", m); if (gsub(/[0-9]/, "&", m) >= 9 && m !~ /555/) print }')
if [ -n "$phones" ]; then
  echo "privacy: phone-like number without 555:"; echo "$phones" | sed 's/^/  /'; status=1
fi

if [ -f .privacy-denylist ]; then
  hits=$(grep -rniF -f .privacy-denylist . "${EXCL[@]}" 2>/dev/null)
  if [ -n "$hits" ]; then
    echo "privacy: denylist match (values not shown):"; echo "$hits" | cut -d: -f1,2 | sed 's/^/  /'; status=1
  fi
else
  echo "privacy: .privacy-denylist not found, name check skipped"
fi

[ $status -eq 0 ] && echo "privacy: ok"
exit $status
