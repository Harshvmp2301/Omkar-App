# Am I on the latest code? — step-by-step

Written for the owner, on Windows, after Charter A and Charter B have been pushed
to GitHub. Answers one question: **is the tree I am about to hand-tune the latest
authorised code, or do I need to pull again?**

Everything here is read-only until Step 5. Nothing needs me and nothing needs
network access beyond your own GitHub.

---

## The short answer first

If you pushed Charter A and Charter B, you are almost certainly already on the
latest content — but "almost certainly" is not a check, so run one.

Worth knowing: **the consolidated patch and the earlier Phase 2 seal land on the
same bytes.** The Phase 2 seal (`748623ead93db530…`) was cut from the same tree,
so applying Charter B + that seal produces exactly the same 26 files as applying
`omkar-consolidated-dc288c0.patch` (`9017dedc771e2fd8…`). Only the commit
*history* differs — 11 batch commits versus however you committed it. So the
check below is by file content, and it does not care which route you took.

---

## Step 1 — make sure your clone is what GitHub has

```powershell
cd C:\path\to\Omkar-App
git fetch origin
git status
git log --oneline -1 origin/main
git log --oneline -1 HEAD
```

If those last two differ, your local copy is not what you pushed:

```powershell
git pull --ff-only
```

`--ff-only` matters: it refuses to create a merge commit, so it cannot silently
tangle two lines of work. If it refuses, stop and tell me what it said rather
than forcing it.

## Step 2 — the 30-second marker check

Needs no files from me. Each line prints a count of **matching lines**; the
expected value is in the comment, and every one was measured on the delivered
tree rather than guessed. Any different number means that piece is missing or
has been edited.

```powershell
# --- Charter A Phase 2 ---
(Select-String -Path vercel.json -Pattern "frame-ancestors").Count            # 1  CSP phase
(Select-String -Path .github\workflows\ci.yml -Pattern "core.autocrlf").Count # 1  CI/CD phase
(Select-String -Path .github\workflows\deploy-vercel.yml -Pattern "Service worker syntax").Count  # 1

# --- authorised deferred defects ---
(Select-String -Path supabase\functions\push-send\index.ts -Pattern "feedErrors").Count  # 3  defect 2
(Select-String -Path config\README.md -Pattern "Reading the token back").Count           # 1  defect 9
(Select-String -Path .gitignore -Pattern "superseded/").Count                            # 2  defect 11
(Select-String -Path src\utils\push-text.js -Pattern "New post:").Count                  # 1  defect 12

# --- Charter B ---
(Select-String -Path public\sw.js -Pattern "safeDestination").Count            # 2  B1
(Select-String -Path public\sw.js -Pattern "pruneCache").Count                 # 4  B6
(Select-String -Path src\styles.css -Pattern "pan-y pinch-zoom").Count         # 1   B7
(Select-String -Path public\manifest.webmanifest -Pattern "220x220").Count     # 1   B5

# --- the four new Phase 2 test files must exist ---
Get-ChildItem tests\csp-coverage.test.js, tests\ci-workflow.test.js, `
              tests\repo-hygiene.test.js, tests\deferred-defects.test.js | `
              Select-Object Name, Length
```

Expected sizes for those four: `11582`, `9343`, `11620`, `12728` bytes.

## Step 3 — the certain check: all 27 files by hash

Step 2 proves the landmarks exist. This proves **every byte** of all 27 changed
files is right. (26 from the consolidated patch, plus the portability guard added
by the Windows test fix — see `WINDOWS-TEST-FIX.md`.) Use `verify-latest.ps1` in this folder:

```powershell
powershell -ExecutionPolicy Bypass -File review\CONSOLIDATED\verify-latest.ps1
```

or, if you would rather not save a script, the equivalent by hand for any single
file — compare against `EXPECTED-BLOBS.txt` in this folder:

```powershell
git rev-parse HEAD:src/utils/push-text.js
# latest = 13fa102c9cda1f35742a2f547d8411fbce110d22
```

The script reports four separate things, because they are four different
questions:

| Line | Meaning |
|---|---|
| `match=26 drift=0 missing=0` | your committed content **is** the latest |
| `DRIFT <path>` with have/want | that file differs — send me the list |
| `MISSING <path>` | that file is not committed at all |
| `UNCOMMITTED <path>` | you have local edits not yet committed |
| `REMOTE: in sync / differ` | whether your branch matches GitHub |

**Why it hashes git blobs and not the files on disk:** if your checkout has
`core.autocrlf=true`, every text file on disk carries CRLF, so a plain
`Get-FileHash` would report drift on all 26 files and tell you nothing.
`git rev-parse HEAD:<path>` returns the normalised blob, which is the same on
Windows and Linux.

The script was tested in both directions before being handed over: it reports
`match=26` on the real consolidated tree, and reports
`DRIFT … have 1a7f55f7acdd want 13fa102c9cda` when one file is hand-edited.

## Step 4 — confirm it actually runs

Hashes prove identity; this proves the tree is healthy on your machine.

```powershell
npm ci
npx vitest run                                        # expect 69 files / 1056 tests
                                                      #   (68 / 1046 before the Windows fix patch;
                                                      #    on Windows that patch is REQUIRED to get here)
npx vitest run --config tests/dom/vitest.config.js    # expect 12 files / 123 tests
npx eslint .                                          # expect 0 problems
node --check public/sw.js                             # expect no output
npx vite build                                        # expect "built in"
```

Built chunk names to expect: `index-C8KZrKTM.js`, `dist-DvjAMUvs.js`,
`AdminApp-BLfBWaSh.js`, `index-D0z-mgbS.css`. If those hashes differ, your
input files differ — go back to Step 3.

## Step 5 — only now, hand-tune

See the cautions below first.

---

## Before you hand-tune: what the tests will fight you on

There are 1,046 node tests and 123 DOM tests, and many of them pin **exact
text**. That is deliberate — it is how nine separate defects got caught — but it
means an innocent-looking edit can fail the suite. The ones most likely to bite:

1. **Editing any inline `<script>` in `index.html` breaks the CSP.**
   `vercel.json` carries four `sha256-` hashes, one per inline script. Change a
   single character of any of them and the browser refuses to run the script.
   `tests/round79-csp-seo.test.jsx` recomputes all four and will fail, which is
   the guardrail — but you then have to put the new hashes into `vercel.json`.
   There are 5 inline `<script>` bodies and only 4 are executable; line 166 is
   `application/ld+json` and must **not** be hashed.

2. **`src/data/content.js` has bilingual parity.** English and Kannada must have
   the same key set (`tests/i18n-parity.test.js`). Adding an English string
   without its Kannada twin fails the suite.

3. **Notification wording is pinned across two files.**
   `feedPush("video", …)` must keep matching `translations.*.remindVideo` in
   `content.js`. If you retune the in-tab strip wording, retune the push wording
   to match, or `tests/push-text.test.js` fails.

4. **`src/utils/supabase.js` must keep matching `/fetch\(/` and must never
   mention `@supabase/supabase-js`** — `tests/admin-guards.test.js:51-56`
   asserts both.

5. **`public/sw.js` is copied into `dist/` verbatim and never parsed by the
   build.** A syntax error passes lint and build and ships as a worker that
   silently never registers. Always run `node --check public/sw.js` after
   editing it.

6. **Do not widen `api/gallery-sync.js`'s image-host allow-list without also
   widening `img-src` in `vercel.json`.** `tests/csp-coverage.test.js` derives
   the required hosts from that allow-list on purpose, so the two cannot drift.

After any tuning: re-run Step 4. If a test fails, read the test name before
changing the test — in this repository a failing test has usually found
something real, and nine rounds of edits have been invalidated by editing the
implementation first and the test second.

## If something does not match

Send me the `DRIFT` / `MISSING` lines and, if you have them, the outputs of:

```powershell
git log --oneline -12
git status --porcelain
```

I will cut a fix-up patch against whatever your HEAD actually is. I cannot reach
GitHub from this sandbox, so I cannot look at your repository myself — the check
has to run on your machine.

## Files in this folder

| File | What it is |
|---|---|
| `omkar-consolidated-dc288c0.patch` | the one consolidated patch, 251,169 B, sha256 `9017dedc…` |
| `verify-latest.ps1` | Windows checker for all 27 files |
| `verify-latest.sh` | the same for bash |
| `EXPECTED-BLOBS.txt` | the 27 git blob hashes, for checking by hand — **the portable manifest** |
| `EXPECTED-HASHES.txt` | working-file sha256 + byte sizes, **LF only — do NOT use on Windows** (see the warning at the top of that file) |
| `omkar-winfix-tests-be3ca31.patch` | the Windows test-portability fix, 20,067 B, sha256 `1857cc10…` — apply this if `npx vitest run` fails on Windows |
| `WINDOWS-TEST-FIX.md` | what failed on Windows, why, and exactly what to run |
| `superseded/pre-winfix/` | the five documents as they were before the fix, kept as the record |
| `INDEX.md` | the full delivery record: commits, manifest, replays, gates |
