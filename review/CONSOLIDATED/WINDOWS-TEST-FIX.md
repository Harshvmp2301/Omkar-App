# Windows test-portability fix — what failed, why, and what to run

**Patch:** `omkar-winfix-tests-be3ca31.patch` — 20,067 bytes
**sha256:** `1857cc10f289a45695a22a3c15a1b808baade290fd6105431988c0af46cc2e03`
**Applies to:** your current `HEAD` (`62627a6`), the tip of the consolidated patch
**Commits:** 1 — `be3ca31`
**Files touched:** 6, all under `tests/`. **No implementation code is changed.**

---

## 1. What you saw, and what it meant

Your run on `C:\Users\Dell\Omkar-App-repo` (PowerShell 5.1):

```
Test Files  3 failed | 65 passed (68)
     Tests  1 failed | 1008 passed (1009)
```

Mine on Linux: `68 files / 1046 tests`, all passing. The arithmetic reconciles
exactly, and that is what proves the diagnosis rather than merely suggesting it:

```
1046 (all tests)  −  37 (two suites that never ran)  =  1009  ← your number
                       14 in tests/manifest-icons.test.js
                     +  23 in tests/repo-hygiene.test.js
```

Those two suites reported **zero tests** on your machine — not failures, silence.
That is worse than a failure, because a suite that runs nothing looks like a suite
with nothing to check.

Three defects, two classes. All three are mine. Your code, your build and your
checkout were correct throughout — the build reproduced my chunk hashes exactly
(`index-C8KZrKTM.js` 334.26 kB and the rest), lint was clean, and the DOM tier
passed 12 files / 123 tests.

---

## 2. Class 1 — a filesystem path built from a URL's `pathname`

Two files derived the repository root like this:

```js
const root = join(new URL("..", import.meta.url).pathname);
```

On Windows, `.pathname` for a `file:` URL is `/C:/Users/Dell/Omkar-App-repo/` —
with a leading slash. `join()` then produces:

```
C:\C:\Users\Dell\Omkar-App-repo\public
```

which is the `ENOENT` in your transcript, including the doubled `C:\C:\`.

`fileURLToPath()` is the documented conversion, and **this repository already used
it** at `tests/round39-webpush-vector.test.js:18` before these two files deviated
from the house style. Both now use it. Verified by reproducing the mechanism on
Linux with Node's own `path.win32`:

```
new URL("..", import.meta.url).pathname = "/C:/Users/Dell/Omkar-App-repo/"
path.win32.join(that, "public")         = "\C:\Users\Dell\...\public"
```

Affected: `tests/manifest-icons.test.js:21`, `tests/repo-hygiene.test.js:37`.

---

## 3. Class 2 — assertions written against Unix line endings

`tests/deferred-defects.test.js` extracted fenced SQL blocks with:

```js
matchAll(/```sql\n([\s\S]*?)```/g)
```

With `core.autocrlf=true` your `config/README.md` has `\r\n`, so that pattern
matched **nothing**, and the test failed with `expected 0 to be greater than 0` —
the failure you saw at line 243.

Unlike class 1, **this one was reproducible on Linux**, and I reproduced it:
converting 162 text files to CRLF produced your identical error message. It should
have been caught before delivery. The reason it was not is recorded in §6.

Only one test failed loudly out of 17 in that file, and only because it asserted
`sqlBlocks.length > 0` before using the blocks. Without that assertion the same bug
would have made the test pass while checking nothing.

The read helpers in five files now fold CRLF to LF on read — the pattern
`tests/navigation-guards.test.js:99` and `tests/round80-behaviour.test.jsx:34`
already used:

```js
readFileSync(...).replace(/\r\n/g, "\n")
```

This also clears two **latent** sites, `tests/repo-hygiene.test.js:146` and `:189`,
whose `.split("\n")` had never been reached because that suite died at the
directory walk first. Binary reads (PNG icon bytes, the private-key scan) are
deliberately not folded — folding would corrupt them.

---

## 4. What to run

```powershell
cd C:\Users\Dell\Omkar-App-repo

# confirm you are where the patch expects
git rev-parse --short HEAD          # expect 62627a6
git status --porcelain              # expect clean, or only the two items in §5

# apply
git am review\CONSOLIDATED\omkar-winfix-tests-be3ca31.patch
git rev-parse --short HEAD          # a new commit on top of 62627a6

# verify — these are the numbers that matter
npx vitest run                                      # expect 69 files / 1056 tests, 0 failed
npx vitest run --config tests/dom/vitest.config.js   # expect 12 files / 123 tests
npx eslint .                                         # expect 0 problems
node --check public/sw.js                            # expect no output
npx vite build                                       # expect index-C8KZrKTM.js unchanged
```

`npx vite build` producing the **same** chunk hashes after this patch is the
strongest possible confirmation: it proves the fix touched tests only. Six test
files changed and no built asset did.

The new file is `tests/portability-guards.test.js` (10 tests), which sweeps every
test file in `tests/` and `src/` for the forbidden URL-`pathname` construction,
asserts the five read helpers fold CRLF, and pins the fence regression. It was
mutation-tested **9/9**: reintroducing `.pathname` in either file, dropping the
CRLF fold from any of the five helpers, making the file sweep vacuous, and
reverting the fence fix to LF-only are each caught. A guard that cannot fail is
worse than no guard.

If you would rather not commit it, `git am --skip` is not what you want — instead
apply and then soft-reset:

```powershell
git am review\CONSOLIDATED\omkar-winfix-tests-be3ca31.patch
git reset --soft HEAD~1        # keep the files, drop the commit, tune freely
```

---

## 5. Two housekeeping items from your transcript

**(a) A `git am` session may still be open.** You ran `git am omkar-ux-redesign.patch`
a second time after it had already applied successfully; it failed at B1 and left an
`am` in progress. Clear it before applying anything else:

```powershell
git am --abort          # only if a session is open; harmless error if not
git status              # should not mention "am" or a rebase in progress
```

**(b) The downloaded file overwrote a tracked patch.** Your status showed
` M omkar-ux-redesign.patch` — the browser download replaced the tracked root file
with the consolidated bytes. Restore it:

```powershell
git checkout -- omkar-ux-redesign.patch
git status --porcelain          # expect clean
```

Do **not** `git add` the consolidated `.patch` to the repository root. Adding
patch files to tracked paths is deferred item 10, which you declined, and 19 such
files were moved out of `public/` in Phase 2 precisely because they were shipping
into `dist/`. Keep the consolidated patch where it is, in `review/CONSOLIDATED/`.

**(c) A correction to something I told you earlier.** I gave you
`git merge-base --is-ancestor dc288c0 HEAD` as an ancestry check. On your clone
that returns `fatal: Not a valid object name dc288c0`, because your history does
not contain that commit — it was a commit in *my* reconstruction, not in your
repository. The check was wrong for you and you were right to get a fatal error.
Use the blob-hash and marker checks in `CHECK-LATEST.md` instead: they are
history-independent and they are what actually proved you are on the latest code.
Also note `&&` is not a valid separator in PowerShell 5.1 — run one command per
line, or use `;`.

---

## 6. The process failure behind this, recorded so it is not repeated

`.github/workflows/ci.yml` has a CRLF gate added in Phase 2. It was validated when
the suite had 988 tests. Later phases added test files without re-running that gate,
and class 2 slipped through. **The gate would have caught it on your next push.**

The lesson is not "add a gate" — one existed. It is: run your own gate after every
phase, not only when you add it. And the deeper one: every verification I published
was measured on Linux with LF line endings, so "all gates green" silently meant
"all gates green on one platform". The build/lint/DOM agreement between our
machines was real, and it made the test-only divergence look like an environment
problem rather than a defect in what I delivered.

Class 1 could not have been caught by any Linux run. It needed either a Windows
machine or a static sweep. It now has the static sweep.

---

## 7. Still open, not addressed by this patch

**`npm ci` reports 5 vulnerabilities (2 moderate, 2 high, 1 critical).** This has
never been triaged — it was not part of any charter and I have not inspected it.
Do not assume it is benign, and do not assume it is urgent. Run
`npm audit --json` and send me the output if you want it assessed; it needs a
decision from you, because the fix is either a dependency bump (which changes
`package-lock.json`, a tracked file, and therefore changes what the manifests here
assert) or an accepted risk recorded in the repo.

**The eslint 9.39.5 deprecation warning** is informational and does not affect the
gates.

**Everything in `INDEX.md` §8 remains unverifiable from here** — CSP header
delivery, workflow execution, branch protection, the `push-send` edge-function
deploy, and all browser/iOS/notification behaviour. Items 2 and 12 still take
effect only via `supabase functions deploy push-send --no-verify-jwt`.

> **The flag `--no-verify-jwt` is not optional, and omitting it is an outage.**
> `config/README.md` states that `verify_jwt` must be **OFF** for `push-send`: the pg_cron call
> carries `x-cron-token` and **no `Authorization` header**, so if the platform JWT check is on the
> request is rejected *before your function runs*. There is **no `supabase/config.toml` in this
> repository**, so the setting is not reproducible from source — the CLI falls back to its own
> default, which is **on**. Deploying without the flag therefore silently re-enables JWT
> verification and the cron's calls start failing. This project has already had that outage once:
> `net._http_response` ids 147-151 were `401`, and push was dead from 2026-10-11 to 2026-12-04.
> The repository's own runbook (`TRANSFER-NOTES.md`) uses `--no-verify-jwt` in every one of its
> five deploy instructions. An earlier revision of this runbook gave the bare command. That was
> wrong and is corrected here.
