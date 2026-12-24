#!/usr/bin/env bash
# test-out klasörünü "apk-test" dalına koyar (her seferinde baştan yazar)
set -e
cd test-out
rm -rf .git
git init -q -b apk-test
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
echo "$1 · ${GITHUB_SHA::7} · $(date -u +%Y-%m-%dT%H:%MZ)" > surum.txt
git add -A
git commit -q -m "$(cat surum.txt)"
git push -qf "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git" apk-test
rm -rf .git
