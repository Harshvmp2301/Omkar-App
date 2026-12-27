$repo = "C:\Users\Dell\Omkar-App-repo"
cd $repo
git fetch origin

""
"===== 1. SYNC WITH GITHUB ====="
$head   = (git rev-parse HEAD | Out-String).Trim()
$remote = (git rev-parse origin/main | Out-String).Trim()
"HEAD        : $head"
"origin/main : $remote"
if ($head -eq $remote) { "  => IN SYNC" } else { "  => NOT IN SYNC" }
"ahead of origin  : " + ((git rev-list --count "origin/main..HEAD") | Out-String).Trim()
"behind origin    : " + ((git rev-list --count "HEAD..origin/main") | Out-String).Trim()

""
"===== 2. WORKING TREE ====="
$dirty = git status --porcelain
if (-not $dirty) { "  => CLEAN (dist/ and node_modules/ are gitignored, so a build leaves no trace)" }
else { $dirty | ForEach-Object { "  DIRTY: $_" } }

""
"===== 3. CONTENT OF THE 29 FILES THIS WORK TOUCHED ====="
$want = @"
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
a9ec0672a7bd401fad1aca15a772444bbdb058d6 tests/portability-guards.test.js
f8ebabc2bad6519368e1b6ccc41bd8a149edf234 tests/push-client-recovery.test.js
81ab8eacdcbd856a8a1d8934ac5086c13ff2629f tests/repo-hygiene.test.js
0d1589a84ba1934b3e8bddb27284a1a176842a16 tests/round82-safari.test.js
723182592a5752299ffdd4883212ae5ca8a3eb26 tests/round82-sw-caching.test.js
98114230f4eabd6590334f0fd12168be079c812f vercel.json
3c5773aa1b00b079f8046a39a2fa606670cdc060 package.json
8ede062887e0d186251c815bfee33ab1e9c0613c package-lock.json
"@
$ok = 0; $bad = 0
foreach ($line in ($want -split "`n")) {
  $line = $line.Trim()
  if ($line.Length -lt 42) { continue }
  $sha  = $line.Substring(0,40)
  $path = $line.Substring(41)
  $got  = (git rev-parse "HEAD:$path" 2>$null | Out-String).Trim()
  if ($got -eq $sha) { $ok++ }
  else { "  DRIFT  $path"; "         want $sha"; "         got  $got"; $bad++ }
}
"  matched : $ok of 29"
"  drift   : $bad"
if ($bad -eq 0) { "  => every file this engagement changed is byte-exact" }
else { "  => paste the DRIFT lines back to me; a mismatch means investigate, not rebuild" }

""
"===== 4. TRACKED FILE COUNT (informational) ====="
"  your count            : " + ((git ls-tree -r HEAD --name-only).Count)
"  my reconstruction's   : 196"
"  A difference here is INFORMATION, not failure - my baseline was rebuilt in a"
"  sandbox and has already proved it can differ from your repo in a file I never"
"  saw (your pre-bump package-lock.json was bf22286..., mine was c10b079...)."

""
"===== 5. THE THREE COMMITS THAT SHOULD BE AT THE TIP ====="
git log --oneline -3
"  want: 5f552ff build: make Vercel build from the lockfile, on the Node CI uses"
"        cff5c00 deps: clear six npm advisories with a lockfile-only bump"
"        e450f14 tests: fix three Windows portability defects found on the owner's machine"
