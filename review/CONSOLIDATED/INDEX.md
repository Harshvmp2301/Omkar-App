# Consolidated delivery — one patch from `dc288c0`

```
file       review/CONSOLIDATED/omkar-consolidated-dc288c0.patch
           identical bytes at omkar-ux-redesign.patch (the dev-server chip)
size       251,169 B
sha256     9017dedc771e2fd8524a3a5f73fcc3fe7288f68f135f4f75ef15831487b09f52
baseline   dc288c0  (Charter A Phase 1 correction 3 — the authoritative parent)
contents   Charter B Phase 1 (B1–B7) + Charter A Phase 2 (CSP, CI/CD, hygiene)
           + authorised deferred defects 2, 9, 11, 12
commits    11, boundaries preserved (see §2)
shortstat  26 files changed, 4180 insertions(+), 138 deletions(-)
apply      git am review/CONSOLIDATED/omkar-consolidated-dc288c0.patch
           — from a clean checkout of dc288c0, with NO separate Charter B patch
```

This is a single `git format-patch --stdout` over an 11-commit range, so it is one
file that `git am` applies as eleven commits. Nothing about Charter B has to be
applied first: B1–B7 are commits 1–7 of this file.

**Declined items are absent.** 1, 3, 4, 5, 6, 7, 8 and 10 are not in this patch.
Verified negatively: the 26 paths it touches are enumerated in §3 and none of the
declined items' files appear except where an authorised item also touches them
(`config/README.md` §6 for item 9 — the §6 text about items 1 and 2 was corrected
only where item 2's fix made it false).

## 1. How the tree was reconstructed, and how it was checked

Charter B's seven batches were rebuilt by applying the 21 ordered diffs in
`review/charter-b/B1/`…`B7/` to a clean `dc288c0` clone, one commit per batch.
After **each** batch, every file it touched was hashed and compared against an
independent expectation:

- if a later batch also touches that file, against that later batch's snapshot
  (`/tmp/B<n+1>BASE`…`/tmp/B7BASE`) — which is the state the next batch started
  from, so it pins the intermediate exactly;
- otherwise against the blob announced in Charter B's integrity table.

All 20 intermediate/final checks matched, 0 failures. Two examples of what this
catches: after B1, `push-send/index.ts` is `59a72bb0e9d8` (B1's announced blob)
and `sw.js` is `cfd784b161ef` (B2's baseline, not the final `bec30c325b10`);
after B6, `sw.js` reaches `bec30c325b10` exactly.

Phase 2's four commits were then built from the live files, with two of them
staged at their **phase** state rather than their final state so the boundaries
stay honest: the CSP commit carries `tests/csp-coverage.test.js` at
`eea130d45fbe` and the hygiene commit carries `tests/repo-hygiene.test.js` at
`48589a4e886b` — both verified equal to the hashes announced when those phases
were delivered. The later portability fix and the item-11 assertions arrive in
commit 11, where they were actually made.

## 2. The eleven commits

| # | Subject | shortstat |
|---|---|---|
| 1 | Charter B (B1): a notification tap never leaves the site | 3 files, +734 −13 |
| 2 | Charter B (B2): cache `store()` lifecycle | 2 files, +240 −25 |
| 3 | Charter B (B3): `/assets/` cache failure returns `Response.error()` | 2 files, +80 −6 |
| 4 | Charter B (B4): push client recovery | 6 files, +922 −49 |
| 5 | Charter B (B5): manifest icon sizes are honest | 2 files, +183 −1 |
| 6 | Charter B (B6): bounded cache eviction | 2 files, +466 −9 |
| 7 | Charter B (B7): drawer scroll lock without the root `touch-action` | 4 files, +394 −28 |
| 8 | Charter A Phase 2 (CSP) | 2 files, +215 −1 |
| 9 | Charter A Phase 2 (CI/CD) | 3 files, +292 |
| 10 | Charter A Phase 2 (hygiene) | 1 file, +156 |
| 11 | Charter A Phase 2 (deferred defects 2, 9, 11, 12) + test portability | 7 files, +517 −25 |

Commit 10 is one file because the hygiene phase's substantive change was moving
19 **untracked** patches out of `public/`; a move of untracked files has no diff.
The deploy-weight saving (`dist/` 7.7 MB → 2.8 MB) comes from the build no longer
copying them, and `tests/repo-hygiene.test.js` is what keeps it that way.

## 3. Exact file manifest (26 files)

Blob hashes are `git hash-object` at the consolidated tip.

| File | blob sha-12 | Bytes | Commits |
|---|---|---|---|
| `.github/workflows/ci.yml` | `b17d7e2bf4f3` | 3,861 | 9 |
| `.github/workflows/deploy-vercel.yml` | `d9f263fc3764` | 13,083 | 9 |
| `.gitignore` | `e5fd10cbf8de` | 1,879 | 11 |
| `config/README.md` | `0c88e5affc72` | 19,931 | 11 |
| `public/manifest.webmanifest` | `08bac5ca8b14` | 814 | 5 |
| `public/sw.js` | `742e34fef961` | 26,248 | 1, 2, 3, 6 |
| `src/admin/views/PushAdmin.jsx` | `b6382c1c2ab2` | 12,720 | 4 |
| `src/components/Header.jsx` | `90e9df2fb394` | 12,330 | 7 |
| `src/components/NotifyPanel.jsx` | `e8e4f05fc4a8` | 11,641 | 4 |
| `src/data/content.js` | `bc285ab8450d` | 41,119 | 4 |
| `src/styles.css` | `7d589bd0542c` | 108,209 | 7 |
| `src/utils/push-text.js` | `13fa102c9cda` | 4,494 | 11 |
| `src/utils/push.js` | `3710f10472ff` | 7,307 | 4 |
| `supabase/functions/push-send/index.ts` | `6b7012845ddd` | 15,904 | 1, 11 |
| `tests/ci-workflow.test.js` | `2a5ca44dd83f` | 9,343 | 9 (new) |
| `tests/csp-coverage.test.js` | `741a9ebe3c54` | 11,582 | 8, 11 (new) |
| `tests/deferred-defects.test.js` | `fd6ff45899da` | 12,728 | 11 (new) |
| `tests/dom/drawer-scroll-lock.test.jsx` | `9f8c12834de0` | 9,747 | 7 (new) |
| `tests/dom/notify-panel-recovery.test.jsx` | `b76f469a9bb2` | 19,685 | 4 (new) |
| `tests/manifest-icons.test.js` | `d6fda7a480f7` | 7,878 | 5 (new) |
| `tests/notification-navigation.test.js` | `29d4cd98db70` | 24,136 | 1 (new) |
| `tests/push-client-recovery.test.js` | `f8ebabc2bad6` | 9,747 | 4 (new) |
| `tests/repo-hygiene.test.js` | `f443e8111816` | 11,620 | 10, 11 (new) |
| `tests/round82-safari.test.js` | `0d1589a84ba1` | 25,597 | 7 |
| `tests/round82-sw-caching.test.js` | `723182592a57` | 38,631 | 2, 3, 6 |
| `vercel.json` | `08f1c80491a5` | 3,169 | 8 |

17 modified, 9 new, **0 deleted**. 34 `diff --git` entries across 26 distinct
paths, the difference being the five files touched by more than one commit.

`omkar-ux-redesign.patch` is deliberately **excluded**: it is tracked at
`dc288c0`, but it is the delivery envelope rather than app content, and a patch
that rewrote the file it is stored in would be self-referential.

### Charter B blob preservation (requirement 2)

Every Charter B file's **byte size** at the tip matches its announced integrity
table entry exactly (`sw.js` 26,248; `notification-navigation` 24,136;
`round82-sw-caching` 38,631; `content.js` 41,119; `push.js` 7,307;
`NotifyPanel` 11,641; `PushAdmin` 12,720; `push-client-recovery` 9,747;
`notify-panel-recovery` 19,685; `manifest` 814; `manifest-icons` 7,878;
`Header` 12,330; `styles.css` 108,209; `round82-safari` 25,597;
`drawer-scroll-lock` 9,747). Fifteen of the sixteen sha256 values also match
their announced values; the sixteenth, `push-send/index.ts`, is `6b7012845ddd`
rather than B1's `59a72bb0e9d8` **because authorised defect 2 builds on B1 in
that same file**. Its B1 state was verified at commit 1 (§1), so nothing of
Charter B was lost — the file simply carries one later authorised change.

## 4. Replay verification (requirement 5)

Three replays against clean `dc288c0` clones, `git am` from the single file:

| Replay | Result |
|---|---|
| 1 | 11 commits applied, 26/26 files byte-identical to the live tree, 0 outstanding working-tree entries |
| 2 | same |
| 3 | same |

The replayed tip's **tree object hash** is `f6ef42812b173ffd1b9865909430da77a3a854f8`,
identical to the tree built in `/tmp/A2CONS` — the strongest available proof that
the patch is deterministic and complete, since a tree hash covers every path and
every mode, not just the 26 changed files.

## 5. Gates in a fresh checkout (requirement 6)

Run in a clean `dc288c0` clone after `git am`, confirmed to lack
`TRANSFER-NOTES.md`, `patches/archive/`, `superseded/` and any `public/*.patch`:

| Gate | Result |
|---|---|
| `npx vitest run` (node) | **68 files / 1,046 tests passed** |
| `npx vitest run --config tests/dom/vitest.config.js --sequence.shuffle` | **12 files / 123 tests passed** |
| `npx eslint .` | **0 problems** |
| `node --check public/sw.js` | **0** |
| `npx vite build` | **OK, 495 ms** |

Built chunks: `index-C8KZrKTM.js` 334.26 kB, `dist-DvjAMUvs.js` 214.18,
`AdminApp-BLfBWaSh.js` 24.12, `index-D0z-mgbS.css` 60.48 — identical to the live
tree's, verified by hashing the built files.

### Per-commit test status, measured both ways

| Commit | With `TRANSFER-NOTES.md` + `patches/archive/` present | Clean `dc288c0` checkout |
|---|---|---|
| 1–7 (Charter B) | 915 → 974 passed | **915 → 974 passed, 0 failed** |
| 8 (CSP) | 988 passed | 987 passed, **1 failed** |
| 9 (CI/CD) | 1,005 passed | 1,004 passed, **1 failed** |
| 10 (hygiene) | 1,020 passed | 1,016 passed, **4 failed** |
| 11 (tip) | **1,046 passed** | **1,046 passed, 0 failed** |

Charter B's seven commits are independently green on a clean checkout, so
bisecting anywhere inside Charter B is safe. Commits 8–10 are green in any tree
that contains the two paths named above — which the owner's working tree does —
and are not green in a bare checkout, because those three commits predate the
portability fix that commit 11 delivers. **This is reported rather than
"fixed" by reordering**, for two reasons: making commit 10 green in a bare
checkout would require staging a variant of `tests/repo-hygiene.test.js` that
carries the portability fix but not the item-11 assertions — a file state that
was never delivered, never mutation-tested, and appears in no review diff; and
no implementation code is affected either way. The delivered tip is
unconditionally green.

## 6. No implementation code was changed for this consolidation

Requirement: change implementation code only for a genuine integration defect.
None was found. The 26 files at the tip are byte-identical to the live tree that
was already gated and mutation-tested, and the tip's tree hash matches the
independently built one. The only work in this step was reconstruction,
verification and packaging.

Two measurement bugs of my own were found and corrected during it, neither
touching the deliverable: a verification rule that compared post-B3 files
against the *final* blob instead of the next baseline that touches them (B6),
and a status loop that re-evaluated `git rev-list … HEAD` after each `checkout`,
so with a detached HEAD it kept resolving to commit 8. The per-commit table in
§5 is the corrected measurement, taken from absolute SHAs captured up front.

## 7. Prior records preserved (requirement 8)

Untouched and verified present:

- `review/charter-b/` — 22 files (`INDEX.md` + the 21 batch diffs).
- `review/charter-a-phase2/` — 18 files, including the standalone Phase 2 seal
  `charter-a-phase2.patch`, sha256 `748623ead93db530…`, still intact.
- `superseded/omkar-ux-redesign.phase1-e719286ae834.patch` — Charter A Phase 1's
  seal, `e719286ae834c8e1…`, preserved before the chip was refreshed.

The chip `omkar-ux-redesign.patch` now serves **this** consolidated patch; its
previous content (the Phase 2 seal) is preserved in
`superseded/omkar-ux-redesign.phase2-748623ead93d.patch`.

## 8. What still cannot be verified from here

Unchanged from the phase records, and not claimed as passed: browser enforcement
and header delivery of the new CSP; workflow execution and branch-protection
settings; the production `404` on the moved patch paths; whether
`supabase functions deploy push-send --no-verify-jwt` succeeds (see §9 — the flag is
mandatory here) — **which is what makes defects 2
and 12 take effect, since `push-text.js` is not in the client bundle**; the
Kannada wording added by defect 12 (`ಹೊಸ ಲೇಖನ:`) and by Charter B (B4), both of
which want a native reader; and every browser, iOS device, notification-delivery,
cache and permission check.

---

## 9. Post-delivery: the Windows test-portability fix (`be3ca31`)

Sections 1-8 above are the record of the consolidated patch **as delivered**, and
are left exactly as measured. This section records what happened next, because it
changes two numbers quoted earlier in this file.

The owner applied the patch, pushed `b09ada7..62627a6` to `main`, and ran the gates
on Windows (PowerShell 5.1, `C:\Users\Dell\Omkar-App-repo`, `core.autocrlf=true`).
Build, lint and the DOM tier matched the Linux measurements exactly, including the
chunk hashes. The node tier did not:

| | Linux / LF (as delivered) | Windows / CRLF (owner) |
|---|---|---|
| Test files | 68 passed | **3 failed** \| 65 passed |
| Tests | 1046 passed | **1 failed** \| 1008 passed of **1009** |

`1046 - 1009 = 37`, which is exactly `tests/manifest-icons.test.js` (14) plus
`tests/repo-hygiene.test.js` (23). Both suites reported **zero tests** - a silence,
not a failure. Three defects in two classes, all in test code delivered by this
consolidation:

1. **Path from a URL `pathname`** (Windows-only, 37 tests silenced).
   `join(new URL("..", import.meta.url).pathname)` yields `/C:/Users/...` on
   Windows, so `join()` produced `C:\C:\Users\...` and every read threw ENOENT.
   `tests/manifest-icons.test.js:21`, `tests/repo-hygiene.test.js:37`. The
   repository already had the correct idiom at
   `tests/round39-webpush-vector.test.js:18`; these two files deviated from it.
   Fixed with `fileURLToPath`. Not reproducible on Linux by any test run - the
   mechanism was proved with Node's own `path.win32.join`.

2. **Assertions written against LF** (CRLF checkout, 1 test failed, reproducible
   here). `/```sql\n([\s\S]*?)```/` matched nothing under CRLF, so
   `tests/deferred-defects.test.js` failed with `expected 0 to be greater than 0`.
   Reproduced on Linux by converting 162 text files to CRLF - identical message.
   Five read helpers now fold CRLF on read, the pattern
   `tests/navigation-guards.test.js:99` already used. This also clears two latent
   sites, `tests/repo-hygiene.test.js:146` and `:189`, whose `.split("\n")` had
   never been reached because that suite died at the directory walk first.

**New file:** `tests/portability-guards.test.js`, 10 tests. Sweeps every test file
in `tests/` and `src/` for the forbidden construction (comments stripped, so a file
may explain the rule without tripping it - the first version of this guard failed on
its own regex and its own comment), asserts the five read helpers fold CRLF, pins
the fence regression, and asserts the sweep found files at all so a glob matching
nothing cannot pass vacuously. **Mutation-tested 9/9, 0 missed.**

**Re-verified after the fix**, on both an LF tree and a tree with all 162 text files
converted to CRLF:

| Gate | LF | CRLF |
|---|---|---|
| node tier | 69 files / 1056 tests | 69 files / 1056 tests |
| DOM tier | 12 / 123 | 12 / 123 (shuffled x2) |
| eslint | 0 problems | 0 problems |
| `node --check public/sw.js` | OK | OK |
| `vite build` | `index-C8KZrKTM.js` | `index-C8KZrKTM.js` - unchanged |

The build chunk hashes being **identical after six test files changed** is the proof
that no implementation code was touched.

**Replays:** applied with `git am` from the delivered tip `93afdd2` in two clones -
one LF, one with `core.autocrlf=true` and a CRLF working tree. Both landed on tree
`d4b0e577d54fc6afedaf24c15aec7aeddd2a3721`, matching the sealed commit. The
autocrlf replay is the owner's actual configuration and had never been tested before.

**Patch:** `omkar-winfix-tests-be3ca31.patch`, 20,067 B, sha256
`1857cc10f289a45695a22a3c15a1b808baade290fd6105431988c0af46cc2e03`, 1 commit,
6 files, +193/-11. Owner-facing instructions: `WINDOWS-TEST-FIX.md`.

**Numbers superseded by this section:** §3's manifest is now 27 files, not 26;
§5's gate expectation is 69 files / 1056 tests, not 68 / 1046. `EXPECTED-BLOBS.txt`
and both checkers were regenerated to the 27-file state; the five documents as they
were before this fix are preserved under `superseded/pre-winfix/`.

**Also corrected here:** `CHECK-LATEST.md:93` published
`13fa102c9cda5b04f7d6ee0f0f27b41d1a17ba60` as the expected blob for
`src/utils/push-text.js`. The first 12 characters were right and the remaining 28
were invented. The true value, confirmed three independent ways (`git rev-parse` at
two commits and `git hash-object` on the working file), is
`13fa102c9cda1f35742a2f547d8411fbce110d22` - which is what `EXPECTED-BLOBS.txt`
beside it already held, and what the owner measured. The file now carries the
command-generated value. **Rule: never transcribe a hash into prose; generate it.**

**A third instruction withdrawn:** `git merge-base --is-ancestor dc288c0 HEAD` was
given to the owner and returns `fatal: Not a valid object name dc288c0` on their
clone, because `dc288c0` exists only in this reconstruction's history, not in theirs.
The blob-hash and marker checks in `CHECK-LATEST.md` are history-independent and are
what actually proved they are on the latest code.

**Applied by the owner on 2026-09-29 as `e450f14`** on top of their `62627a6`, after a recovery.
Sequence of what went wrong, recorded because two of the causes are mine:

1. The first `git am` **succeeded**. The runbook's §3 then listed a BOM fallback and a no-commit
   variant in the same section, and all three were run. The fallback and a second `git am` failed
   with `patch does not apply` (the fix was already in) and the second left an `am` session open.
2. `git reset --soft HEAD~1` then undid the good commit, leaving the fix staged in the index and
   present in the working tree while `HEAD` returned to `62627a6`. Tests still passed in that state,
   because tests read the working tree - which is why a green 1056-test run coexisted with
   `git rev-parse HEAD:tests/...` showing pre-fix blobs.
3. Recovery: `git am --quit` (clears the session without touching `HEAD`, index or working tree -
   `--abort` would have been wrong here), verify `git diff --cached --name-only` lists exactly the
   six paths, delete three junk files a mangled PowerShell paste had redirected into the repository
   root, then `git commit`. Result `e450f14`, clean status.

Their commit's diffstat is **identical** to `be3ca31`'s: 6 files changed, 193 insertions(+),
11 deletions(-), `create mode 100644 tests/portability-guards.test.js`. The SHAs differ, as
predicted, because the parent and committer differ.

**A second instruction of mine was wrong and is withdrawn.** The runbook told the owner to expect
`HEAD^{tree}` = `f6ef42812b173ffd1b9865909430da77a3a854f8` before the fix and
`d4b0e577d54fc6afedaf24c15aec7aeddd2a3721` after. Their actual pre-fix tree is
`62d77339038178f0206bb37d2fea582d8f6ad9cd`. A tree hash covers every tracked file, and their
repository tracks files this reconstruction does not, because their history diverged. Tree hashes are
comparable only inside one history. **Per-file blob hashes are the portable check** - and theirs
matched this patch's pre-image exactly on all five existing files (`2a5ca44`, `741a9eb`, `fd6ff45`,
`d6fda7a`, `f443e81`), which is why it applied cleanly. This is the same class of error as the
withdrawn `dc288c0` ancestry check: publishing a value from my reconstruction as though it were a
property of theirs.

**Patch-file integrity after a chat copy-paste.** The owner's saved copy measured 20,454 B with
normalised sha256 `678f8d1c98084dcdb08725c8c38b64d6c3111253f37e953dabd04099fc224746`, not the sealed
20,067 B / `1857cc10...`. Which 4 bytes were lost could **not** be determined: stripping the patch's
19 blank context lines predicts 20,439 B, and Windows-1252 encoding of its 21 em dashes predicts
20,416 B. Neither fits, so no explanation was published. Measured instead: a copy with all 19 blank
context lines stripped still applies via `git am` and produces all six blobs byte-exact, so the loss
was immaterial. A trailing-whitespace-insensitive fingerprint (expected
`b17d8bc88dcc3b393169564b607a67645837600a5f557b805c21d3a5fb49b545`) is in `RUNBOOK.md` §1, but the
committed blob hashes remain the only authoritative check, since they are measured on the result and
not on the patch text.

**A third published instruction was wrong, and it was outage-grade.** This runbook told the owner
to run `supabase functions deploy push-send`. The correct command in this repository is
`supabase functions deploy push-send --no-verify-jwt`, as `config/README.md` requires and as
`TRANSFER-NOTES.md` uses in all five of its deploy instructions. There is no
`supabase/config.toml`, so the setting is not reproducible from source and the CLI default (**on**)
applies: deploying without the flag re-enables platform JWT verification, and the pg_cron call —
which carries `x-cron-token` and no `Authorization` header — is then rejected before the function
runs. Push would have died silently, repeating the 2026-10-11→2026-12-04 outage whose `401`s are
still visible as `net._http_response` ids 147-151. It was caught only because the CLI was not
installed on the owner's machine, so the command never ran.

Scope of the error: **no `review/` document is tracked in the owner's repository** —
`git ls-tree -r` at the sealed tip shows zero files under `review/charter-a-phase2/` and none of
the 27 manifest paths is a `review/` path. Every copy of the bad command was sandbox-only, so it
never entered their git history. All five copies are corrected here.

**Still untriaged:** `npm ci` on the owner's machine reports 5 vulnerabilities
(2 moderate, 2 high, 1 critical). Never part of any charter, never inspected.
Resolving it changes `package-lock.json`, a tracked file, which would invalidate
every manifest in this folder - so it needs an owner decision, not a silent bump.
