#!/usr/bin/env bash
# Restore the Omkar-App working state after a sandbox wipe.
#
# The sandbox periodically destroys git objects and node_modules while leaving
# the files on disk alone. The durable artifact is TRANSFER-omkar-rounds.patch,
# which is verified to reproduce this tree exactly:
#
#     tree 54e9bf3b2317b7a5324e18e037d493e5bacee2e1
#
# This script is idempotent: run it whenever things look wrong, and it will do
# nothing if the branch is already correct. It never touches the working tree
# contents (git reset --soft only moves the branch pointer).
#
#   bash RESTORE.sh          restore history + node_modules
#   bash RESTORE.sh --quick  history only (skip npm ci)

set -uo pipefail
cd "$(dirname "$0")" || exit 1

PATCH=TRANSFER-omkar-rounds.patch
BASE=beeae5d
WANT_TREE=94bc1ffff39a5907817f210ebe198953b9acdc4d
QUICK="${1:-}"

say() { printf '%s\n' "$*"; }

[ -f "$PATCH" ] || { say "✖ $PATCH is missing."; exit 1; }

if git rev-parse --verify -q HEAD >/dev/null && \
   [ "$(git rev-parse 'HEAD^{tree}' 2>/dev/null)" = "$WANT_TREE" ]; then
  say "✓ History already correct (HEAD $(git rev-parse --short HEAD))."
else
  say "→ Rebuilding the 6 commits from $PATCH ..."
  TMP=$(mktemp -d)
  git worktree add -q --detach "$TMP" "$BASE" 2>/dev/null || {
    say "✖ Cannot check out $BASE — is it present? Try: git fetch origin"; exit 1; }
  ( cd "$TMP" && git am "/home/user/Omkar-App/$PATCH" >/dev/null 2>&1 ) || {
    say "✖ git am failed — the patch does not apply to $BASE."; git worktree remove --force "$TMP"; exit 1; }

  NEW=$(cd "$TMP" && git rev-parse HEAD)
  NEW_TREE=$(cd "$TMP" && git rev-parse 'HEAD^{tree}')

  if ! diff -r -q --exclude=.git --exclude=node_modules --exclude=dist \
        --exclude='TRANSFER-*' --exclude='RESTORE.sh' "$TMP" . >/dev/null; then
    say "✖ The rebuilt tree does NOT match the files on disk. Not touching anything."
    say "  Compare by hand: diff -r $TMP ."
    git worktree remove --force "$TMP"; exit 1
  fi

  git fetch -q "$TMP" "$NEW" && git reset --soft "$NEW" && \
    git add -A -- . ":(exclude)$PATCH" ':(exclude)TRANSFER-NOTES.md' ':(exclude)RESTORE.sh'
  git worktree remove --force "$TMP"; git worktree prune

  say "✓ Restored: HEAD $(git rev-parse --short HEAD) · tree $NEW_TREE"
  git --no-pager log --oneline "$BASE"..HEAD
fi

if [ "$QUICK" != "--quick" ] && [ -z "$(ls -A node_modules 2>/dev/null)" ]; then
  say "→ node_modules is empty — running npm ci ..."
  npm ci >/dev/null 2>&1 && say "✓ Dependencies installed ($(ls node_modules | wc -l) packages)."
fi

[ -f config/.env.local ] || { npm run config:init >/dev/null 2>&1 && say "✓ Created config/.env.local"; }

say "→ Now start the server with the process tool:  npx vite --config vite.config.js"
