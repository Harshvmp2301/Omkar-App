# Task 11 runbook — PowerShell 5.1

Every command below was either run verbatim in the sandbox or is the
PowerShell-equivalent of something that was. Two findings from that
verification changed this runbook; both are flagged where they matter.

Rules respected throughout: no `&&` (PowerShell 5.1 has none); `# want:`
annotations live OUTSIDE the fences; `.NET` calls use `Join-Path $PWD` or an
absolute path; nothing is written with `Set-Content -Encoding utf8`, which adds
a BOM.

## Values you will compare against

| thing | value |
|---|---|
| base commit (content of your `5f552ff`) | tree `ef2d250d02a7bf66810d70e9916cafc6c7bb2643` |
| tree the four patches must produce | `294eb324e254384097328025c15b840367b76171` |
| node tier after applying | 72 files / 1180 tests |
| DOM tier after applying | 12 files / 128 tests |
| build output | `index-D0z-mgbS.css`, `AdminApp-CQbLNRVY.js`, `dist-BksVCYse.js`, `index-DUmwB2aN.js` |

Patch sha256 (what should arrive on your disk):

```
699afd423f952f4034b34d2f916df4007a75a3016841defa3d4cfcefa6455887  phase1.patch
48ec4db6c987213e60b0cc230ec8ef7a564d57d361d2bf5a4056f04b322ed456  phase2.patch
2a22fbc2dd12b60d2275a668a5426aafb059596ad4a26588fb625f29cb870d13  phase3.patch
cfe01e814553caed9098a4e2a554de9bea6873e8b8f313b0d7e2871cb4b9a6ae  phase4.patch
a86978eba8993fd4441b08e4b33b3a0c9f1b7a173440353023ddc40d71d32e05  omkar-fixes.patch
```

Sizes: 56660 / 42085 / 107390 / 164781 / 328564 bytes.

---

## Stage 0 — confirm you are on the right base, with a clean tree

```powershell
cd C:\path\to\Omkar-App
git status --porcelain
git rev-parse HEAD
git rev-parse 'HEAD^{tree}'
```

Outside the fence, what to expect: `git status --porcelain` prints NOTHING (a
clean tree — if it prints anything, stash or commit first). `git rev-parse HEAD`
prints your `5f552ff…`. The third line must print
`ef2d250d02a7bf66810d70e9916cafc6c7bb2643`.

**Quote `'HEAD^{tree}'`.** Unquoted, PowerShell 5.1 parses `^{tree}` as a script
block and you get a confusing error rather than a hash.

If the tree hash does not match, stop — the patches were generated against that
exact content and will not apply cleanly to anything else.

Then make an escape hatch:

```powershell
git branch backup/pre-task11
git branch --show-current
```

Second line prints your current branch name. The first creates a branch you can
return to with `git reset --hard backup/pre-task11` if anything below goes wrong.

---

## Stage 1 — get the patch files onto disk WITHOUT a BOM

This is the step that silently ruins `git am`. Measured in the sandbox: a
3-byte UTF-8 BOM makes git print `Patch format detection failed.` Removing
those 3 bytes makes the identical file apply.

Saving a paste with `Set-Content -Encoding utf8` adds exactly that BOM. So
whatever method you used to get the text onto disk, run this normaliser over
each file. It is idempotent — safe to run twice, safe to run on a file that is
already correct.

```powershell
foreach ($n in 1..4) {
  $p = Join-Path $PWD ("phase$n.patch")
  if (-not (Test-Path -LiteralPath $p)) { Write-Host "missing: $p"; continue }
  $t = [IO.File]::ReadAllText($p)
  $t = $t -replace "`r`n", "`n"
  [IO.File]::WriteAllText($p, $t, (New-Object Text.UTF8Encoding($false)))
  Write-Host "normalised: $p"
}
```

`[IO.File]::ReadAllText` strips a BOM if one is present; `UTF8Encoding($false)`
writes none; the `-replace` folds CRLF to LF. Verified equivalent in the sandbox:
the output is **byte-identical to the original clean patch** — no BOM, no CR.

`Join-Path $PWD` is required here: `[IO.File]::*` calls resolve relative paths
against the *process* working directory, which is not necessarily your shell's.

## Stage 2 — verify what arrived

```powershell
Get-FileHash -Algorithm SHA256 phase1.patch, phase2.patch, phase3.patch, phase4.patch |
  Format-Table -AutoSize Hash, Path
```

Compare against the table at the top. **If a hash differs, the paste was
truncated or mangled — do not proceed.** Say so and I will re-deliver that file.

Note: only `phase1.patch` has been pasted into chat so far. Stages 3 onward loop
over whichever files are present, so you can run Stage 1–2 on phase1 now and the
rest when the others land.

---

## Stage 3 — apply

```powershell
git config user.name "Your Name"
git config user.email "you@example.com"
git am phase1.patch phase2.patch phase3.patch phase4.patch
```

`git am` accepts all four in one invocation and preserves the four commit
messages, so you get four reviewable commits instead of one blob. Verified on a
genuinely CRLF working tree (103 of 103 sampled text files carrying CR): all
four applied, and the resulting tree was `294eb324…` — identical to the LF run.
That identity is the proof no patch contains a line-ending-only change.

If `git am` fails mid-sequence:

```powershell
git am --quit
git status --porcelain
```

Use `--quit`, never `--abort` — `--abort` rewinds to where the sequence started
and can discard work you have already accepted. Then fall back to:

```powershell
git apply --ignore-whitespace omkar-fixes.patch
```

Verified: this reproduces tree `294eb324…` exactly. You lose the four commit
messages and get one uncommitted change set instead, so stage and commit it
yourself. On a CRLF tree `git apply` prints trailing-whitespace warnings —
those are benign.

## Stage 4 — confirm the tree, then run the gates

```powershell
git rev-parse 'HEAD^{tree}'
npm ci
npm run lint
npm test
npm run build
```

Expect, in order: `294eb324e254384097328025c15b840367b76171`; `found 0
vulnerabilities`; lint producing no output at all; `72 passed (72)` / `1180
passed (1180)` then `12 passed (12)` / `128 passed (128)`; and a build listing
`index-D0z-mgbS.css` 60.48 kB, `AdminApp-CQbLNRVY.js` 24.12 kB,
`dist-BksVCYse.js` 214.03 kB, `index-DUmwB2aN.js` 334.12 kB.

Those four asset names match your last verified production build — all four
phases leave the browser bundle byte-identical. If a name differs, your local
`config/.env.local` is injecting `VITE_` values the sandbox did not have; that
is expected and harmless, but note it before comparing anything else.

Do NOT run `npm audit fix` at any point.

---

## Stage 5 — the line-ending renormalisation

**Finding: on the verified tree this is a complete no-op.** I ran it in a
scratch clone on a real CRLF checkout: `git add --renormalize .` exited 0,
`git diff --cached --stat` printed **0 lines**, `git status --porcelain` printed
**0 lines**, and **0 blobs** differed between HEAD and the index across every
`.js`, `.md`, `.json` and `.css` file.

That means your blobs are already stored with LF and only your *working tree* is
CRLF (autocrlf smudging on checkout). So there is most likely nothing to commit
here. Run it anyway to find out — it is safe either way:

```powershell
git add --renormalize .
git diff --cached --stat
```

If the second command prints nothing, skip the rest of this stage — there is
nothing to commit and `git commit` would fail with "nothing to commit".

If it prints lines, every one of them is a line-ending-only change by
definition. Commit them **on their own**, never mixed with the phase commits:

```powershell
git commit -m "chore: renormalise line endings under the new .gitattributes"
git status --porcelain
```

Last line prints nothing.

This is deliberately kept out of the patches. Running `git add --renormalize`
*inside* a patch is what would have created line-ending-only diffs and broken
the no-line-ending-changes rule.

---

## Stage 6 — Supabase migration 0005

Phase 3 added `supabase/migrations/0005_message_rate_limit.sql` (549 lines). It
has **never been executed** — there is no Postgres in the sandbox, so this is
the one stage where I am handing you unverified SQL. Migrations 0001–0004 are
untouched.

Simplest route, no CLI and no database password — Supabase Dashboard → SQL
Editor → New query, paste the file's contents, Run.

Copy the file out of the tree you just applied:

```powershell
Get-Content supabase\migrations\0005_message_rate_limit.sql | Set-Clipboard
```

If you prefer the CLI, `winget install --id Supabase.CLI -e` fails on this
machine, so use:

```powershell
npx --yes supabase@latest db push
```

Then verify it landed:

```sql
select tgname, tgtype::int from pg_trigger
 where tgrelid = 'public.messages'::regclass and not tgisinternal;

select count(*) as policies_on_message_rate
  from pg_policies where schemaname='public' and tablename='message_rate';

select has_table_privilege('anon','public.message_rate','select') as anon_can_select;
```

Expect: one row named `messages_rate_limit`; `policies_on_message_rate` = **0**
(zero policies is the design — RLS is on and nothing is granted, so only the
SECURITY DEFINER trigger can write); `anon_can_select` = **f**.

Optional, for automated cleanup — §4 of the migration has this commented out,
because the trigger also deletes expired rows on every insert:

```sql
select cron.schedule('message-rate-cleanup', '17 * * * *',
  $$delete from public.message_rate where created_at < now() - interval '24 hours'$$);
```

Rollback, in this order (§7 of the file):

```sql
drop trigger if exists messages_rate_limit on public.messages;
drop function if exists public.messages_rate_limit();
drop table if exists public.message_rate;
```

---

## Stage 7 — Vercel and GitHub

**Nothing is required.** No new secrets, no new environment variables.

Optional: `GALLERY_SYNC_BUDGET_MS` in Vercel → Project → Settings → Environment
Variables, only if you want something other than the 45000 ms default. The
function's `maxDuration` in `vercel.json` stays 60.

Confirm the three that matter are still set on the Vercel side: `CRON_SECRET`,
`VITE_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

GitHub needs no change — the new `arena-verify` job reuses the default `GITHUB_TOKEN`
and the workflow's `permissions: contents: read` block is untouched.

---

## Stage 8 — real-world checks, in the order they will bite

**8a. The sixth message (phase 3, highest value).** From your own machine,
submit the contact form six times inside an hour. The first five must succeed.
On the sixth, what you see depends on `VITE_FORM_ENDPOINT`:

- Endpoint unset (your default build): your own mail client opens, pre-filled
  with name, email, subject and the whole body; the form flashes the "failed"
  message; fields are NOT cleared. **This is a user-visible change** — before
  phase 3 that sixth message was stored silently and the visitor was told it
  sent.
- Endpoint set and answering: you are told "sent", no mail client opens, and the
  message is **not** in the dashboard. That is your existing round-66
  either-succeeded contract, not new behaviour.

**8b. The gallery sync (phase 1, breaking change).** A plain browser visit to
`https://omkarsamithi.com/api/gallery-sync` now returns **401**. It used to run
the sync if you appended `?secret=`. That door is closed deliberately. Manual run:

```powershell
Invoke-RestMethod -Headers @{ Authorization = "Bearer $env:CRON_SECRET" } `
  -Uri https://omkarsamithi.com/api/gallery-sync
```

Set `$env:CRON_SECRET` in that shell first, and never paste the value into chat.
The response now carries `pruned`, `partial` and `warning` alongside `blogs`, so
a skipped prune is never silent. Vercel Cron already sent the Bearer header, so
the fortnightly job is unaffected.

**8c. The headers (phase 2).** Against the deployed site:

```powershell
$r = Invoke-WebRequest -Uri https://omkarsamithi.com/ -UseBasicParsing
$r.Headers['Permissions-Policy']
$r.Headers['Content-Security-Policy']
```

First should show `camera=(), microphone=(), geolocation=(), payment=(), usb=()`.
Second should contain `https://www.googletagmanager.com` in `script-src` and
must **not** contain `googleapis.com` there — but `connect-src` must still
contain it, because `src/utils/youtube.js` and the push-send function fetch from
it. I could not verify these over HTTP; no deployment was made.

Then confirm the site still works — YouTube embeds and push notifications are
the two things a CSP regression would break.

**8d. The arena gate (phase 2).** Push any `arena/*` branch and watch Actions.
A new `arena-verify` job must run and the `deploy` job must wait on it. Before
phase 2, `ci-gate` reported *skipped* on a branch with no open PR, `needs`
treated skipped as satisfied, and untested code deployed to a live preview URL.
This job has never executed — sandbox CI runs are not possible.

**8e. The CRLF gate (phase 4).** In the same CI run, the new final step should
print `tracked text files now carrying CR: <a number over 100>`. If it prints 0,
the conversion broke and the gate is testing nothing — that is exactly what the
`test "$converted" -gt 100` assertion is there to turn into a hard failure.

---

## Stage 9 — push

Only after 8a–8c pass:

```powershell
git log --oneline -6
git push origin main
```

First command shows your four phase commits on top of `5f552ff`.

---

## Rollback

Before pushing:

```powershell
git reset --hard backup/pre-task11
```

After pushing, prefer reverting to rewriting history:

```powershell
git revert --no-commit HEAD~3..HEAD
git commit -m "revert: task 11 phases 1-4"
```

Phase 3's database side is separate — use the three `drop` statements in
Stage 6. Reverting the code does not remove the trigger.

---

## What phase 4 deletes, and how to get it back

`omkar-ux-redesign.patch` (82,636 bytes) and `omkar-round78-gate-rev4.patch`
(24,749 bytes) are removed from the repo root and `*.patch` is now gitignored,
with `!patches/archive/*.patch` negating for an archive directory. Both remain
in history:

```powershell
git show 'HEAD~1:omkar-ux-redesign.patch' | Out-File -FilePath recovered.patch
```

`HEAD~1` is the commit before phase 4. Adjust if you are further along.

The `vite.config.js` `ALLOW` entry that serves `/transfer/…` stays — it is a
dev-only chip, absent from `index.html` and from `dist/`, and
`tests/transfer-download.test.js` pins it. One assertion in
`tests/repo-hygiene.test.js` was inverted rather than deleted, on that evidence.
