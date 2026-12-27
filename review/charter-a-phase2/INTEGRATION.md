# Integration record — sandbox/authoritative divergence resolved

**Status: implementation complete, NOT delivered.** No commit, no push, no
merge, no deployment has been made. This file exists so the owner can integrate
without guessing, and so the divergence is resolved on the record rather than
left as a caveat.

---

## 1. The divergence, and why it existed

This sandbox has a git HEAD that is **not** the repository the owner works in.

| | sandbox HEAD `3cb88e5` | authoritative parent `dc288c0` |
|---|---|---|
| tracked files | 46 | 186 |
| `vercel.json` | 888 B (an older, smaller policy) | 2,913 B |
| `.github/workflows/ci.yml` | **absent** | present, 452 B |
| `src/utils/supabase.js` | **absent** | present |
| `package-lock.json` | untracked | tracked |
| `eslint.config.js`, `vitest.config.js` | untracked | tracked |

Consequences that shaped all of this work, and that remain true:

- `git diff HEAD` and `git status --porcelain` are **noise** here — they report
  229 untracked files that are in fact ordinary parts of the real repository.
- `git show HEAD:<path>` is **unsafe**. It already truncated a live
  `src/utils/supabase.js` to 0 bytes once during Charter A Phase 1, because the
  path does not exist at HEAD. It is not used anywhere in this delivery.
- Every diff in this package was therefore taken against a **snapshot of the
  live file captured before the phase began**, held in `/tmp`, never against HEAD.

## 2. The resolution

The authoritative parent was identified as `/tmp/P1FIX3` @ **`dc288c0`**
("Phase 1 correction 3"), which tracks exactly **186 files** — matching the
owner's repository — and already contains Charter A Phase 1 and all three of its
corrections.

Two independent confirmations that it is the right parent:

1. **My baselines are byte-identical to it.** `cmp` of the pre-phase snapshots
   against that tree:
   - `/tmp/A2CSPBASE/vercel.json` == `vercel.json` @ dc288c0 — identical
   - `/tmp/A2CIBASE/.github/workflows/ci.yml` == same — identical (452 B)
   - `/tmp/A2CIBASE/.github/workflows/deploy-vercel.yml` == same — identical
2. **Every remaining difference is attributable.** Comparing all 186 tracked
   files, live against dc288c0: **15 differ**, and all 15 are authorised work —
   11 Charter B files, 3 Phase 2 files, and the delivery chip. Nothing is
   unexplained. **0 files tracked there are absent live.**

That is the divergence resolved: content-wise there is none. The only
disagreement is in the git *index*, and the index here is the stale one.

Note the earlier clone `/tmp/OWNERTREE` @ `33e8940` differs on 18 files — the 3
extra being `config/README.md`, `supabase/migrations/0004_push_and_hardening.sql`
and `tests/migration-0004.test.js`. Those 3 are exactly Charter A Phase 1, so
that clone **predates the owner applying Phase 1** and must not be used as the
integration parent.

## 3. What to integrate

### A. Modified tracked files (15)

| File | Phase | sha256-12 |
|---|---|---|
| `public/sw.js` | Charter B (B1,B2,B3,B6) | `bec30c325b10` |
| `supabase/functions/push-send/index.ts` | Charter B (B1) | `59a72bb0e9d8` |
| `tests/round82-sw-caching.test.js` | Charter B (B2,B3,B6) | `84492d73d3c6` |
| `src/data/content.js` | Charter B (B4) | `f65c3284c767` |
| `src/utils/push.js` | Charter B (B4) | `92770c427406` |
| `src/components/NotifyPanel.jsx` | Charter B (B4) | `7a3577e885ce` |
| `src/admin/views/PushAdmin.jsx` | Charter B (B4) | `46bd3c7b1106` |
| `public/manifest.webmanifest` | Charter B (B5) | `02f587596d50` |
| `src/components/Header.jsx` | Charter B (B7) | `8693bcd30f07` |
| `src/styles.css` | Charter B (B7) | `ede559439927` |
| `tests/round82-safari.test.js` | Charter B (B7) | `978be149bcd8` |
| `vercel.json` | **Phase 2 CSP** | `ed9401cf3dc6` |
| `.github/workflows/ci.yml` | **Phase 2 CI/CD** | `0baa58b0bda6` |
| `.github/workflows/deploy-vercel.yml` | **Phase 2 CI/CD** | `53b11d36b102` |
| `omkar-ux-redesign.patch` | delivery chip — see §5 | `e719286ae834` |

Diffs: Charter B in `review/charter-b/B1/`…`B7/` (21 files, batch boundaries
preserved, multi-batch files ordered so they reconstruct byte-for-byte —
proven). Phase 2 in `review/charter-a-phase2/{CSP,CICD}/`.

### B. New files to add (8)

| File | Phase | sha256-12 |
|---|---|---|
| `tests/notification-navigation.test.js` | B1 | `96538563f8d4` |
| `tests/push-client-recovery.test.js` | B4 | `26e668f71a67` |
| `tests/dom/notify-panel-recovery.test.jsx` | B4 | `8771c57e7411` |
| `tests/manifest-icons.test.js` | B5 | `4f738df1e70b` |
| `tests/dom/drawer-scroll-lock.test.jsx` | B7 | `b75959be23be` |
| `tests/csp-coverage.test.js` | Phase 2 CSP | `eea130d45fbe` |
| `tests/ci-workflow.test.js` | Phase 2 CI/CD | `cf41ba894593` |
| `tests/repo-hygiene.test.js` | Phase 2 hygiene | `48589a4e886b` |

### C. Moved files (19) — **no git action required**, and this was measured, not assumed

`public/omkar-round39.patch` … `public/omkar-round57.patch` → `patches/archive/`
(5,115,733 B total).

I first wrote this section as a `git rm --cached` instruction. That was wrong,
and measuring settled it: `git -C <dc288c0> ls-files 'public/*.patch'` returns
**nothing**. Those nineteen files were never tracked in the authoritative
repository — they existed only in the sandbox working tree, where Vite still
copied them into `dist/` and Vercel still served them. So:

- There is nothing to untrack. A `git rm --cached` on those paths would fail.
- The deploy-weight saving is real and needs no commit: it comes from the files
  no longer being in `public/` when the build runs.
- Adding `patches/archive/` to the repository is **optional**. It is 5.1 MB of
  history the owner may want; `.gitignore` deliberately does not ignore it, so
  `git add patches/archive/` works if wanted. This package does not add it.

For completeness, the two patch files that *are* tracked in `dc288c0` are
`omkar-round78-gate-rev4.patch` and `omkar-ux-redesign.patch`, both at the root
and neither deployed — that is deferred defect 10's pair, which the owner
declined.

Nothing was deleted: all nineteen are recoverable from `patches/archive/`, whose
sha256 is recorded in
`review/charter-a-phase2/HYGIENE/01-patch-archive-move.MANIFEST.txt`.

### D. Do NOT add (55 files)

Scratch and superseded history that is untracked here and should stay that way:
`superseded/` (41 files, 6.2 MB), `r70work/` (3), `diagnostics/` (1), `tools/`
(3), `scripts/` (2), and 12 historical `omkar-round*.patch` files at the
repository root (5.0 MB, one of which — `omkar-round43.patch` — is 4.1 MB).

None of these is ignored by `.gitignore`, so **`git add -A` or `git add .` would
commit roughly 11 MB of dead artifacts.** That is the standing reason this
engagement never uses `git add -A`; §6 lists the explicit-path commands instead.

Whether they should gain ignore rules is an owner decision, recorded as item 11
in `DEFERRED-DEFECTS-SELECTION.md` — not implemented here, because an ignore
rule on a path the owner's repository *already tracks* silently hides future
changes to it from `git status`.

### E. Already correct in the authoritative parent — no action

`package-lock.json`, `eslint.config.js`, `vitest.config.js`, `index.html`,
`package.json`, `api/**`, `config/**`, `supabase/migrations/**` are tracked and
byte-identical to live. `TRANSFER-NOTES.md`, `AUDIT-2026-10-16.md` and
`RESTORE.sh` are live runbooks; `TRANSFER-NOTES.md` is preserved by standing
instruction and was not modified by Charter B or Phase 2.

## 4. Suggested integration order

Each phase is independently revertible, and the order below means a failure at
any step leaves a coherent tree:

1. Charter B (B1–B7) — diffs already delivered and integrity-proven.
2. Phase 2 CSP — `vercel.json` + `tests/csp-coverage.test.js`.
3. Phase 2 CI/CD — both workflows + `tests/ci-workflow.test.js`.
4. Phase 2 hygiene — the patch move + `tests/repo-hygiene.test.js`.

Steps 2–4 touch no file that Charter B touches except `vercel.json`, which
Charter B explicitly left alone (recorded in the Charter B report). So 2–4 can
also be applied without 1 if the owner wants Phase 2 alone.

After each step: `npm ci`, then the gates in §6.

## 5. One thing to decide before integrating

`omkar-ux-redesign.patch` is tracked by the owner and currently holds
**Charter A Phase 1's** seal (`e719286ae834`, 51,442 B) — the last authorised
seal. Charter B and Phase 2 were delivered as **diffs in `review/`, not as a
sealed patch**, because neither message authorised a seal, and a re-seal on an
already-applied round is forbidden by standing instruction.

So the dev-only download chip injected by `vite.config.js` points at a patch
that does not contain this work. That is expected, not a defect — but it means
the owner cannot fetch Charter B or Phase 2 through the chip. If a sealed patch
is wanted for either, say so and it will be produced as a **new** commit-shaped
patch against `dc288c0`, never an `--amend` of the Phase 1 one.

## 6. Gates to re-run after integrating (all green in this sandbox)

```sh
npm ci
npx vitest run                                              # 67 files / 1020 tests
npx vitest run --config tests/dom/vitest.config.js          # 12 files / 123 tests
npx eslint .                                                # 0 problems
node --check public/sw.js                                   # 0
npx vite build                                              # OK
```

Expected built chunk hashes, which should not change if the tree is identical:
`index-C8KZrKTM.js` 334.26 kB, `dist-DvjAMUvs.js` 214.18 kB,
`AdminApp-BLfBWaSh.js` 24.12 kB, `index-D0z-mgbS.css` 60.48 kB.

On a Windows checkout, add the CRLF path that `ci.yml` now gates:
`git config core.autocrlf true && git checkout -- . && npm test`. That
combination was measured green in this sandbox across a 161-file CRLF conversion.

## 7. What cannot be verified from here

No GitHub reachability, no browser, no iOS device, no deployed request. So:
header delivery and browser enforcement of the new CSP, workflow execution and
branch-protection settings, the production `404` on the moved patch paths
(a prior observation in `AUDIT-2026-10-16.md`, not re-checked), and every
browser / iOS / notification-delivery / cache / permission check. These are
outstanding and are **not** claimed as passed anywhere in this package.
