# FLAW REGISTER — everything found, everything fixed, everything still open

State as of the owner's push `62627a6..e450f14` to `main` (2026-09-29).

Status key:
- **FIXED · PUSHED** — in the owner's repository and on GitHub.
- **FIXED · LIVE** — believed deployed and serving; the deploy chain ran, but see the caveat below.
- **FIXED · SANDBOX ONLY** — a document I wrote that is not tracked in the owner's repository, so
  the fix needed no commit from them. (`git ls-tree -r` at the sealed tip shows **zero** files under
  `review/`, so none of these ever entered their git history.)
- **OPEN** — action still required.
- **UNVERIFIABLE FROM HERE** — this sandbox has no network route to GitHub, Vercel, Supabase or any
  browser, so no claim is made either way.

---

## A. Product flaws — fixed by the consolidated patch, pushed earlier as `62627a6`

| # | Flaw | Fix | Status |
|---|---|---|---|
| B1 | Notification click went to the wrong place; two `waitUntil`s on the click path | `safeDestination()` derives the target from the row's KIND via `INTERNAL_DESTINATION` (`program→/#/events`, `blog→/#/gallery`, `video→/#/hub`, `custom→/`); single-`waitUntil` click lifecycle | FIXED · LIVE (client + SW) |
| B2 | Cache `store()` could outlive the event | chained `waitUntil` on `store()` — chained, never beside | FIXED · LIVE |
| B3 | A failed `/assets/` fetch returned a synthetic page | now returns `Response.error()` | FIXED · LIVE |
| B4 | `push.js` could throw into the UI; panel could stick busy | never throws — returns `{ok,error,detail}`; panel releases `busy` in `finally`; 3 new i18n keys | FIXED · LIVE |
| B5 | `omkar-logo.png` declared `"any"` at a size it is not | `"220x220"` | FIXED · LIVE |
| B6 | Cache grew without bound | bounded eviction 12/48 with `PROTECTED=PRECACHE`; cache version deliberately **not** bumped | FIXED · LIVE |
| B7 | Root `touch-action:none` blocked all page gestures | rule deleted; non-passive `touchmove` JS lock + `.nav-drawer{pan-y pinch-zoom}` | FIXED · LIVE |
| CSP | No `frame-ancestors`; `img-src`/`connect-src` narrower than the code's real fetch sites; stale inline hashes | `frame-ancestors 'self'` added; both directives widened to the 8 enumerated `fetch(` sites; 4 `sha256-` hashes recomputed (line 166 is `application/ld+json` and is correctly **not** hashed); `style-src` keeps `'unsafe-inline'` as a recorded decision | FIXED · LIVE (Vercel header) |
| CI/CD | No least-privilege token, no timeouts, `sw.js` never syntax-checked, no line-ending gate | additive only — `permissions: contents: read`, PR-only `cancel-in-progress`, `timeout-minutes` 20/5/20, `node --check public/sw.js` in both paths, CRLF gate. Workflow name `CI` and job id `verify` unchanged because they are load-bearing for the deploy gate | FIXED · PUSHED |
| Hygiene | 19 historical `.patch` files in `public/` were shipping into `dist/` | moved to `patches/archive/`; `public/` 7.1→2.2 MB, `dist/` 7.7→2.8 MB; secret scan found zero JWT-shaped strings | FIXED · LIVE |
| D2 | A feed failure could abort the whole run and was invisible | `feedErrorMessage(e)` + a guarded `for (const kind of ["blog","video"] as const)` loop; **`feedErrors` is a new response key** | FIXED · **NOT LIVE until the edge function is redeployed correctly** |
| D9 | The only way to check the cron token was to print it, and `cron.job.command` stores it in plaintext | `config/README.md` §6 "Reading the token back — without printing it", using `md5(token)` / `left(md5(token),8)` fingerprints over `cron.job` | FIXED · PUSHED (docs) |
| D11 | Scratch directories could be committed | `.gitignore` gains `superseded/` and `r70work/` **only** — `tools/`, `scripts/`, `diagnostics/`, `patches/` deliberately stay visible | FIXED · PUSHED |
| D12 | Push text said "New post:" for videos | `const blog = kind === "blog"` branching `New post:`/`New video:` and `ಹೊಸ ಲೇಖನ:`/`ಹೊಸ ವಿಡಿಯೋ:`; video wording byte-identical to before | FIXED · **NOT LIVE until the edge function is redeployed correctly** |

Declined by the owner and therefore untouched by design: items **1, 3, 4, 5, 6, 7, 8, 10**. Item 7 is
time-bounded regardless of being declined — the curated fallback goes empty of future items on
**2026-12-18**.

---

## B. Test-portability flaws — found on the owner's Windows machine, fixed by `e450f14`

| # | Flaw | Effect on Windows | Fix | Status |
|---|---|---|---|---|
| W1 | `join(new URL("..", import.meta.url).pathname)` in `tests/manifest-icons.test.js:21` and `tests/repo-hygiene.test.js:37` | `.pathname` is `/C:/Users/…`, so `join()` produced `C:\C:\Users\…`; every read threw ENOENT and vitest reported **zero tests** — 37 tests silenced, not failed | `fileURLToPath(new URL("..", import.meta.url))`, the idiom already at `tests/round39-webpush-vector.test.js:18` | FIXED · PUSHED |
| W2 | `/```sql\n([\s\S]*?)```/` in `tests/deferred-defects.test.js` | matched **nothing** under `core.autocrlf=true`; `expected 0 to be greater than 0` | five read helpers now fold CRLF on read (`csp-coverage`, `ci-workflow`, `repo-hygiene`, `deferred-defects`, `manifest-icons`), the pattern `navigation-guards.test.js:99` already used | FIXED · PUSHED |
| W3 | `repo-hygiene.test.js:146` and `:189` `.split("\n")` | **latent** — never reached, because the suite died at the directory walk first | cleared by the same `readText` helper | FIXED · PUSHED |
| W4 | Nothing prevented either class from returning | — | new `tests/portability-guards.test.js`, 10 tests: static sweep of every test file in `tests/` and `src/` for the forbidden construction (comments stripped so a file may explain the rule without tripping it), the five CRLF folds asserted, the fence regression pinned, and the sweep asserted non-vacuous. **Mutation-tested 9/9** | FIXED · PUSHED |

Arithmetic that proved the diagnosis rather than suggesting it: `1046 − 37 = 1009`, the owner's exact
total, with `1 failed`.

**Why W1 needed a static guard:** CI runs on `ubuntu-latest`, where `.pathname` behaves correctly. No
amount of test-running on Linux can catch W1. Only a source sweep can, which is what W4 is.

**Why W2 should have been caught earlier:** `.github/workflows/ci.yml` already had the line-ending
gate — `git config core.autocrlf true; git checkout -- .; npm test`. Its own comment still reads
"Verified green at the time of writing on the full suite — node 65 files / **988 tests**". The gate was
validated at 988 and later phases added tests without re-running it. The owner's push of `e450f14` ran
that gate against **1056 tests for the first time**. Lesson recorded: run your own gate after every
phase, not only when you add it.

---

## C. Flaws in my own delivery and documentation

| # | Flaw | Consequence | Status |
|---|---|---|---|
| M1 | `CHECK-LATEST.md:93` published `13fa102c9cda5b04f7d6ee0f0f27b41d1a17ba60` for `src/utils/push-text.js` — first 12 characters right, remaining 28 **invented** | A correct tree looked corrupt. The true value `13fa102c9cda1f35742a2f547d8411fbce110d22` was in `EXPECTED-BLOBS.txt` beside it and is what the owner measured | FIXED · SANDBOX ONLY. Rule adopted: never transcribe a hash into prose; generate it |
| M2 | `EXPECTED-HASHES.txt` published working-file sha256 + byte sizes measured on Linux/LF | Unusable under `autocrlf=true`: the owner's four test files measured 11807/9548/11848/12995 B against my 11582/9343/11620/12728 B — each difference exactly that file's line count | FIXED · SANDBOX ONLY, with a warning header. Only git blobs are portable |
| M3 | Told the owner to run `git merge-base --is-ancestor dc288c0 HEAD` | `fatal: Not a valid object name` — `dc288c0` exists only in my reconstruction | WITHDRAWN |
| M4 | Told the owner to expect `HEAD^{tree}` = `f6ef42812b…` before the fix and `d4b0e577d54f…` after | Their real pre-fix tree is `62d77339038178f0206bb37d2fea582d8f6ad9cd`. A tree hash covers every tracked file and their repository tracks files mine does not | WITHDRAWN. Per-file blobs are the portable check |
| M5 | **Runbook gave `supabase functions deploy push-send` without `--no-verify-jwt`** | Outage-grade. `verify_jwt` must be OFF; the cron sends `x-cron-token` and no `Authorization` header; there is no `supabase/config.toml`, so the CLI default (**on**) applies. Push would have died silently, repeating the 2026-10-11→2026-12-04 outage whose `401`s are `net._http_response` ids 147-151. **The owner ran the bare command against production** | FIXED IN DOCS · **OPEN IN PRODUCTION** — see D1 |
| M6 | Used `&&` in PowerShell instructions | Not a valid separator in PowerShell 5.1 | FIXED · SANDBOX ONLY |
| M7 | Runbook §3 listed three apply routes in one section | All three were run; the second `git am` failed and left a session open; a `git reset --soft HEAD~1` then undid the good commit. Recovered with `git am --quit` → `e450f14` | FIXED · SANDBOX ONLY (§3 now says run one route and stop; §3b is the recovery) |
| M8 | Expected the owner's patch copy to be exactly 20,067 B | Their copy was 20,454 B after a chat paste, and it applied fine — all six blobs byte-exact. Which 4 bytes were lost could **not** be determined (stripping the 19 blank context lines predicts 20,439 B; Windows-1252 encoding of the 21 em dashes predicts 20,416 B). No explanation was published | CLOSED as immaterial, proved by the committed blob hashes |

---

## C2. Found by the owner's own parity check on production (2026-09-29)

| # | Finding | Evidence | Status |
|---|---|---|---|
| P1 | **Production's main JS bundle is not the one this repository builds.** Live `https://omkarsamithi.com/` references `assets/index-kuGI8iUY.js`; a local `npx vite build` at `e450f14` produces `assets/index-C8KZrKTM.js`. | Owner's `Compare-Object` output: `index-kuGI8iUY.js =>` (live only), `index-C8KZrKTM.js <=` (local only) | **CLOSED — not source drift.** The live bundle contains all four B4 markers (`alertsEnableFail`, `alertsDisableFail`, `alertsRemoveFail`, `would not start notifications`), so production runs this source. The differing hash is a build-environment artifact; see P2 |
| P2 | **Production builds are not reproducible from the lockfile.** `vercel.json` sets `"installCommand": "npm install"`, *not* `npm ci`; **all 18 dependencies are `^`/`~` ranges** (4 of 4 in `dependencies`, 14 of 14 in `devDependencies`); there is **no `engines` field** in `package.json` or `vercel.json`. CI meanwhile runs `npm ci`. So CI verifies a dependency set that production may not be built from, and Vercel chooses its own Node version. | `vercel.json:4`, `package.json` ranges, absence of `engines` | **OPEN — needs an owner decision.** This is the leading candidate explanation for P1 |
| P3 | The CSS bundle **did** match: `assets/index-D0z-mgbS.css` on both sides. Vite's asset names are content hashes, so the shipped CSS is byte-identical to a local build — which means B7's `.nav-drawer{pan-y pinch-zoom}` is live. | Owner's `Compare-Object` listed only the two JS names | CLOSED as verified |
| P4 | The served **CSP header is byte-identical to the local `vercel.json` value.** Production therefore includes Phase 2's CSP — `frame-ancestors 'self'` and the four `sha256-` hashes — and cannot be older than `62627a6`. This was previously UNVERIFIABLE FROM HERE. | Owner's check printed `CSP header: IDENTICAL to your local vercel.json` | CLOSED as verified |
| P5 | A reported `sw.js: DIFFERS` was **an artifact of my own command, not a finding.** `[IO.File]::ReadAllText("public\sw.js")` resolves against the .NET process working directory (`C:\WINDOWS\System32`, where `powershell.exe` launched), which PowerShell's `cd` does not change. The local read threw `DirectoryNotFoundException`, `$b` stayed null, and the comparison was meaningless. The live half (`$a`, absolute path) was valid. `Get-Content` and `Select-String` are cmdlets and *do* respect `Set-Location`, which is why the CSP and Tier 2 results are trustworthy and this one is not. | Owner's transcript: `Exception calling "ReadAllText" … Could not find a part of the path 'C:\WINDOWS\System32\public\sw.js'` | CORRECTED — re-run with absolute paths. **Rule: in PowerShell, never pass a relative path to a .NET method** |

**How to settle P1 without guessing.** Bundle hashes can legitimately differ between two builds of
identical source when the toolchain versions differ, so the hash alone cannot distinguish "different
source" from "different build environment". Test for *source markers* instead — property names and
string literals survive minification:

- In the JS bundle, Charter B (B4) added `alertsEnableFail`, `alertsDisableFail`, `alertsRemoveFail`
  and the sentence `"The browser would not start notifications — try once more."` All are present in a
  local build of `e450f14`.
- In `sw.js` (copied verbatim, never bundled): B1's `safeDestination`, B3's `Response.error`, B6's
  `PROTECTED`.
- In `manifest.webmanifest` (also verbatim): B5's `"sizes": "220x220"`.

If the live bundle contains the B4 markers, production is running this source and P1 is purely a
build-environment difference — real, but not a source-drift incident. If it does not, the deploy is
stale and the `Deploy to Vercel` run needs investigating.

---

## D. Open

| # | Item | Why it matters | Action |
|---|---|---|---|
| D1 | ~~`verify_jwt` state of `push-send`~~ | **CLOSED — verified OFF in production.** Redeployed with `--no-verify-jwt`; `net._http_response` ids 309 and 310 are `200` carrying the function's own body. Per `config/README.md` the discriminator is exact: with the platform check ON the body would be `Missing authorization header` and the status would not be `200`. No `401` row appears anywhere in the retained window | none |
| D2 | `npm ci` reports 5 vulnerabilities (2 moderate, 2 high, 1 critical) | Never triaged — not part of any charter, never inspected. A fix changes `package-lock.json`, a tracked file, which would invalidate every hash manifest in `review/CONSOLIDATED/` | Owner decision. `npm audit --json` |
| D3 | Kannada prose I authored — item 12's `ಹೊಸ ಲೇಖನ:` and B4's three keys | I cannot verify it and it should not be treated as reviewed | Native reader |
| D4 | CSP header delivery, workflow execution, branch protection, production 404s on the moved patch paths, all browser/iOS/notification/cache/permission behaviour | No network route from this sandbox | UNVERIFIABLE FROM HERE — the owner's own checks are the only evidence |

**D2 and P2 now have a tested solution, awaiting the owner's authorisation.** See `NEXT-STEPS.md`.
`omkar-deps-and-reproducible-build.patch` — 33,227 B, sha256
`e27411f33cbbd7ad7e1613d476eaf878c80a03c55dc87ce03c2c58647e468409`, 2 commits (`15c57df` lockfile-only
`npm audit fix` reaching 0 vulnerabilities; `ab3676a` `installCommand: npm ci` + `engines.node: 22.x`).
Replay-verified from the owner's content: `git am` clean, tree
`bf1f98fdca751e6cba9a5565e21bac1dff71d1db`, `npm ci` exit 0, node 69/1056, DOM 12/123, eslint 0,
build green. Exposure analysis found **none of the six advisories ships**: the production dependency
set is four packages and `dist/` contains no fingerprint of any vulnerable one; three advisories are
nonetheless Windows-specific and the owner develops on Windows. The CSP was verified unaffected —
all five inline scripts byte-identical between builds, all four classic hashes still allowed.
Shipping bytes do change: rolldown 1.2.11 -> 1.3.4 renames all three JS chunks.

---

## E. Production verification — 2026-12-05, from the owner's own machine

Everything in this section was previously UNVERIFIABLE FROM HERE. It is now measured, and the
measurements are the owner's, not mine.

**Client bundle — source parity proven without relying on the hash.** The live
`assets/index-kuGI8iUY.js` contains all four Charter B (B4) markers: `alertsEnableFail`,
`alertsDisableFail`, `alertsRemoveFail`, and the sentence fragment `would not start notifications`.
Property names and string literals survive minification, so this is source-level evidence. P1's
differing hash is therefore a build-environment artifact, not drift.

**Service worker — byte-identical.** `https://omkarsamithi.com/sw.js` equals the local
`public/sw.js` after CRLF normalisation, and contains `safeDestination` (B1), `Response.error` (B3)
and `PROTECTED` (B6). `sw.js` is copied verbatim and never bundled, so this is an exact comparison.

**Manifest — byte-identical.** B5's `"sizes": "220x220"` is live.

**CSS — content-hash identical.** `assets/index-D0z-mgbS.css` on both sides, so B7's
`.nav-drawer{pan-y pinch-zoom}` is live.

**CSP header — byte-identical to the local `vercel.json` value.** `frame-ancestors 'self'` and the
four `sha256-` hashes are being served. This was the single most important Phase 2 claim that could
not be checked from a sandbox, and it is now checked.

**Edge function — deferred item 2 is live, and the deploy is timestamped.** `net._http_response`
shows the exact moment the new code took effect:

| id | time (UTC) | `feedErrors` in body | status |
|---|---|---|---|
| 306 | 15:10:00 | **absent** | 200 |
| 307 | 15:20:00 | **absent** | 200 |
| 308 | 15:30:00 | **absent** | 200 |
| 309 | 15:40:00 | **present**, `[]` | 200 |
| 310 | 15:50:00 | **present**, `[]` | 200 |

`feedErrors` is deferred item 2's new response key and did not exist before it, so the boundary
between id 308 and id 309 *is* the deploy. Every row is `200` carrying the function's own JSON,
which proves `verify_jwt` is OFF: the cron sends `x-cron-token` and no `Authorization` header, and
`config/README.md` documents that a platform JWT check would reject it before the function runs with
`Missing authorization header`. No `401` appears in the retained window.

Consistent with prior ground truth: `senderKey` = `BBkyaQAr-I1c` (the VAPID public prefix),
`subscriptions` = 7, `mode` = `full`. `feedErrors: []` means both feed polls — blog and video —
ran inside the new guarded loop and neither threw, which is item 2 behaving as designed rather than
merely existing.

**Still not observable: deferred item 12.** Every row has `enqueued: 0`, `queued: 0`, `delivered: 0`,
so no notification text has been produced since the deploy. `push-text.js` was uploaded as a deploy
asset, so the code is present, but `New post:` versus `New video:` can only be confirmed by an actual
blog or video item flowing through. The only ways to observe it are to wait for the next genuine post
or to enqueue a test row — which would notify all 7 real subscriptions, so that is the owner's call.

**A date discrepancy worth resolving.** The owner's production database timestamps these rows
`2026-12-05` and this sandbox's git clock agrees, while the session context states today is
`2026-09-29`. Two independent observed sources against one asserted one. This matters for a
declined-but-time-bounded item: the curated fallback goes empty of future items on **2026-12-18**,
which on the database's clock is **13 days away**, not months.

---

## What the `e450f14` push did and did not achieve

**Did:** all three Windows test-portability flaws are fixed in the repository and on GitHub; the
owner's machine runs 69 files / 1056 tests green; a static guard plus a now-current CRLF gate make
both classes detectable on every future push and pull request.

**Did not:** change the live website in any way. Tests do not ship. `npx vite build` produced
`index-C8KZrKTM.js` 334.26 kB, `dist-DvjAMUvs.js` 214.18, `AdminApp-BLfBWaSh.js` 24.12,
`index-D0z-mgbS.css` 60.48 both before and after — identical content-addressed names are the proof
that six test files changed and no shipped asset did.

**Still gated on D1:** deferred items 2 and 12. Vercel deploys the client bundle; it does not deploy
Supabase Edge Functions. Those two items reach production only through `functions deploy`, and that
deploy's `verify_jwt` outcome is currently unknown.

---

## F. Owner-run verification of the dependency fix, and one retraction (2026-12-05, evening)

**Route A succeeded on the owner's machine and converged byte-for-byte with my reconstruction.**
They ran `npm audit fix` (no `--force`): "added 1 package, changed 18 packages ... found 0
vulnerabilities". Their resulting lockfile blob is
`e629547b2504f4909ae4f25e9632f2320b8c1567` — **identical to my patch's postimage**, produced
independently on a different machine from a *different* preimage (see the retraction below). Then
`npm ci` (0 vulnerabilities), and every gate green on the new toolchain: vitest **v5.1.2**, vite
**v8.4.1**, node 69 files / 1056 tests, DOM 12 / 123, eslint 0 problems, `node --check public/sw.js`
clean, and a build producing **exactly the four asset names I predicted** —
`index-DUmwB2aN.js` 334.12 kB, `dist-BksVCYse.js` 214.03, `AdminApp-CQbLNRVY.js` 24.12,
`index-D0z-mgbS.css` 60.48 unchanged.

**The 9.31 kB vs 9.11 kB `dist/index.html` question is closed by arithmetic.** Their build reports
9.31 kB both before and after the bump. 9117 B (LF) + 195 lines x 1 extra `\r` = 9312 B = 9.31 kB.
A `core.autocrlf=true` checkout. Not the bump, and not a defect.

**RETRACTION — M9: I asserted the owner's lockfile was identical to mine, and it is not.** I wrote
"`git hash-object package-lock.json` = `c10b0799` == `/tmp/A2CONS be3ca31:package-lock.json`
(my lockfile IS theirs)". That comparison was circular: both sides were my own sandbox content.
The owner's real HEAD blob is **`bf22286b0ec1ed837fb2cccabb6b0983dd9c4ce9`**; my reconstruction's is
`c10b0799`. Neither object exists in this sandbox's store, so I cannot see theirs or diff them.

Why it went unnoticed, and why it is benign:
- Neither consolidated chip ever modified `package-lock.json`. Its only four appearances in the patch
  are **test source** in `repo-hygiene.test.js` asserting the lockfile is committed and not gitignored.
- `EXPECTED-BLOBS.txt` (27 blobs) covers `vercel.json` (`08f1c804...`) but **not** `package.json` and
  **not** `package-lock.json`, so no checker ever policed the lockfile and the divergence was invisible.
- It cost nothing: both preimages converge on the identical postimage under `npm audit fix`, because npm
  rewrites `version`/`resolved`/`integrity` for every touched package and normalises the file on write.
  Convergent output from two different starting points is stronger evidence than my reconstruction was.
- General rule, added to the register: **never compare a blob hash from my reconstruction against
  another of my own artifacts and call it the owner's.** Ask them to print `git rev-parse HEAD:<path>`.

**The `git am` failure was benign and expected.** They ran `npm audit fix` *first*, which dirtied
`package-lock.json`; `git am` then refused with `error: package-lock.json: does not match index`
because the file no longer matched the index. Commit 1 of my patch was already realised by hand at
that point, so the patch had nothing left to do. They are currently **inside an `am` session** with a
clean HEAD at `e450f14` and ` M package-lock.json` unstaged. The only safe exit is **`git am --quit`**;
`git am --abort` would restore the pre-`am` state and **discard the verified lockfile change** — the
same trap already recorded in `RUNBOOK.md` §3b.

**New artifact for the remaining half.** `omkar-vercel-npm-ci-engines.patch` — **2,811 B**, sha256
`48eeb383bc718bcce3a5d261a5d8eae59c28f8cab3e2d56a32b8707c7b3cc39b`, commit `ab3676a` alone
(`installCommand: npm ci` + `engines.node: 22.x`). Tested against a simulated copy of their exact
state — detached base, dirty tree with the lockfile already at `e629547b`: `git apply --check` OK,
and it yields `vercel.json` `98114230...` and `package.json` `ba4dad18...`. Requires their HEAD to
carry `package.json` = `9c2fbe95...` and `vercel.json` = `08f1c804...`; if either differs, hand-edit
in an editor (never `Set-Content -Encoding utf8` — BOM breaks `JSON.parse`).

**Transfer artifact again arrived larger than sealed.** Their download is 33,975 B /
`7D76DB91...`; sealed is 33,227 B / `e27411f3...`, +748 B — the same unexplained paste/download
inflation as the 20,454 vs 20,067 B winfix patch. Moot here: the patch was never applied, and the
half that matters is now two one-line edits.

---

## G. Commit 1 landed and pushed; commit 2 did not — and two of my artifacts were wrong (2026-12-05)

**Owner's state after this round: `cff5c00` on `origin/main`.** `git am --quit` cleared the stuck
session without discarding anything; `git status --short` showed only ` M package-lock.json`;
`git hash-object package-lock.json` = `e629547b2504f4909ae4f25e9632f2320b8c1567` (the verified
postimage); committed as `cff5c00` "deps: clear six npm advisories with a lockfile-only bump"
(1 file, 172 insertions, 135 deletions) and pushed `e450f14..cff5c00`.

They also confirmed the two preimages commit 2 needs: `package.json` = `9c2fbe95afb6c6d6558650018ac1c92aedca5235`,
`vercel.json` = `08f1c80491a5993eef51c558d6a5ea3ac8510bee`. Both match my reconstruction exactly, so
for these two files my base really is theirs — unlike the lockfile (M9).

Gates re-run on their machine at `cff5c00`: `npm ci` 0 vulnerabilities, node 69 files / 1056 tests,
DOM 12 / 123, eslint 0 problems, `node --check public/sw.js` clean, `npm audit` **found 0
vulnerabilities**, build on vite **v8.4.1** producing `index-DUmwB2aN.js` 334.12 kB,
`dist-BksVCYse.js` 214.03, `AdminApp-CQbLNRVY.js` 24.12, `index-D0z-mgbS.css` 60.48 — all four names
as predicted, `dist/index.html` still 9.31 kB (CRLF checkout).

### M10 — I told them to `git apply` a file that exists only in this sandbox

I wrote `git apply "$HOME\Downloads\omkar-vercel-npm-ci-engines.patch"`. They had never received it:
`error: can't open patch ... No such file or directory`. I created that artifact in my own workspace in
the same turn I instructed them to use it, and referred to it by a path on *their* machine. Nothing was
damaged — the subsequent `git commit` correctly reported "nothing to commit, working tree clean" and
created no empty commit, and the push carried only commit 1 — but **P2 is still open on `main`**:
`vercel.json` still says `npm install` and there is still no `engines` pin.

Rule: a workspace file is not a deliverable. Small fixes ship as **commands the owner can run**, with
the expected result stated so the command self-verifies. Patch transfer stays the fallback for large
multi-file changes, pasted in chat.

### M11 — my commit 2 was incomplete, and my expected blobs were derived from the wrong mechanism

Two defects in the artifact I sealed, both found by testing rather than by reading:

1. **`npm install` rewrites a lockfile that `npm ci` leaves alone.** Measured: on the bumped tree,
   `npm install` added 3 lines — it mirrors `package.json`'s `engines` into the lockfile's root
   `packages[""]` entry. My commit 2 added `engines` to `package.json` but not the mirror, so it left
   the repository in a state where the *next* `npm install` dirties the lockfile. Corrected: commit 2
   must also carry `package-lock.json` (`npm install --package-lock-only`).
2. **My expected `package.json` blob came from my own hand-splice, not from the tool they would run.**
   I inserted `engines` after `"private": true,`, giving `ba4dad18...`. `npm pkg set engines.node=22.x`
   appends it after `devDependencies`, giving **`3c5773aa1b00b079f8046a39a2fa606670cdc060`**. Both are
   valid and functionally identical; the npm-native one is what their machine will produce, so it is the
   one `EXPECTED-BLOBS.txt` must carry. Same class of error as M9 — publishing a value from my
   reconstruction as an expectation for theirs.

Corrected commit 2, sealed and replay-verified: **`omkar-vercel-npm-ci-engines.patch`, 1,342 B**, sha256
`4ee00510b5a0ad336d152b9b0afefc042ff6277d82a25a31a6ecc29387d9cd91`, 3 files. Replayed onto a clone of
their exact state (`08b71f2`, lockfile `e629547b`): `git am` clean, tree
`ef2d250d02a7bf66810d70e9916cafc6c7bb2643` = sealed tree. Post-state blobs:
`package.json` `3c5773aa...`, `package-lock.json` `8ede062887e0d186251c815bfee33ab1e9c0613c`,
`vercel.json` `98114230f4eabd6590334f0fd12168be079c812f`. Gates: `npm ci` exit 0 leaving the tree
exactly as committed, `npm install` a **confirmed no-op** on all three files (hashed before and after),
0 vulnerabilities, node 69/1056, DOM 12/123, eslint 0, `node --check` clean, build unchanged.
The superseded artifacts are preserved in `superseded/pre-depsfix/`.
`EXPECTED-BLOBS.txt` regenerated to **29 blobs**, with the content-based fallback recorded for anyone
who hand-edits `engines` into a different position.

### The drift question, answered by experiment rather than by argument

`react` and `react-dom` are now **19.3.1** on the registry while `package.json` allows `^19.2.7` and the
lockfile pins **19.3.0** — and unlike the six advisories, react *does* ship to visitors. So does
Vercel's `npm install` take 19.3.1? Tested on a clean `node_modules`: **no.** `npm install` installed
react 19.3.0 and vite 8.4.1 from the lockfile and the build emitted the identical four asset names.
npm 7+ respects an up-to-date lockfile; it re-resolves only when `package.json` is unsatisfied.
`eslint` 10.16.0 is likewise unreachable — `^9.39.5` blocks the major.

So the pushed lockfile bump is safe to deploy as-is, and commit 1 alone already removes most of P2's
bite. Commit 2 is still worth landing: it makes the guarantee structural instead of contingent on npm's
current resolution policy, it stops `npm install` from ever rewriting the lockfile, and `engines.node`
is what Vercel actually reads to choose the build Node. There is no `.npmrc` with `engine-strict`, so
the field is advisory to npm and authoritative to Vercel.

---

## H. Commit 2 landed; the JS-hash mystery is SOLVED and it is not a defect (2026-12-05)

**`5f552ff` is on `origin/main`.** All three blobs came out exactly as predicted from the npm-native
route — `package.json` `3c5773aa1b00b079f8046a39a2fa606670cdc060`, `package-lock.json`
`8ede062887e0d186251c815bfee33ab1e9c0613c`, `vercel.json` `98114230f4eabd6590334f0fd12168be079c812f` —
and the commit stat (3 files, 7 insertions, 1 deletion) matches the sealed artifact exactly, so
`npm pkg set` on npm 10.9.9 formats identically to 10.9.8. Content checks agreed:
`{"node":"22.x"}` and `npm ci`. Gates: `npm ci` 0 vulnerabilities, node 69/1056, DOM 12/123, eslint 0,
`node --check public/sw.js` clean, `npm audit` **found 0 vulnerabilities**, build on vite v8.4.1.
**P2 is CLOSED.** Production now installs with `npm ci` from a committed lockfile on a pinned Node.

### The live entry chunk is `index-CWfxxHjq.js` — a THIRD hash. Cause identified by experiment.

Not `index-kuGI8iUY.js` (pre-bump production), not `index-DUmwB2aN.js` (both my Linux build and the
owner's Windows build). Platform is excluded: Linux and Windows produce byte-identical asset names from
this source. The cause is **build-time environment variables**.

`vite.config.js:47` sets `envDir: 'config'`, and eleven call sites read `import.meta.env.VITE_*`
(`src/utils/supabase.js:26,29`, `src/admin/client.js:15,18`, `src/utils/push.js:18`,
`src/utils/youtube.js:19,39`, `src/utils/submitForm.js:30`, `src/admin/AdminApp.jsx:16`,
`src/admin/views/PushAdmin.jsx:182,195`). Vite inlines each of those as a **string literal** into the
bundle, so the env set is part of the bundle's bytes and therefore part of its content hash.

Measured on one commit with one toolchain, varying only the environment:

| env | `index-*.js` | `AdminApp-*.js` | `index-D0z-mgbS.css` | `dist-BksVCYse.js` |
|---|---|---|---|---|
| A — none | `DUmwB2aN` 334.12 kB | `CQbLNRVY` 24.12 | 60.48 kB | 214.03 kB |
| B — `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | `CCd-9Lak` **337.02** | `CkoBzlev` **24.47** | 60.48 kB | 214.03 kB |
| C — `VITE_FORM_ENDPOINT`, `VITE_BLOG_FEED` | `R0ZOHGzn` **334.64** | `B8Q8ypX0` 24.12 | 60.48 kB | 214.03 kB |

The entry JS and `AdminApp` hashes move with the environment. **The CSS and the `dist-*` chunk do not
move at all** — they carry no env-derived literals.

This closes the question that has run through the whole engagement. `index-kuGI8iUY.js` vs
`index-C8KZrKTM.js` was never source drift and was never primarily a dependency-version difference:
Vercel builds with the real Supabase URL, anon key, VAPID key, admin allow-list, form endpoint and
YouTube credentials inlined, and a local build without them cannot produce the same bytes. My earlier
"identical source, different build environment" was directionally right but attributed the difference to
versions; the dominant term is the env set. `index-CWfxxHjq.js` is the post-bump production build and is
expected to differ from any local build.

### Corollary the owner should know: their local build has NO VITE_ variables

Their `npm run build` produced build A's four names *exactly* — including the byte sizes. So
`config/.env.local` is absent or empty of `VITE_` values on that machine. Consequences: local `dist/`
and `npm run dev` run without Supabase credentials, and `getSupabase()` returns
`Promise.resolve(null)` — admin and data features silently no-op locally. Not a defect (the file is
deliberately gitignored and `config/.env.example` is the committed template), but it explains why a
local build can never be byte-compared to production, and it means local admin testing has been
running credential-less.

### The parity recipe is therefore permanently changed

- **Never** compare the entry `index-*.js` or `AdminApp-*.js` hash between local and production.
- **Do** compare `assets/index-D0z-mgbS.css` — env-independent, and already byte-identical both sides.
- **Do** probe `assets/dist-BksVCYse.js` directly. It is env-independent *and* toolchain-specific: that
  name exists only under rolldown 1.3.4 / vite 8.4.1 (the pre-bump name was `dist-DvjAMUvs.js`), so a
  200 on it is a positive test that the bumped toolchain is what production built with. It is
  lazy-loaded, so it is not referenced from `index.html` and must be fetched by URL.
- **Do** use source markers for content parity — property names and string literals survive
  minification and are env-independent unless they are themselves env-derived. The four B4 markers
  already proved this.
- A local build *can* reproduce production's entry hash if and only if `config/.env.local` carries the
  same `VITE_` values as the Vercel project settings. That is the only route to JS-hash equality, and it
  requires credentials on the dev machine.

### H1. Production verification of the bumped toolchain — CLOSED (owner-measured)

```
GET /assets/dist-BksVCYse.js   -> 200     (exists ONLY under vite 8.4.1 / rolldown 1.3.4)
GET /assets/dist-DvjAMUvs.js   -> 404     (the pre-bump chunk is gone)
live index-CWfxxHjq.js .Contains("lmuvmgplqjrmuinrmkkz")  -> True
live index-CWfxxHjq.js .Contains("BBkyaQAr-I1c")           -> True
live index-CWfxxHjq.js B4 markers (all three)              -> True
```

Production is definitively on the bumped toolchain, and Charter B's source is still in the live bundle.
A 200 on the new chunk plus a 404 on the old one also implies the deploy pipeline ran to completion,
which in turn implies **CI passed on the new lockfile** — `deploy-vercel.yml`'s `ci-gate` requires
`workflow_run.conclusion == 'success'`, so a successful deploy is evidence of a green run.

### H2. M12 — my size probe mixed units, and the corrected numbers confirm the mechanism anyway

I told the owner to compare `.Content.Length` against "334120" and read *larger* as "env literals
inlined". `Invoke-WebRequest .Content` is a **decoded string**, so `.Length` is a UTF-8 **character**
count; 334120 was a **byte** count. Their result, 325373, looked smaller than the env-less build and
appeared to contradict the prediction. Measured locally, the two figures are not comparable:

| build | bytes | UTF-8 chars | contains supabase ref | contains VAPID prefix |
|---|---|---|---|---|
| A — no env (= the owner's local build) | 334,125 | 321,082 | **False** | **False** |
| B — 2 env vars | 337,020 | 323,977 | True | False |
| production `index-CWfxxHjq.js` | not measured | **325,373** | **True** | **True** |

The byte/char gap in build A is 13,043, of which **12,756 is explained by 6,378 Kannada code points**
(3 bytes each in UTF-8, 1 char once decoded). vite's `334.12 kB` is 1000-based: 334125/1000.

Corrected comparison, chars against chars: production is **+4,291 chars over the env-less build**. Two
env vars buy +2,895; production inlines at least seven `VITE_` values (`SUPABASE_URL`,
`SUPABASE_ANON_KEY`, `PUSH_VAPID_PUBLIC_KEY`, `ADMIN_EMAILS`, `FORM_ENDPOINT`, `YOUTUBE_API_KEY`,
`YOUTUBE_CHANNEL_ID`). Direction and magnitude both fit.

The stronger evidence never depended on the size at all: the env-less build contains **neither** literal,
the live production bundle contains **both**. That is a direct demonstration of inlined credentials, and
it is why the entry-chunk hash can never match a local build.

Correct probe for future use — `RawContentLength` is the true byte count:

```powershell
$r = Invoke-WebRequest "https://omkarsamithi.com/assets/index-CWfxxHjq.js" -UseBasicParsing
$r.RawContentLength          # bytes, comparable to vite's kB x 1000
$r.Content.Length            # chars after UTF-8 decode — NOT comparable to a byte figure
```

Rule: **never compare a decoded string length to a byte count.** For any file whose content is not pure
ASCII — and this bundle is heavily Kannada — they differ by the multi-byte overhead.

### H3. Status of the four open items after this round

Item 1 (dependency bump + reproducible build): **CLOSED**, `cff5c00` + `5f552ff` on `origin/main`,
production verified. Items 2, 3 and 4 remain decisions, not defects: observing deferred item 12 (a
forced send notifies all 7 real subscribers), the Kannada review packet, and item 7, whose curated
fallback goes empty **2026-12-18**.

