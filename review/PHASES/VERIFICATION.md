# Task 11 — four-phase delivery: verification record

Generated 2026-12-06 from a clean base of `b56eb78` (the content of the owner's
`5f552ff`), branch `phases` in the sandbox. Every number below is copied from
command output, not summarised.

## The artifacts

| file | bytes | lines | files touched | sha256 |
|---|---|---|---|---|
| `phase1.patch` | 56,660 | 1,202 | 9 | `699afd423f952f4034b34d2f916df4007a75a3016841defa3d4cfcefa6455887` |
| `phase2.patch` | 42,085 | 738 | 6 | `48ec4db6c987213e60b0cc230ec8ef7a564d57d361d2bf5a4056f04b322ed456` |
| `phase3.patch` | 107,390 | 1,969 | 8 | `2a22fbc2dd12b60d2275a668a5426aafb059596ad4a26588fb625f29cb870d13` |
| `phase4.patch` | 164,781 | 3,292 | 15 | `cfe01e814553caed9098a4e2a554de9bea6873e8b8f313b0d7e2871cb4b9a6ae` |
| `omkar-fixes.patch` | 328,564 | 6,488 | 33 | `a86978eba8993fd4441b08e4b33b3a0c9f1b7a173440353023ddc40d71d32e05` |

All five contain **zero CR bytes** — pure LF, so no patch can introduce a
line-ending-only change.

Generated with `git format-patch -o … b56eb78..HEAD` (phases) and
`git diff --binary b56eb78 HEAD` (combined). `git add --renormalize` was never
run.

## The commits

```
bd2f503 phase 4: repository hygiene — artifacts out, line endings stated, drift fixed
c655833 phase 3: server-side rate limit on public.messages (migration 0005)
940b8c0 phase 2: gate the arena preview path, pin the deploy CLI, tighten the CSP
0a10b83 phase 1: harden api/gallery-sync.js — bearer-only, guarded prunes, time budget
b56eb78 build: make Vercel build from the lockfile, on the Node CI uses   <-- base
```

Resulting tree, identical by every route below:
`294eb324e254384097328025c15b840367b76171`

## Route A — `git apply --check` then `git apply`, each patch in order

Fresh clone of the base, `git checkout b56eb78`, 196 tracked files.

```
  phase1.patch  --check: CLEAN   apply: OK
  phase2.patch  --check: CLEAN   apply: OK
  phase3.patch  --check: CLEAN   apply: OK
  phase4.patch  --check: CLEAN   apply: OK

  route A resulting tree: 294eb324e254384097328025c15b840367b76171
  => IDENTICAL: the four patches reproduce the verified tree byte for byte
```

## Route B — `git am`, then the full gate sequence

Second fresh clone at `b56eb78`.

```
  git am phase1.patch: OK  -> b5c8e67  phase 1: harden api/gallery-sync.js — bearer
  git am phase2.patch: OK  -> e7959dd  phase 2: gate the arena preview path, pin the
  git am phase3.patch: OK  -> 5562b1a  phase 3: server-side rate limit on public.mess
  git am phase4.patch: OK  -> a34a6d7  phase 4: repository hygiene — artifacts out,
  route B tree: 294eb324e254384097328025c15b840367b76171
```

```
=== npm ci ===
found 0 vulnerabilities

=== npm run lint ===
> eslint .
  lint exit=0            (no output — zero problems)

=== npm test ===
 Test Files  72 passed (72)
      Tests  1180 passed (1180)
   Duration  12.64s
 Test Files  12 passed (12)
      Tests  128 passed (128)
   Duration  13.77s

=== npm run build ===
dist/index.html                     9.11 kB │ gzip:   3.34 kB
dist/assets/index-D0z-mgbS.css     60.48 kB │ gzip:  12.28 kB
dist/assets/AdminApp-CQbLNRVY.js   24.12 kB │ gzip:   7.77 kB
dist/assets/dist-BksVCYse.js      214.03 kB │ gzip:  54.98 kB
dist/assets/index-DUmwB2aN.js     334.12 kB │ gzip: 104.53 kB
✓ built in 443ms
```

The four asset names and sizes are **the same as the owner's last verified
production build**, so all four phases leave the browser-facing bundle
byte-identical.

## Route C — the combined patch

Third fresh clone at `b56eb78`.

```
  git apply --check: CLEAN
  route C tree: 294eb324e254384097328025c15b840367b76171
```

## Route D — a genuinely CRLF working tree (the owner's actual environment)

`git clone -c core.autocrlf=true`, then `git checkout b56eb78`:

```
  REAL CRLF tree: 103 of 103 tracked text files carry CR

  phase1: OK -> 60966da
  phase2: OK -> 27f35ff
  phase3: OK -> fac472c
  phase4: OK -> 45fcdef

  resulting tree: 294eb324e254384097328025c15b840367b76171
  expected tree : 294eb324e254384097328025c15b840367b76171

 Test Files  72 passed (72)
      Tests  1180 passed (1180)
 Test Files  12 passed (12)
      Tests  128 passed (128)
```

Four patches applied with `git am` to a CRLF tree produced the **same tree hash**
as the LF routes. That is the proof that no patch contains a line-ending-only
change: had one done so, the CRLF route's blobs would differ and the hashes would
not match.

Note for the owner: setting `core.autocrlf true` *after* a checkout does NOT
re-smudge the working tree. `git checkout -- .` leaves already-up-to-date files
alone, so a tree converted that way is still LF and proves nothing. Route D was
redone with `-c core.autocrlf=true` on the clone itself for that reason.

## Route E — the forced-CRLF CI gate step, executed verbatim

The `run:` block of the new ci.yml step was extracted from the parsed YAML and
executed in a fresh clone:

```
tracked text files now carrying CR: 155
> eslint .                                    (silent)
 Test Files  72 passed (72)
      Tests  1180 passed (1180)
 Test Files  12 passed (12)
      Tests  128 passed (128)
dist/assets/index-D0z-mgbS.css     60.48 kB
dist/assets/AdminApp-CQbLNRVY.js   24.12 kB
dist/assets/dist-BksVCYse.js      214.03 kB
dist/assets/index-DUmwB2aN.js     334.12 kB
✓ built in 433ms
  step exit=0
```

## Mutation testing

Every fix has a test that fails when the fix is reverted. 27 mutations were run;
all 27 were caught.

| # | mutation | tests that failed |
|---|---|---|
| 1 | new gallery-sync suite run against the OLD file | 21 of 23 (2 need the new export) |
| 2 | query-string door re-opened (`req.query.secret` fallback) | 2 |
| 3 | prune ratio guard deleted (`if (false)`) | 2 |
| 4 | `googleapis.com` put back into `script-src` | 4 |
| 5 | `Permissions-Policy` header deleted | 6 |
| 6 | `Permissions-Policy` written as `camera=(self)` | 1 |
| 7 | Vercel CLI unpinned back to `@latest` | 2 |
| 8 | `needs.arena-verify.result == 'success'` removed from deploy's `if` | 1 |
| 9 | `RAISE` positional argument removed (the bug caught pre-delivery) | 1 |
| 10 | `>= v_limit` → `> v_limit` (off-by-one) | 2 |
| 11 | `errcode` → standard `23514` | 2 |
| 12 | `FORCE ROW LEVEL SECURITY` added | 1 |
| 13 | `pg_temp` dropped from `search_path` | 1 |
| 14 | raw `v_ip` stored instead of `v_hash` | 1 |
| 15 | a fail-open exit removed | 1 |
| 16 | `missing_ok` flag removed from `current_setting` | 1 |
| 17 | `grant select` to anon added | 1 |
| 18 | trigger made `AFTER` / `FOR EACH STATEMENT` | 1 |
| 19 | `submitForm`'s EITHER → AND | 3 |
| 20 | ContactView's mailto fallback removed | 3 |
| 21 | migration 0005 deleted entirely | suite cannot collect |
| 22 | archive negation removed from `.gitignore` | 2 |
| 23 | negation moved above `*.patch` (a no-op that looks correct) | 1 |
| 24 | `patches/` added to `.gitignore` | 4 |
| 25 | `eol=lf` dropped from `* text=auto eol=lf` | 1 |
| 26 | `*.webp binary` dropped / SVG marked binary / renormalisation commands deleted | 1 each |
| 27 | forced-CRLF step deleted, its non-vacuity line deleted, original gate deleted, `*.png` added to its list | 4 / 1 / 2 / 1 |

Mutations 16 and 26 initially reported a **false pass** because the mutation
harness's anchor string appeared more than once in the file and the edit never
applied. Both were re-run with unique anchors and both were then caught. Recorded
because a mutation test that silently does nothing is worse than no mutation test.

## What could NOT be verified here

1. **Migration 0005 was never executed.** There is no Postgres in this
   environment. The 51 tests in `tests/migration-0005.test.js` reason about the
   SQL (comment-stripped, so prose satisfies nothing) but cannot prove it runs.
2. **The real PostgREST error envelope is modelled, not observed.** The client
   tests use `{code, details, hint, message}` with HTTP 400 for an unmapped
   SQLSTATE. If Supabase maps `OMKRL` differently, `reason` would be a different
   `http-<status>` — the fallback still fires, but the test's expected string
   would need updating.
3. **`vercel@66.6.0` was not run against the project.** The version and its
   2026-11-20 publish date come from `npm view vercel time --json`; no deployment
   was attempted.
4. **No workflow actually ran.** `ci.yml` and `deploy-vercel.yml` are validated by
   parsing and by tests, not by a GitHub Actions run. The `arena-verify` job has
   never executed.
5. **Headers were not observed over HTTP.** The CSP and `Permissions-Policy`
   changes are in `vercel.json`; whether Vercel serves them needs a deployed
   request.
6. **`git am` was not tested against a UTF-8-BOM copy of the patches.** A BOM
   breaks `git am`; `git apply --ignore-whitespace` reproduces the tree anyway.
   Save anything pasted from chat as UTF-8 **without** BOM.
