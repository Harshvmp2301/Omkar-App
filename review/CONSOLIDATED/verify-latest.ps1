# verify-latest.ps1 — is this tree the latest authorised Omkar-App code?
# Run from the repository root:  powershell -ExecutionPolicy Bypass -File verify-latest.ps1
# Hashes GIT BLOBS (git rev-parse HEAD:<path>), not working files, so a
# core.autocrlf=true checkout does not produce false drift.
param([string]$Root = (Get-Location).Path)
Set-Location $Root
$expected = [ordered]@{
  ".github/workflows/ci.yml" = "b17d7e2bf4f3570ace276c25d1ae8844dde230ab"
  ".github/workflows/deploy-vercel.yml" = "d9f263fc3764dda856ae8db1715fdf669a389954"
  ".gitignore" = "e5fd10cbf8de6f653d52fd914b23c6420ec6d126"
  "config/README.md" = "0c88e5affc727cdb6e1188d2d5a126f43a0c4671"
  "public/manifest.webmanifest" = "08bac5ca8b14e07ff213f683819abcaa2d089fb6"
  "public/sw.js" = "742e34fef9613f465f17796887ddfb9b0f7afabd"
  "src/admin/views/PushAdmin.jsx" = "b6382c1c2ab286a809fee402a8728405ac081c2f"
  "src/components/Header.jsx" = "90e9df2fb3940a07f66117355f8ee89a04de56be"
  "src/components/NotifyPanel.jsx" = "e8e4f05fc4a8a1b1a1e995b78fb13203a70c3beb"
  "src/data/content.js" = "bc285ab8450d613832f3f22a6dd586a96e41bb02"
  "src/styles.css" = "7d589bd0542c871f9f4ba729b566a5cf7e631ebc"
  "src/utils/push-text.js" = "13fa102c9cda1f35742a2f547d8411fbce110d22"
  "src/utils/push.js" = "3710f10472ffe5de7cc87326a0c0be69ea025e58"
  "supabase/functions/push-send/index.ts" = "6b7012845dddb2e17e07b3f41b1e1fe5b309c10c"
  "tests/ci-workflow.test.js" = "fe6325ae4ceadd443825e752e8c86e5339a4a15f"
  "tests/csp-coverage.test.js" = "56cd602556700c58605adc774edbad2fad215324"
  "tests/deferred-defects.test.js" = "bb5440c7e84c755d520b00d4ac49330d655db6ff"
  "tests/dom/drawer-scroll-lock.test.jsx" = "9f8c12834de011ae3568287814a262b36f5c24ee"
  "tests/dom/notify-panel-recovery.test.jsx" = "b76f469a9bb2e042fcb43d3e85f75898f747a9a1"
  "tests/manifest-icons.test.js" = "279f5d2f7b93cdf45a9ffb2f789b72a02490948a"
  "tests/notification-navigation.test.js" = "29d4cd98db70b44ffd64ba5edf2a4c41504ad734"
  "tests/push-client-recovery.test.js" = "f8ebabc2bad6519368e1b6ccc41bd8a149edf234"
  "tests/portability-guards.test.js" = "a9ec0672a7bd401fad1aca15a772444bbdb058d6"
  "tests/repo-hygiene.test.js" = "81ab8eacdcbd856a8a1d8934ac5086c13ff2629f"
  "tests/round82-safari.test.js" = "0d1589a84ba1934b3e8bddb27284a1a176842a16"
  "tests/round82-sw-caching.test.js" = "723182592a5752299ffdd4883212ae5ca8a3eb26"
  "vercel.json" = "08f1c80491a5993eef51c558d6a5ea3ac8510bee"
}
$fail = 0; $miss = 0; $dirty = 0; $ok = 0; $sync = "ok"
Write-Host ""
Write-Host "HEAD      : $(git rev-parse --short HEAD)  $(git log -1 --format=%s)" -ForegroundColor Cyan
Write-Host "Branch    : $(git rev-parse --abbrev-ref HEAD)" -ForegroundColor Cyan
git fetch origin --quiet 2>$null
$up = git rev-parse --abbrev-ref "@{u}" 2>$null
if ($up) {
  $local  = git rev-parse HEAD
  $remote = git rev-parse $up
  if ($local -eq $remote) { Write-Host "In sync   : local == $up" -ForegroundColor Green }
  else { Write-Host "NOT IN SYNC with $up - your local branch and GitHub differ; run: git pull --ff-only" -ForegroundColor Yellow; $sync = "behind" }
} else { Write-Host "In sync   : (no upstream configured - cannot compare)" -ForegroundColor Yellow; $sync = "unknown" }
Write-Host ""
Write-Host "Checking $($expected.Count) files against the latest authorised state..."
foreach ($p in $expected.Keys) {
  $want = $expected[$p]
  $got  = (git rev-parse "HEAD:$p" 2>$null)
  if (-not $got) { Write-Host ("  MISSING  {0}" -f $p) -ForegroundColor Red; $miss++; continue }
  if ($got -ne $want) { Write-Host ("  DRIFT    {0}" -f $p) -ForegroundColor Red; Write-Host ("           have {0}" -f $got.Substring(0,12)) -ForegroundColor DarkRed; Write-Host ("           want {0}" -f $want.Substring(0,12)) -ForegroundColor DarkRed; $fail++; continue }
  $st = (git status --porcelain -- $p)
  if ($st) { Write-Host ("  UNCOMMITTED  {0}  ({1})" -f $p, $st.Trim()) -ForegroundColor Yellow; $dirty++ }
  $ok++
}
Write-Host ""
Write-Host ("  match={0}  drift={1}  missing={2}  uncommitted-edits={3}" -f $ok,$fail,$miss,$dirty)
if ($fail -eq 0 -and $miss -eq 0) {
  Write-Host "  FILE VERDICT: all 27 files ARE the latest authorised code." -ForegroundColor Green
  if ($dirty -gt 0) { Write-Host "                (with $dirty local edit(s) not yet committed - listed above)" -ForegroundColor Yellow }
  if ($sync -eq "behind") {
    Write-Host "  REMOTE:       your branch and GitHub differ. Content here is correct," -ForegroundColor Yellow
    Write-Host "                but reconcile before tuning:  git pull --ff-only" -ForegroundColor Yellow
  } elseif ($sync -eq "unknown") {
    Write-Host "  REMOTE:       no upstream configured, so GitHub was not compared." -ForegroundColor Yellow
    Write-Host "                Check manually:  git log --oneline -1 origin/main" -ForegroundColor Yellow
  } else {
    Write-Host "  REMOTE:       in sync with GitHub." -ForegroundColor Green
  }
} else {
  Write-Host "  FILE VERDICT: NOT the latest - $fail drifted, $miss missing." -ForegroundColor Red
  Write-Host "                Send me that list and I will cut a fix-up patch." -ForegroundColor Red
}
Write-Host ""
Write-Host "Advisory - the 11 commit subjects this state came from (history may legitimately differ):" -ForegroundColor DarkGray
git log --oneline -12 | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }
