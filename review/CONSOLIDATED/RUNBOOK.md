# RUNBOOK — from your current `HEAD` to a green, tunable tree

**Machine:** `C:\Users\Dell\Omkar-App-repo`, PowerShell 5.1, `core.autocrlf=true`
**Start state:** `HEAD` = `origin/main` = `62627a6`, tree `f6ef42812b173ffd1b9865909430da77a3a854f8`
**End state:** one new commit, tree `d4b0e577d54fc6afedaf24c15aec7aeddd2a3721`, node tier 69 files / 1056 tests

PowerShell 5.1 has no `&&`. **One command per line**, or use `;`.

---

## 0. The four files in your Downloads folder

| File | Bytes | sha256 (first 16) | Commits | Verdict |
|---|---|---|---|---|
| `omkar-winfix-tests.patch` | 20,067 | `1857cc10f289a456` | 1 | **APPLY THIS ONE** |
| `omkar-consolidated-dc288c0.patch` | 251,169 | `9017dedc771e2fd8` | 11 | **Already applied.** This is how you got `62627a6`. Do not re-apply. |
| `omkar-consolidated-dc288c0-r2.patch` | 271,243 | `ddd7a2416f678177` | 12 | **Not applicable to your repo.** Based on `dc288c0`, which does not exist in your history. For a fresh reconstruction only. |
| `omkar-ux-redesign.patch` | 251,169 **or** 271,243 | `9017dedc…` or `ddd7a241…` | 11 or 12 | **Do not apply.** This is the preview's download chip; which version you have depends on when you downloaded it. Fingerprint it if curious. |

The last file is also the one that caused ` M omkar-ux-redesign.patch` in your status: a browser
download landed on the **tracked** file of the same name in the repository root. Keep all four in
`Downloads`, not in the repo.

---

## 1. Fingerprint the patch before applying

Line endings and encoding survive a copy-paste differently, so check the *normalised* hash rather
than the raw size. Paste as one block:

```powershell
$p = "C:\Users\Dell\Downloads\omkar-winfix-tests.patch"
$b = [IO.File]::ReadAllBytes($p)
if ($b.Length -ge 3 -and $b[0] -eq 239 -and $b[1] -eq 187 -and $b[2] -eq 191) { $b = [byte[]]$b[3..($b.Length-1)] }
$s = [Text.Encoding]::UTF8.GetString($b).Replace("`r`n", "`n")
$sha = [Security.Cryptography.SHA256]::Create()
"normalised sha256: " + (([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($s))) -replace "-","").ToLower())
"raw bytes        : " + (Get-Item $p).Length
```

**Want:** `1857cc10f289a45695a22a3c15a1b808baade290fd6105431988c0af46cc2e03`

Raw byte counts, all four measured — three are fine, one is fatal:

| Raw bytes | What happened | `git am` | Remedy |
|---|---|---|---|
| 20,067 | saved with LF | **works** | none |
| 20,458 | saved with CRLF (Notepad) | **works** | none |
| 20,070 | UTF-8 **with BOM** | fails: `Patch format detection failed` | `git apply --ignore-whitespace` (see §3) |
| ~40,050 | **UTF-16** — PowerShell 5.1 `>` default | fails, and `git apply` fails too | re-save as UTF-8 and re-fingerprint |

A wrong normalised hash with a right byte count means the text was altered, not just re-encoded.

**One benign alteration is worth knowing about, because a chat copy-paste causes it:** blank context
lines in a patch are a single space character, and pasting often strips trailing whitespace. Measured
on the owner's copy: 20,454 B instead of 20,458 B, normalised hash `678f8d1c…` instead of
`1857cc10…` — and `git am` still applied it, producing all six blobs byte-exact. To confirm that
trailing whitespace is the *only* difference, extend the normalisation to strip it per line:

```powershell
$p = "C:\Users\Dell\Downloads\omkar-winfix-tests.patch"
$b = [IO.File]::ReadAllBytes($p)
if ($b.Length -ge 3 -and $b[0] -eq 239 -and $b[1] -eq 187 -and $b[2] -eq 191) { $b = [byte[]]$b[3..($b.Length-1)] }
$s = ([Text.Encoding]::UTF8.GetString($b).Replace("`r`n", "`n") -split "`n" | ForEach-Object { $_.TrimEnd(" ","`t") }) -join "`n"
$sha = [Security.Cryptography.SHA256]::Create()
"trailing-whitespace-normalised sha256: " + (([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($s))) -replace "-","").ToLower())
```

**Want:** `b17d8bc88dcc3b393169564b607a67645837600a5f557b805c21d3a5fb49b545`. If it matches, the copy
is fine and the blob check in §4 is the final word. If it does not match, something else changed —
do not apply it; the resulting blobs would be unverifiable. Either way, **§4's blob hashes decide**:
they are measured on the committed result, not on the patch text.

---

## 2. Pre-flight on the repository

```powershell
cd C:\Users\Dell\Omkar-App-repo

git am --abort
```
Clears the session your second `git am omkar-ux-redesign.patch` left open. If nothing was in
progress you get a harmless error — ignore it and continue.

```powershell
git status --porcelain
```
**Want: no output.** If you see ` M omkar-ux-redesign.patch`, restore the tracked file:

```powershell
git checkout -- omkar-ux-redesign.patch
git status --porcelain
```

Now confirm where you are:

```powershell
git fetch origin
git rev-parse --short HEAD
git rev-parse HEAD origin/main
git rev-parse HEAD^{tree}
```

**Want:** `62627a6`, and the two full SHAs equal.

**CORRECTION — the tree hash will NOT match mine, and that is expected.** Measured on the owner's
machine: `HEAD^{tree}` = `62d77339038178f0206bb37d2fea582d8f6ad9cd`, not the
`f6ef42812b173ffd1b9865909430da77a3a854f8` this runbook first quoted. A tree hash covers *every*
tracked file, and the owner's repository tracks files the delivery reconstruction does not, because
their history diverged. Tree hashes are only comparable inside one history. **Per-file blob hashes
(§4) are the portable check** — and those matched the patch's pre-image exactly on all five existing
files, which is why it applied cleanly. Quote the revision when you run it, because PowerShell can
mangle `^{tree}`:

```powershell
git rev-parse "HEAD^{tree}"
```

Record the value; it is your own baseline, not something to compare against mine. **Do not** run
`git merge-base --is-ancestor dc288c0 HEAD` — I gave you that earlier and it was wrong: `dc288c0`
exists only in my reconstruction, so on your clone it returns `fatal: Not a valid object name`.

---

## 3. Apply — run ONE route, then stop

```powershell
git am C:\Users\Dell\Downloads\omkar-winfix-tests.patch
```

**If that prints `Applying: tests: fix three Windows portability defects…` and then returns to the
prompt with no `error:` lines, it SUCCEEDED.** Stop. Do not run the fallbacks below, and do not run
`git am` a second time — the patch is already in, so a second attempt fails with
`patch does not apply` and leaves an `am` session open that you then have to clear. Confirm with:

```powershell
git log --oneline -1
git status --porcelain
```

Want: one new commit whose subject is the fix, and no output from status.

If it fails with `Patch format detection failed` and your file is 20,070 bytes (BOM), use the
fallback — measured to reproduce the identical tree, all six blobs byte-exact:

```powershell
git apply --ignore-whitespace C:\Users\Dell\Downloads\omkar-winfix-tests.patch
git add tests/
git commit -m "tests: fix three Windows portability defects found on the owner's machine"
```

If you would rather have the files without a commit — you mentioned wanting to hand-tune — apply
and soft-reset:

```powershell
git am C:\Users\Dell\Downloads\omkar-winfix-tests.patch
git reset --soft HEAD~1
```

---

## 3b. Recovery: `am` session open after the fix already landed

This is the state reached on 2026-09-29 by running both the primary route and the fallback: the first
`git am` succeeded, the fallback and a second `git am` then failed, and a `git reset --soft HEAD~1`
undid the good commit — leaving the fix **staged in the index and present in the working tree** while
`HEAD` sat back at `62627a6`. The tests still pass in that state, because tests read the working tree.

```powershell
cd C:\Users\Dell\Omkar-App-repo
git am --quit
```

`--quit` clears the abandoned session **without touching `HEAD`, the index or the working tree**.
Do *not* use `git am --abort` here: it restores the pre-`am` `HEAD` and can discard the staged fix.

```powershell
git rev-parse --short HEAD
git diff --cached --name-only
```

Want: `62627a6`, then exactly these six paths and nothing else:

```
tests/ci-workflow.test.js
tests/csp-coverage.test.js
tests/deferred-defects.test.js
tests/manifest-icons.test.js
tests/portability-guards.test.js
tests/repo-hygiene.test.js
```

If that list is correct, commit it:

```powershell
git commit -m "tests: fix three Windows portability defects found on the owner's machine"
git log --oneline -1
git status --porcelain
```

If the list is empty, the fix is in the working tree but unstaged — `git add tests/` first, then
re-check the list, then commit.

---

## 4. Verify identity

```powershell
git rev-parse "HEAD^{tree}"
```
**Do not compare this against `d4b0e577d54fc6afedaf24c15aec7aeddd2a3721`** — that is the tree of my
reconstruction, and yours differs for the reason given in §2: your repository tracks files mine does
not. The per-file blobs below are the real check, and they ARE comparable across histories.

**Your commit SHA will not be `be3ca31` either.** Mine has parent `93afdd2`; yours has parent `62627a6`,
plus your committer identity. Different parent ⇒ different hash. That is expected. The tree is
content-only, so *that* is what must match.

The six files, individually:

```powershell
git rev-parse HEAD:tests/ci-workflow.test.js
git rev-parse HEAD:tests/csp-coverage.test.js
git rev-parse HEAD:tests/deferred-defects.test.js
git rev-parse HEAD:tests/manifest-icons.test.js
git rev-parse HEAD:tests/portability-guards.test.js
git rev-parse HEAD:tests/repo-hygiene.test.js
```

**Want, in order:**

```
fe6325ae4ceadd443825e752e8c86e5339a4a15f
56cd602556700c58605adc774edbad2fad215324
bb5440c7e84c755d520b00d4ac49330d655db6ff
279f5d2f7b93cdf45a9ffb2f789b72a02490948a
a9ec0672a7bd401fad1aca15a772444bbdb058d6
81ab8eacdcbd856a8a1d8934ac5086c13ff2629f
```

These are git blobs, so `core.autocrlf=true` does not affect them. Working-file hashes and byte
sizes **do** differ on Windows — `EXPECTED-HASHES.txt` is LF-only and will mislead you there;
`EXPECTED-BLOBS.txt` is the portable manifest.

---

## 5. Verify it runs

```powershell
npx vitest run
npx vitest run --config tests/dom/vitest.config.js
npx eslint .
node --check public/sw.js
npx vite build
```

| Gate | Want |
|---|---|
| node tier | **69 files / 1056 tests, 0 failed** |
| DOM tier | 12 files / 123 tests |
| eslint | 0 problems (the 9.39.5 deprecation notice is informational) |
| `node --check public/sw.js` | no output at all |
| `vite build` | `index-C8KZrKTM.js` 334.26 kB, `dist-DvjAMUvs.js` 214.18, `AdminApp-BLfBWaSh.js` 24.12, `index-D0z-mgbS.css` 60.48 |

**The chunk hashes must not change.** Six test files changed and no built asset did — identical
chunks are the proof that no implementation code moved. If they differ, something other than this
patch is in your tree.

---

## 6. Push

```powershell
git push origin main
```

Then watch the workflow named `CI`, job `verify`. It contains a CRLF gate that was validated when
the suite had 988 tests; this is the first time it runs against 1056 on your branch. It is the gate
that would have caught the line-ending defect before it reached you, so if it fails, read it rather
than assuming the gate is wrong.

---

## 7. Deploy — what takes effect where

The Supabase CLI is **not installed** on this machine (measured: `supabase` is not recognised as a
cmdlet). `winget install --id Supabase.CLI -e` also fails here — **"No package found matching input
criteria"** — so do not rely on it. What was measured to work, on Node v22.23.5 / npm 10.9.9:

```powershell
npx --yes supabase@latest --version
```
which resolved to CLI **3.5.0**. Prefix every later command with `npx supabase`, or install globally
with `npm install -g supabase` and drop the prefix.

Then bootstrap and deploy. Run all of it from the repository root, because `index.ts` imports
`../../../src/utils/push-text.js` — the module that carries deferred items 2 and 12 — and that
relative path only resolves from there:

```powershell
supabase login
supabase link --project-ref lmuvmgplqjrmuinrmkkz
supabase functions deploy push-send --no-verify-jwt
```

`supabase link` asks for the database password; it is in `config/.env.local`. Existing Edge Function
secrets are **not** touched by a redeploy, so there is no need to re-set them. Skipping `link`
entirely also works: the CLI then prompts `Select a project` — choose `lmuvmgplqjrmuinrmkkz`.

`WARNING: Docker is not running` during deploy is **harmless**. `functions deploy` bundles with eszip
and uploads assets; Docker is only needed for local development (`supabase start`). A successful
deploy logs one `Uploading asset (push-send):` line per bundled file, and
**`src/utils/push-text.js` must be among them** — that is the proof the `../../../src/utils/push-text.js`
import in `index.ts:30` resolved, and therefore that deferred items 2 and 12 are in the bundle.

### If you already deployed WITHOUT the flag

Re-deploy with it. This is idempotent and is the only way to be certain of the resulting state:

```powershell
npx supabase functions deploy push-send --no-verify-jwt
```

What a bare `functions deploy` does to an existing function's `verify_jwt` when there is no
`config.toml` is **not documented in this repository and was not verified** — it may apply the CLI
default (on) or preserve the remote setting. Do not guess which: re-deploy with the flag, then
confirm behaviourally below. The cron runs every 10 minutes, so a wrong setting shows up fast.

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

| Action | What it changes |
|---|---|
| `supabase functions deploy push-send --no-verify-jwt` | **Deferred items 2 and 12 only take effect here.** `feedErrors` in the response, and the `New post:` / `New video:` wording. `push-text.js` is imported solely by the edge function — `New post:` appears nowhere in `dist/`, so no Vercel deploy delivers it. |
| Vercel deploy | The CSP header only (`frame-ancestors 'self'`, the widened `img-src`/`connect-src`). |
| Nothing | The 19 patches moved from `public/` to `patches/archive/` need no git or deploy action. |

### Proving the deploy worked

Two things must be true, and `config/README.md` §"Verifying it — read this part, it is the whole
lesson" has the safe manual trigger (`select net.http_post(...)`, which delivers nothing to any phone
if `push_outbox` has no rows with `sent_at is null`). Read the JSON body it returns:

| Body | Meaning |
|---|---|
| `200` with `"mode":"full"` **and `feedErrors`** | The **new** code is live — `feedErrors` is deferred item 2's new response key and did not exist before. This is the definitive proof. |
| `Missing authorization header` | **`verify_jwt` is ON.** The deploy omitted the flag, or the dashboard setting was changed. Re-deploy with `--no-verify-jwt`. The function never ran. |
| `{"error":"unauthorized"}` | The function ran and rejected the token itself — a different problem. Use the fingerprint comparison in `config/README.md` §"Reading the token back". |

The response rows come from your own `config/README.md` — run this in the SQL Editor, ideally within
a few hours, because `net._http_response` only retains a short window:

```sql
select id, status_code, left(content, 300) as body, created
  from net._http_response order by id desc limit 5;
```

Then confirm the cron is healthy on its own schedule: `cron.job_run_details` for jobid **12**
(`push-send-10min`, `*/10 * * * *`) says `succeeded` even when the HTTP call was refused, so check
**`net._http_response`** for `200`. That distinction is why the 2026 outage went unnoticed for weeks.

Item 12's `New post:` / `New video:` wording cannot be verified without a real blog or video item to
send; only the `feedErrors` key proves the new bundle is deployed.

Reminder: item 7 was declined and remains time-bounded regardless — the curated fallback goes empty
of future items on **2026-12-18**.

---

## 8. Hand-tuning: what the tests will fight you on

Run `npx vitest run` after every edit. Six traps, all measured:

1. Editing any inline `<script>` in `index.html` invalidates the four `sha256-` CSP hashes. Line 166
   is `application/ld+json` and must **not** be hashed.
2. `src/data/content.js` — the en and kn key sets must stay in parity (`tests/i18n-parity.test.js`,
   147 keys after B4).
3. `feedPush("video", …)` is pinned to `translations.*.remindVideo`. There is no `remindBlog`.
4. `src/utils/supabase.js` must keep matching `/fetch\(/` and must never mention
   `@supabase/supabase-js`.
5. `public/sw.js` is copied verbatim and never parsed by the build — always `node --check` it.
6. Widening `api/gallery-sync.js`'s host allow-list requires widening CSP `img-src`; a test derives
   one from the other.

Plus one new one: `tests/portability-guards.test.js` sweeps every test file and **fails the build**
if you reintroduce `join(new URL("..", import.meta.url).pathname)`, or if you add a text-reading
test that doesn't fold CRLF. Copy the house pattern —
`fileURLToPath(new URL("..", import.meta.url))` and `.replace(/\r\n/g, "\n")` on read.

The Kannada prose I wrote (item 12's `ಹೊಸ ಲೇಖನ:` and B4's three keys) still wants a native reader.
I cannot verify it from here and you should not take it as reviewed.

---

## 9. Rollback

| Situation | Command |
|---|---|
| `git am` failed halfway | `git am --abort` |
| Applied, not pushed, want it gone | `git reset --hard 62627a6` |
| Applied and pushed | `git revert <the new sha>` — never rewrite pushed `main`, it gates deploys |

---

## 10. Open item that needs your decision

`npm ci` on your machine reported **5 vulnerabilities (2 moderate, 2 high, 1 critical)**. This has
never been triaged — it was not part of any charter and I have not inspected it. Do not assume it is
benign; do not assume it is urgent either.

```powershell
npm audit --json
```

Send me that output if you want it assessed. It needs a decision from you, because the fix is either
a dependency bump — which changes `package-lock.json`, a tracked file, and therefore invalidates
every hash manifest in `review/CONSOLIDATED/` — or an accepted risk recorded in the repository.
I will not bump it silently.

---

## Never

- `git add` any `.patch` file to the repository. Adding patch files to tracked paths is deferred
  item 10, which you declined, and 19 such files were moved out of `public/` in Phase 2 precisely
  because they were shipping into `dist/`.
- Apply `omkar-consolidated-dc288c0.patch` or `-r2.patch` on top of `62627a6`. The first is already
  in your history; the second is based on a commit you do not have. Either will conflict at B1.
- Use `EXPECTED-HASHES.txt` on Windows.
- Trust a checker that says your branch differs from `origin` as though that meant your *content* is
  wrong. Those are two different questions and the script reports them separately.
