# Charter A Phase 2 — consolidated record

Branch `arena/01a0ec2c-omkar-app`. **Nothing committed to it, nothing pushed,
nothing merged, nothing deployed.** Deliverable is a sealed patch (§7) plus the
diffs in this folder.

Four independently reviewable phases, in the order the owner specified —
CSP → CI/CD → repository hygiene → the four individually authorised deferred
defects. Charter B Phase 1 sits beside this in `review/charter-b/` and is
byte-for-byte unchanged by any of it (all 16 blobs re-verified at the end).

## 1. What is in this folder

| Phase | Artifact | Lines |
|---|---|---|
| CSP | `CSP/01-vercel-json.diff` | 11 |
| CSP | `CSP/02-tests-csp-coverage-test.NEW.diff` (new file) | 217 |
| CI/CD | `CICD/01-ci-yml.diff` | 86 |
| CI/CD | `CICD/02-deploy-vercel-yml.diff` | 44 |
| CI/CD | `CICD/03-tests-ci-workflow-test.NEW.diff` (new file) | 208 |
| Hygiene | `HYGIENE/01-patch-archive-move.MANIFEST.txt` (file moves, not a text diff) | 27 |
| Hygiene | `HYGIENE/02-tests-repo-hygiene-test.NEW.diff` (new file) | 159 |
| Deferred 2 | `DEFERRED/01-item2-push-send-index-ts.diff` | 69 |
| Deferred 12 | `DEFERRED/02-item12-push-text-js.diff` | 44 |
| Deferred 9 | `DEFERRED/03-item9-config-README-md.diff` | 97 |
| Deferred 11 | `DEFERRED/04-item11-gitignore.diff` | 23 |
| Deferred 11 | `DEFERRED/05-item11-and-portability-repo-hygiene-test.diff` | 114 |
| Deferred (tests) | `DEFERRED/06-tests-deferred-defects-test.NEW.diff` (new file) | 270 |
| Portability | `DEFERRED/07-portability-csp-coverage-test.diff` | 30 |
| Seal | `charter-a-phase2.patch` | — |
| Records | `INDEX.md`, `INTEGRATION.md`, `DEFERRED-DEFECTS-SELECTION.md` | — |

The `CSP/` and `HYGIENE/` diffs are the files **as delivered in their own
phase**; the later portability changes appear separately as `DEFERRED/05` and
`DEFERRED/07` rather than being folded back in, so each phase stays separately
identifiable. Both were reconstructed from their phase diffs and verified
byte-exact against the hash announced at the time (`eea130d45fbe` for
`csp-coverage.test.js`, `48589a4e886b` for `repo-hygiene.test.js`) before being
used as diff baselines.

Baselines, snapshotted before each phase began: `/tmp/A2CSPBASE/vercel.json`,
`/tmp/A2CIBASE/.github/workflows/{ci,deploy-vercel}.yml`, `/tmp/A2DEFBASE/` for
the deferred phase. Every modified-file diff was checked to **reverse cleanly
onto its own baseline**, which is what proves a diff is complete rather than
merely plausible.

## 2. Files touched, with blob hashes

| File | Phase | blob sha-12 | Bytes |
|---|---|---|---|
| `vercel.json` | CSP | `08f1c80491a5` | 3,169 |
| `.github/workflows/ci.yml` | CI/CD | `b17d7e2bf4f3` | 3,861 |
| `.github/workflows/deploy-vercel.yml` | CI/CD | `d9f263fc3764` | 13,083 |
| `tests/csp-coverage.test.js` | CSP + portability | `741a9ebe3c54` | 11,582 |
| `tests/ci-workflow.test.js` | CI/CD | `2a5ca44dd83f` | 9,343 |
| `tests/repo-hygiene.test.js` | Hygiene + item 11 + portability | `f443e8111816` | 11,620 |
| `supabase/functions/push-send/index.ts` | item 2 (on top of B1) | `6b7012845ddd` | 15,904 |
| `src/utils/push-text.js` | item 12 | `13fa102c9cda` | 4,494 |
| `config/README.md` | items 9 + 2 doc | `0c88e5affc72` | 19,931 |
| `.gitignore` | item 11 | `e5fd10cbf8de` | 1,879 |
| `tests/deferred-defects.test.js` | items 2, 9, 12 | `fd6ff45899da` | 12,728 |

Also moved, not edited: `public/omkar-round39.patch` … `public/omkar-round57.patch`
(19 files, 5,115,733 B) → `patches/archive/`. `public/` 7.1 MB → 2.2 MB;
`dist/` 7.7 MB → 2.8 MB.

Untouched throughout: `index.html`, `package.json`, `vite.config.js`, `src/**`
except `push-text.js`, `public/sw.js`, `public/manifest.webmanifest`, `api/**`,
`supabase/migrations/**`, and every Charter B file except `index.ts`.

## 3. Gates — final, and re-run inside a fresh checkout of the seal

| Gate | Live tree | Fresh `git am` checkout |
|---|---|---|
| `npx vitest run` (node) | **68 files / 1,046 tests** | **68 / 1,046** |
| `npx vitest run --config tests/dom/vitest.config.js --sequence.shuffle` | **12 / 123** | **12 / 123** |
| `npx eslint .` | **0 problems** | **0** |
| `node --check public/sw.js` | **0** | **0** |
| `npx vite build` | **OK** | **OK** |
| `vercel.json` valid JSON, both workflows valid YAML | **OK** | **OK** |

Built chunk hashes, identical before and after every phase and in both trees:
`index-C8KZrKTM.js` 334.26 kB, `dist-DvjAMUvs.js` 214.18, `AdminApp-BLfBWaSh.js`
24.12, `index-D0z-mgbS.css` 60.48 — verified by hashing the built files, not by
reading Vite's output. The hygiene file move and items 2/9/11/12 therefore
changed **zero** client-side runtime behaviour; `push-text.js` is not in the
client bundle at all (its only importer is the Deno edge function), which is why
item 12 needs `supabase functions deploy push-send --no-verify-jwt` and not a Vercel deploy.

Test-count progression: node 65/974 pre-Phase-2 → 65/988 (CSP) → 66/1,005
(CI/CD) → 67/1,020 (hygiene) → **68/1,046** (deferred). DOM 12/123 throughout.
Phase 2 added **72 node tests** across 4 new files.

## 4. Mutation totals

| Harness | Scope | Baseline | Result |
|---|---|---|---|
| `/tmp/mutCSP.py` | 6 CSP-adjacent suites | 116/116 | **10/10 CAUGHT** |
| `/tmp/mutCI.py` | 4 CI/CD-adjacent suites | 31/31 | **15/15 CAUGHT** |
| `/tmp/mutHYG.py` | 4 hygiene-adjacent suites | 59/59 | **14 CAUGHT, 1 retired** |
| `/tmp/mutDEF.py` | 5 deferred-adjacent suites | 180/180 | **16/16 CAUGHT** |

All four assert the unmutated baseline first, assert each anchor occurs exactly
once, and sha256-verify every restore.

### Three mutations that failed, and what each taught

**(a) A substring assertion was satisfied by a comment.** Deleting
`config/.env.local` from `.gitignore` passed the suite, because the file's own
comment says "Credentials live in config/.env.local and are never committed". A
mutation that would have re-exposed the owner's real credentials reported as
safe. Fixed by parsing actual ignore rules; all seven entries plus five new
mutations now catch. **Rule adopted: never assert a substring of a whole config
file — assert against parsed structure.**

**(b) An assertion anchored to formatting, not semantics.** The test that
`push_feed_state.last_id` advances only after the inserts matched
`.from("push_feed_state")\n    .update(` — exact newline and indentation — so a
mutation inserting a *one-line* advance before the loop was invisible and the
safety property reported intact while broken. Fixed with a whitespace-tolerant
regex plus a count of one. **Rule adopted: match the statement, never its
layout.**

**(c) `catch` that rethrows looks like a fix.** Included as mutation D2 and
caught; the guard finds every `catch` body by brace matching and requires none
of them to contain `throw`.

One harness crash also mattered: H3 (delete `patches/archive/`) crashed
`restore()` on a directory the mutation had legitimately removed, leaving the
live tree mutated mid-run. Recovered by hand and verified byte-for-byte, then the
harness was hardened with `ignore_errors` / `exist_ok` and a `try/finally` around
every mutation.

### The one retired mutation

**H3, delete `patches/archive/` outright, is now MISSED — deliberately.** The
archive is not tracked upstream, so a fresh checkout legitimately has no archive,
and "absent" cannot be distinguished from "deleted" by a test that must pass in
both worlds. Closing the gap would mean committing 5.1 MB of history, which is
the owner's decision (deferred defect 10), not a test's. The reason is written
into `tests/repo-hygiene.test.js` at the early return so it is not
re-discovered as a surprise. What still holds unconditionally: no patch under
`public/` (H1), and the archive never inside `public/`.

## 5. The portability defect the replay caught

The first seal passed every gate in the live tree and **failed four tests in a
fresh checkout of itself**. Two tests depended on files that are not tracked in
the authoritative repository:

- `tests/csp-coverage.test.js` cross-checked the Supabase project ref against
  `TRANSFER-NOTES.md` — untracked upstream.
- `tests/repo-hygiene.test.js` required `patches/archive/` to exist with 19
  files — the move was a working-tree fix, and the directory is untracked.

A test that only passes in the sandbox that produced it is not a test of the
repository. Fixed by cross-checking two **tracked** sources instead
(`tests/round45-csp-ga.test.js` pins the connect-src prefix verbatim;
`tests/migration-0004.test.js` names the project it was written against) and by
making the archive assertions conditional while keeping the real invariant
unconditional. Verified by re-replaying and re-running the gates in a checkout
confirmed to lack `TRANSFER-NOTES.md`, `patches/archive/` and
`AUDIT-2026-10-16.md`. **This is why the replay step exists.**

Also verified while testing the delivery chip: the plugin's allow-list refuses
traversal. Four attempts sent verbatim with `--path-as-is` — including
percent-encoded `%2e%2e%2f` — all return `404 not here`. (The first probe looked
alarming only because `curl` normalises `..` before sending, so those requests
never reached the plugin and Vite's SPA fallback answered `200 text/html`.)

## 6. What Phase 2 cannot prove

No browser here enforces `vercel.json`, no workflow was executed, no deployed
request was made. Outstanding: header *delivery* and engine acceptance of
`frame-ancestors` (needs one real production request); GitHub's expression
evaluation, action availability, and this repository's branch-protection
settings; the `lh4/lh5/lh6` widening end to end (needs a gallery image actually
stored from one of those hosts); the production `404` on the moved patch paths
(a prior observation in `AUDIT-2026-10-16.md`, not re-checked); whether
`supabase functions deploy push-send --no-verify-jwt` succeeds and whether items 2 and 12
behave in production; and — unchanged from earlier phases — every browser, iOS
device, notification-delivery, cache and permission check. None of these is
claimed as passed anywhere in this package.

## 7. The seal

```
path       review/charter-a-phase2/charter-a-phase2.patch
           (identical bytes: omkar-ux-redesign.patch, the dev-server chip)
size       75,188 B
sha256     748623ead93db530f8eec50936b2bf385a2593da6e5c5ecd5dc71fc22a0dcc9a
subject    Charter A Phase 2 — CSP, CI/CD, repository hygiene, and four
           authorised deferred defects
shortstat  11 files changed, 1168 insertions(+), 14 deletions(-)
parent     dc288c0 + Charter B Phase 1 (B1–B7)
```

Chip download verified over HTTP: `200`, `75,188 B`, served bytes
`sha256`-identical to the seal, `Content-Disposition: attachment`, and the chip
is absent from `dist/index.html` (dev-only, `apply: "serve"`). The previous chip
content — Charter A Phase 1's seal, `e719286ae834`, 51,442 B — was preserved to
`superseded/omkar-ux-redesign.phase1-e719286ae834.patch` before being replaced.

**The parent matters.** Deferred defect 2 edits
`supabase/functions/push-send/index.ts`, which Charter B's B1 also edits, so
this patch must be applied **after** Charter B. The seal's parent commit
reconstructs `dc288c0` + Charter B, and all 16 Charter B blobs were verified
byte-identical to Charter B's announced integrity table before it was made
(`sw.js` `bec30c325b10`, `index.ts` `59a72bb0e9d8`, and the rest). Applying
B1's own diff to `dc288c0`'s copy of `index.ts` reproduces `59a72bb0e9d8`
exactly, which independently confirms both the Charter B package and this
baseline.

Replay verification: **3 plain replays + 1 CRLF replay, all TREE MATCH** — each
`git am` clean, and all 11 files byte-identical to the live tree (CR-stripped
for the CRLF case). Gates re-run inside replay 1 and green (§3).

Rollback: revert this one commit. It changes no schema, no deployed secret and
no build configuration beyond `vercel.json`'s header values, each of which is
independently revertible.

## 8. Deferred defects — the owner's decisions

Authorised and implemented: **2** (pollFeed can no longer abort delivery),
**9** (token read-back by fingerprint), **11** (`superseded/` and `r70work/`
ignored), **12** (a blog post is no longer announced as a video).

Declined and untouched: **1, 3, 4, 5, 6, 7, 8, 10.** Their evidence, blast
radius and coupling remain written up in `DEFERRED-DEFECTS-SELECTION.md` so any
of them can be picked up later without re-investigation.

Two caveats the owner should carry forward. Item 12's Kannada wording
(`ಹೊಸ ಲೇಖನ:`) is **new prose with nothing in the app to agree with** — the
in-tab blog strip was retired in round 70 — and wants a native reader before it
is trusted on a subscriber's phone; the same caveat already stands over the
Kannada added in Charter B (B4). And items 2 and 12 are inert until
`supabase functions deploy push-send --no-verify-jwt` runs.
