#!/usr/bin/env bash
# verify-latest.sh — is this tree the latest authorised Omkar-App code?
# Run from the repository root:  bash verify-latest.sh
# Hashes GIT BLOBS, not working files, so core.autocrlf cannot cause false drift.
set -u; fail=0; miss=0; dirty=0; ok=0; sync=ok
echo "HEAD      : $(git rev-parse --short HEAD)  $(git log -1 --format=%s)"
echo "Branch    : $(git rev-parse --abbrev-ref HEAD)"
git fetch origin --quiet 2>/dev/null || true
if up=$(git rev-parse --abbrev-ref "@{u}" 2>/dev/null); then
  if [ "$(git rev-parse HEAD)" = "$(git rev-parse "$up")" ]; then echo "In sync   : local == $up";
  else echo "NOT IN SYNC with $up — your local branch and GitHub differ; run: git pull --ff-only"; sync=behind; fi
else echo 'In sync   : (no upstream configured — cannot compare)'; sync=unknown; fi
echo
while read -r want p; do
  got=$(git rev-parse "HEAD:$p" 2>/dev/null) || got=""
  if [ -z "$got" ]; then echo "  MISSING  $p"; miss=$((miss+1)); continue; fi
  if [ "$got" != "$want" ]; then echo "  DRIFT    $p"; echo "           have ${got:0:12}  want ${want:0:12}"; fail=$((fail+1)); continue; fi
  st=$(git status --porcelain -- "$p")
  if [ -n "$st" ]; then echo "  UNCOMMITTED  $p  ($st)"; dirty=$((dirty+1)); fi
  ok=$((ok+1))
done <<'MANIFEST'
b17d7e2bf4f3570ace276c25d1ae8844dde230ab .github/workflows/ci.yml
d9f263fc3764dda856ae8db1715fdf669a389954 .github/workflows/deploy-vercel.yml
e5fd10cbf8de6f653d52fd914b23c6420ec6d126 .gitignore
0c88e5affc727cdb6e1188d2d5a126f43a0c4671 config/README.md
08bac5ca8b14e07ff213f683819abcaa2d089fb6 public/manifest.webmanifest
742e34fef9613f465f17796887ddfb9b0f7afabd public/sw.js
b6382c1c2ab286a809fee402a8728405ac081c2f src/admin/views/PushAdmin.jsx
90e9df2fb3940a07f66117355f8ee89a04de56be src/components/Header.jsx
e8e4f05fc4a8a1b1a1e995b78fb13203a70c3beb src/components/NotifyPanel.jsx
bc285ab8450d613832f3f22a6dd586a96e41bb02 src/data/content.js
7d589bd0542c871f9f4ba729b566a5cf7e631ebc src/styles.css
13fa102c9cda1f35742a2f547d8411fbce110d22 src/utils/push-text.js
3710f10472ffe5de7cc87326a0c0be69ea025e58 src/utils/push.js
6b7012845dddb2e17e07b3f41b1e1fe5b309c10c supabase/functions/push-send/index.ts
fe6325ae4ceadd443825e752e8c86e5339a4a15f tests/ci-workflow.test.js
56cd602556700c58605adc774edbad2fad215324 tests/csp-coverage.test.js
bb5440c7e84c755d520b00d4ac49330d655db6ff tests/deferred-defects.test.js
9f8c12834de011ae3568287814a262b36f5c24ee tests/dom/drawer-scroll-lock.test.jsx
b76f469a9bb2e042fcb43d3e85f75898f747a9a1 tests/dom/notify-panel-recovery.test.jsx
279f5d2f7b93cdf45a9ffb2f789b72a02490948a tests/manifest-icons.test.js
29d4cd98db70b44ffd64ba5edf2a4c41504ad734 tests/notification-navigation.test.js
f8ebabc2bad6519368e1b6ccc41bd8a149edf234 tests/push-client-recovery.test.js
a9ec0672a7bd401fad1aca15a772444bbdb058d6 tests/portability-guards.test.js
81ab8eacdcbd856a8a1d8934ac5086c13ff2629f tests/repo-hygiene.test.js
0d1589a84ba1934b3e8bddb27284a1a176842a16 tests/round82-safari.test.js
723182592a5752299ffdd4883212ae5ca8a3eb26 tests/round82-sw-caching.test.js
08f1c80491a5993eef51c558d6a5ea3ac8510bee vercel.json
MANIFEST
echo
echo "  match=$ok  drift=$fail  missing=$miss  uncommitted-edits=$dirty"
echo
if [ "$fail" -eq 0 ] && [ "$miss" -eq 0 ]; then
  echo "  FILE VERDICT: all 27 files ARE the latest authorised code."
  [ "$dirty" -gt 0 ] && echo "                (with $dirty local edit(s) not yet committed — listed above)"
  case "$sync" in
    behind)  echo "  REMOTE:       your branch and GitHub differ. Content here is correct,"
             echo "                but reconcile before tuning:  git pull --ff-only" ;;
    unknown) echo "  REMOTE:       no upstream configured, so GitHub was not compared."
             echo "                Check manually:  git log --oneline -1 origin/main" ;;
    *)       echo "  REMOTE:       in sync with GitHub." ;;
  esac
else
  echo "  FILE VERDICT: NOT the latest — $fail drifted, $miss missing."
  echo "                Send me that list and I will cut a fix-up patch."
fi
