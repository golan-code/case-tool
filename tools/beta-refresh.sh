#!/bin/sh
# Rebuild beta/ (admin-only try-out copy) from main + the open PR branches given as arguments.
#   sh tools/beta-refresh.sh claude/project-thread-vtzp32 claude/project-thread-w0izf8 claude/project-thread-vxe3lc
# Merges them on a throwaway branch; if a merge conflicts it stops so you can fix it there, then run
#   python3 tools/build-beta.py index.html <repo>/beta/index.html
set -e
here=$(git rev-parse --abbrev-ref HEAD)
git fetch -q origin main "$@"
git checkout -q -B beta-mix origin/main
for b in "$@"; do git merge -q --no-edit "origin/$b"; done
mkdir -p /tmp/beta-out && python3 tools/build-beta.py index.html /tmp/beta-out/index.html
git checkout -q "$here"
mkdir -p beta && cp /tmp/beta-out/index.html beta/index.html
echo "beta/index.html updated; commit and merge it into main to publish."
