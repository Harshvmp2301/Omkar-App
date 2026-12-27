# PERMANENT DELIVERY CONVENTION (owner's ruling, 2026-10-17)

The delivery patch is ALWAYS named **`omkar-ux-redesign.patch`** — one name, every
round, forever. The repo-root copy is the canonical artifact; each new round
OVERWRITES it. The owner downloads it from the preview's gold chip (or directly at
`/transfer/omkar-ux-redesign.patch`), checks it with
`certutil -hashfile omkar-ux-redesign.patch SHA256` against the sha announced in that
round's runbook, and applies it with `git am omkar-ux-redesign.patch`.

Numbered copies (`public/omkar-roundNN.patch`) are DISCONTINUED as of round 57 — the
ones already in the sandbox `public/` folder are history only; no runbook references
them any more, and no new ones are made. Every round's block below states: the root
`omkar-ux-redesign.patch` sha256, its size, its subject line, and its base state.

# ROUND 67 — LIVE (2026-10-21) — delete from the dashboard, confirmed on his screen

# ✅ CHARTER A · PHASE 1 — CLOSED (2026-12-04)

All four artifacts are applied and every check the owner ran came back matching:

| Round | Artifact | sha256 (first 16) | Status |
| --- | --- | --- | --- |
| Phase 1 | 106,439 B, 7 files | `b68a422b803e6c80` | applied as `f37ab37` |
| Correction | 19,074 B, 3 files | `ff31486e0e53e1aa` | applied as `2dfd00b`, pushed |
| Correction 2 | 50,853 B, 3 files | `e9a51d357c0c5089` | applied, blobs confirmed |
| **Correction 3** | **51,442 B, 3 files** | **`e719286ae834c8e1`** | **applied, blobs confirmed** |

Correction 3's three blobs, as verified on the owner's machine — these are the
current ones and supersede every hash announced in the rounds above:

    a939da6576d1a6dd6860583ddd138b15d5a38c6c  supabase/migrations/0004_push_and_hardening.sql
    7e6d047f35f3d1e53312b4039b681125b0f863e8  tests/migration-0004.test.js
    c869aca19628eb850db006af466684aab6d4969e  config/README.md

**Every Phase 1 item is now confirmed against the live database rather than
inferred** — see the verification table in correction 3 below. The push cron is
live and confirmed automatic: one job, jobid 12, `*/10 * * * *`, `net.http_post`,
352-character command, 64-character token, and the 2026-12-04 14:30:00 tick
returned `200 {"mode":"full","subscriptions":7}`.

**Verification method, changed permanently as of correction 3:** announce
**blob hashes of the files a patch touches**, never a whole-tree hash. A tree hash
can only be predicted from a complete copy of the owner's repository, and the
sandbox base predated his deletion of 76 files — so correction 2 announced a tree
hash that was wrong while the patch itself was perfectly correct. Blob hashes are
content-addressed and path-independent, so they compare across repositories
without either side needing to know anything about the other.

**HELD, NOT STARTED:** Charter B (PWA/iOS reliability, phases 0-5) and the later
Charter A phases (CSP, CI/CD, repo hygiene). Waiting on "go phase 2".

# CHARTER A · PHASE 1 CORRECTION 3 — APPLIED AND VERIFIED (2026-12-04) — PRODUCTION'S OWN CONSTRAINTS, THREE PERMISSIVE ANON POLICIES, AND A PUSH CRON THAT HAS NOT RUN SINCE OCTOBER

**What:** four findings, all of them surfaced by the owner's own database dumps
rather than by any gate. The first three are the same root cause as every defect
before them — 0004 described a schema it had **inferred** instead of one it had
**read**, and `create table if not exists` is a silent no-op on a table that
already exists, so nothing it got wrong was ever visible.

**1. Production has five constraints on the three push tables; 0004 defined
seventeen.** His `pg_get_constraintdef` dump is now the authority. Two of the
five were wrong in ways that matter:

- **`dedupe` was declared nullable.** Production has it **NOT NULL** — and NOT
  NULL on *that exact column* is what made `push_custom` fail in production with
  `null value in column "dedupe"`. The migration whose whole job is reproducing
  the schema reproduced as optional the one constraint that had already caused an
  outage, so a fresh database could never have shown the bug.
- **The kind check was `push_outbox_kind_ok`, array in a different order.**
  Production's is `push_outbox_kind_check` with `('program','blog','video',
  'custom')`. Same semantics, different name — which is how a fresh database and
  production end up with constraints no shared script can address.

The other twelve were length limits this file invented. They never reached
production (no-op `create table`), so they only ever made a **fresh** database
stricter than the thing it claims to reproduce, and made 0004 read as a
description of production that is false. **The `email_verified` mistake in schema
form.** Owner's decision, `2: a`: reproduce production exactly. The twelve now
live in a new **section 3b**, commented out between markers, wrapped so running
them against existing rows reports and skips instead of aborting. Three of them
also had an `x is null or …` escape on a **NOT NULL** column — a branch that can
never be taken — fixed in the opt-in copy. The limits are still enforced where
untrusted input actually arrives: inside `push_subscribe()` / `push_custom()`,
which raise 22023 with the message the panel displays.

**2. Three permissive anon write policies were sitting on `push_subscriptions`.**
`"push insert"`, `"push update"`, `"push delete"` — **names with spaces**, so
written by hand in the dashboard — all for anon, all `using(true)`/`check(true)`:
any row, any values. Inert for one reason only: Postgres checks the table
**GRANT** before it consults RLS, and §4's revoke had already taken anon's grants
away. The revoke was doing all the work and the policies none — **one re-grant
away from any visitor holding the public anon key rewriting or deleting every
device token in the table.** Charter item 2 is about removing direct anon write
access, and a permissive policy is the RLS half of that same access, so §4 now
drops both halves. Safe: `push_subscribe()` is `SECURITY DEFINER` and
`relforcerowsecurity=false`, so its owner bypasses RLS and never consulted them.
**Confirmed dropped on the live database** — `pg_policy` now returns exactly one
row, `push_subscriptions_admin_select`.

**3. anon held `TRUNCATE` on `messages` and `seva_signups`, which RLS does not
restrict.** RLS governs **rows**; TRUNCATE is a whole-table operation and RLS
does not apply to it at all. What stood between the public anon key and an
emptied messages table was only that PostgREST exposes no truncate endpoint —
**protection by nobody happening to call, not by the database refusing.** Both
revoked. Deliberately the **narrow** change: `SELECT`/`UPDATE`/`DELETE` stay
granted to anon there, because unlike TRUNCATE they *are* policy-gated and
neither table has an anon policy, so they already permit nothing. Revoking them
too was offered and not taken up, and a guard pins the narrow decision so a wider
one cannot slip in.

**4. New §9b — a push cron that cannot run now stops the migration.** From
**2026-10-11** the pg_cron job ran every ten minutes and every run was refused
`401`. That was read as "the mechanism is broken" and the job was replaced with
`curl -s -X POST …/push-send -H "x-cron-token: …"` — but **pg_cron executes its
command as a SQL statement, not through a shell**, so it failed at parse time in
~2 ms and never made a network call. Two unrelated bugs, the second hiding the
first; **push was dead for two months** while `cron.job_run_details` said
`failed` in a table nobody reads. The 401 was the real defect and it was a
**secret**, not a mechanism: the body was `{"error":"unauthorized"}`, which is
push-send's *own* refusal at `index.ts:202`, not Supabase's platform JWT
rejection — so the request reached the function and `x-cron-token` ≠
`CRON_TOKEN`. Proven the day it was fixed: the same call with a matching token
returned **200** and `{"mode":"full","subscriptions":7}`. §9b cannot create the
job (it needs the token, and a secret is never committed), so it makes a broken
one impossible to miss: a job mentioning push-send that is **not** a
`net.http_post` call aborts with `errcode 22023`. Correct and absent jobs are
both reported; missing pg_cron is guarded, not fatal.

**`config/README.md` §6** documents the whole procedure: the two halves that must
agree, creating and rotating the job, **`verify_jwt` must be OFF for push-send**
(there is no `supabase/config.toml`, so that setting is not reproducible from
source), the feed-poll coupling that can abort a run before the send loop, the
YouTube secrets video announcements need — and the trap that cost two months:
**`cron.job_run_details` reports `succeeded` the instant `net.http_post` QUEUES
the request, before the function answers, so `net._http_response` is the only
honest check.**

3 files, +641/-19. **No dependency, lockfile, CSP, workflow or design change.
`npm install` is NOT needed. No client behaviour changed at all.**
**sha256:** e719286ae834c8e1fb430ccc1bee42d9ae4ed6ec060121f33f0ed64ea86b66c1
**Size:** 51,442 bytes · **Subject:** `Phase 1 correction 3: reproduce production's constraints exactly, drop the permissive anon policies, and make a broken push cron impossible to miss`
**Base:** the owner's HEAD after applying correction 2 (their tree
`f6d027e68ef8801a0f436230aa0b3f73fcd644b9`). A **FOURTH** commit on top of the
three they already have — none rewritten, precisely because they were applied.

**⚠ NO TREE HASH IS ANNOUNCED THIS ROUND, DELIBERATELY.** Correction 2 announced
one and it was wrong: a whole-tree hash can only be predicted from a *complete*
copy of the owner's repo, and the sandbox base was a snapshot from before he
deleted 76 files (70 of the 72 tracked `.patch` archives, `superseded/`,
`r70work/`, `diagnostics/`, `AUDIT-2026-10-16.md`, `RESTORE.sh`). It read like
verification and verified nothing. **Blob hashes are the check from now on** —
content-addressed and path-independent, so they are comparable across repos
without knowing anything about his:

    a939da6576d1a6dd6860583ddd138b15d5a38c6c  supabase/migrations/0004_push_and_hardening.sql
    7e6d047f35f3d1e53312b4039b681125b0f863e8  tests/migration-0004.test.js
    c869aca19628eb850db006af466684aab6d4969e  config/README.md

**Files:** `0004_push_and_hardening.sql` (1022 → **1298** lines; §1/§2/§3 slimmed
to production's five constraints, new §3b opt-in, §4 policy drops, §7/§8 TRUNCATE
revokes, new §9b, §10 gained five verification queries) ·
`tests/migration-0004.test.js` (55 → **60** guards) · `config/README.md`
(220 → **346** lines, new §6).

**Verified against the live database, not inferred — Phase 1 items now CONFIRMED:**
RLS `rowsecurity=true` on all three push tables · **zero `anon` grant rows** on all
three · all three `*_admin_select` policies `cmd=r using=is_admin()` for
authenticated · all three RPCs **and** `is_admin()` `security_definer=true` with
`config=search_path=public` · `seva_signups` anon INSERT revoked and
`seva_signups_public_insert` gone · `messages_lang_len` (≤16) and
`messages_source_len` (≤500) present · `messages_public_insert` exactly
`check=(status='new' AND read_at IS NULL AND replied_at IS NULL)` ·
`16484=anon`, `16485=authenticated`.

**Gates:** eslint exit 0 · node 61 files / **873** tests · DOM 10 files / 94 tests
· `tests/migration-0004.test.js` **60/60** · `vite build` clean with asset hashes
**unchanged** (`index-B9HdToSV.css` 60.50 kB, `AdminApp-BfkjmtKi.js` 24.06,
`dist-DvjAMUvs.js` 214.18, `index-t5JBx-bj.js` 332.15). Replayed **3×** applying
all four patches in his real order onto a fresh clone of Round 83 — `git am` clean
every time, all three files byte-identical to the working tree. Replayed again
onto a mirror of his **actual pruned tree** (186 files) — clean, identical.
**CRLF gate:** fresh clone, `core.autocrlf=true`, 156 files converted to `\r\n` on
disk, `git add --renormalize .`, `git am` clean, then the **full suite re-run
against those CRLF sources** — eslint 0, node 61/873, DOM 10/94, DOM shuffled
10/94, build hashes identical. Clean `npm ci`, no lockfile change. Patch contains
no forbidden path and no secret — including the cron token that was exposed in
chat, zero occurrences.

**Eight new mutations, baseline-first, 8/8 caught, each failing exactly one named
test:** turning the twelve optional limits on by default · removing one policy
drop · recreating a permissive anon policy · dropping the TRUNCATE revoke ·
**WIDENING the TRUNCATE revoke beyond what was approved** · downgrading §9b's
exception to a notice · breaking §9b's pg_cron existence guard · restoring an
unreachable `is null or` branch.

**Also fixed this round, in the owner's database rather than in the repo:** the
`push_subscribe` / `push_unsubscribe` ambiguity (SQLSTATE 42702) was applied by
hand as a standalone `create or replace` block, and **row 52 —
`https://wns2-pn1p.notify.windows.com/…` — is his Windows device, stored for the
first time**. The three anon policies were dropped by hand and confirmed gone.
The cron job was rebuilt as `net.http_post` and **confirmed working
end to end**: jobid 12, `command_chars=352`, `token_chars=64`, a manual call
using the job's *own stored* token returned 200, and then the **automatic tick at
2026-12-04 14:30:00.110757 returned 200 `{"mode":"full","subscriptions":7}`** —
seven devices now, six before row 52. `enqueued:0`, `queued:0`, `delivered:0`
because the outbox had nothing pending, exactly as predicted.

The first rebuild (jobid 11) did **not** work and is worth recording as the
failure mode: its command was 308 characters, so the token in it was 20
characters, while a manual test at 14:02:05 returned 200 — proving the string
typed into the job and the string in the `CRON_TOKEN` secret were different
values. Both automatic ticks (14:10, 14:20) returned 401. The fix was to
generate one token into Notepad, paste it into the secret and into the job from
that same window, and then **verify by extracting the token back out of
`cron.job` and firing that** rather than retyping it —
`substring(command from 'x-cron-token'',\s*''([^'']+)''')`. A check that reads
the stored value cannot drift from it.

That technique is **not** in the sealed patch — correction 3 was cut before it
was learned, and `config/README.md` §6 as sealed only says to fire the inner
`net.http_post` by hand, which still requires typing the token and so can still
drift. It belongs in §6 and goes in the next round; re-sealing an already-applied
round is forbidden, so whether it lands there depends on whether correction 3 has
been applied yet.

**Still open, reported not fixed:** **video announcements have never worked** —
`push_feed_state` has a `blog` row from 2026-10-10 and no `video` row, so
`YOUTUBE_API_KEY` is unset or `YOUTUBE_CHANNEL_ID` fails `^UC[\w-]{10,}$` ·
`pollFeed()` runs **before** the send loop with no try/catch, so a network-level
feed failure aborts the run and nothing is delivered — announcement delivery is
coupled to Blogger and YouTube being reachable · rows older than the sender's
7-day `created_at` window are never sent **and** never marked sent, so they sit
invisible at `sent_at is null` forever · `sent_at` is stamped after one attempt
with **no retry**, so a device that misses a row never gets it · curated fallback
expires **2026-12-18** · `api/gallery-sync.js:328-337` accepts the cron secret as
`?secret=` · 0004 §6b decision · whether to widen the anon revokes on
`messages`/`seva_signups` past TRUNCATE.

**Rollback:** `git revert` this commit (then `2dfd00b`, `f37ab37`, and the Round 83
commit). Every section carries its own `-- ROLLBACK` note, now including the three
policies §4 drops and the twelve constraints §3b offers. §9's note still warns
that `push_queue_program` pre-existed in production, so dropping it there removes
a live feature.

**Honest limit:** no `psql`, `postgres` or `initdb` in this sandbox, so **0004 has
still never been executed anywhere.** §9b in particular has never met a real
`cron.job`. Its logic is reasoned from pg_cron's documented behaviour and from the
owner's `cron.job` / `cron.job_run_details` / `net._http_response` dumps — which is
better evidence than inference, but it is not execution.

# CHARTER A · PHASE 1 CORRECTION 2 — APPLIED AND VERIFIED (2026-12-04), SUPERSEDED BY CORRECTION 3 — THE AMBIGUITY THAT REACHED PRODUCTION, AND A SCHEMA I INVENTED INSTEAD OF READING

**What:** four things were wrong, and all four were found by your device and your
dumps rather than by any gate. They share one root cause: 0004 was written by
**inferring** the schema and the SQL semantics instead of reading them, and
`create table if not exists` is a **silent no-op** on a table that already exists —
so every divergence was invisible until something actually ran against it.

**1. `column reference "endpoint" is ambiguous` (SQLSTATE 42702) — the 400 you saw.**
Inside a plpgsql body, `on conflict (endpoint)` is parsed as an *expression*, and
`endpoint` is also this function's **parameter** name, so Postgres refuses to guess.
Copying inputs into `v_` locals does **not** help: a conflict target has to name the
column bare and cannot be qualified. Replaced with insert-then-update-on
`unique_violation`, which keeps round 34's real fix intact — both statements run
inside a `SECURITY DEFINER` function as the table owner, where RLS does not apply, so
the update that anon was refused now succeeds. Still one request from the browser,
still atomic.

The same bug sat in `push_unsubscribe`'s `DELETE`, **unreached only because nobody had
pressed "Disable"**. A bug on a path nobody has exercised is still a bug, so the whole
class was swept: every value is a `v_` local, every `WHERE` reference is
alias-qualified, and all three functions carry `#variable_conflict use_column` as the
**first line of the body** to cover identifier lists — an `INSERT`'s column names, an
`UPDATE`'s `SET` targets — where I could not prove which construct had thrown.

**2. The schema now matches the one actually running.** Your dumps: `id` is **bigint**,
not uuid; `title_en`/`title_kn` are **NOT NULL DEFAULT** the site name, not nullable;
the unique index is **`push_outbox_pending_dedupe (kind, dedupe) WHERE sent_at IS
NULL`**, not an invented `push_outbox_dedupe_unsent (dedupe)`. That index is
load-bearing, not cosmetic — production's trigger does `on conflict (kind, dedupe)`,
which infers against it, and without it the insert fails with "there is no unique or
exclusion constraint matching". The nullable titles were worse: `push_queue_program()`
inserts only `(kind, dedupe, data)`, so a **fresh database built from my version would
have queued every program row with no title at all**. `push_custom`'s dedupe is now
`'custom:' || epoch-ms` to match your live rows (`custom:1792517868973`) — the outbox is
a log a human reads.

**3. Your trigger is adopted verbatim instead of my second one.** You already had a
working `push_queue_program` on `events`. My invented `queue_program_push()` was worse
three ways: raw `timestamptz` instead of `starts_at::date::text` (a timezone offset
could render the wrong day); skip-on-duplicate instead of updating the row (leaving
**stale wording queued**); and a guard on `sent_at is null` instead of `is not null`
(so it would **re-announce an already-sent program on any later edit**). Production also
filters more cheaply — `UPDATE OF starts_at` and `WHEN (new.published IS TRUE)` live in
the trigger definition and apply *before* the function is called. 0004 now commits your
function and trigger exactly as they are and drops my own abandoned objects — trigger
first, then function, since a trigger cannot outlive the function it calls. Both drops
are `if exists`, so running them by hand beforehand is harmless.

My collision detector was also wrong: it emitted a `NOTICE` and then **created the
duplicate anyway** — advice after the damage, in output nobody reads. It now checks
first and stands down, and detection deliberately over-matches, excluding only the two
trigger names expected on `events`.

**4. `src/utils/supabase.js`'s comment no longer claims the SQL does something it does
not** — it described `ON CONFLICT` running inside the definer, true of a draft that
never reached production.

3 files, +432/-166. **No dependency, lockfile, CSP, workflow or design change.
`npm install` is NOT needed.** No client behaviour changed at all.
**sha256:** e9a51d357c0c508905d7b4dd80d27185b85a000a8456ad96cc9f7a2413f7d6b9
**Size:** 50,853 bytes · **Subject:** `Phase 1 correction 2: fix the ambiguity that reached production, and stop inventing a schema and a trigger that production already has`
**Base:** your commit **`2dfd00b`** (tree `7bf22cd204362d36c72a3217a7443dcb51f2e82f`).
A **THIRD** commit on top of the two you already have — neither is rewritten, precisely
because you applied them.

**Files:** `supabase/migrations/0004_push_and_hardening.sql` (sections 1, 2, 5 and 9;
900 → 1006 lines) · `tests/migration-0004.test.js` (46 → 53 guards) ·
`src/utils/supabase.js` (**comment only** — 21 lines of prose, zero executable change).

**Found by:** your panel showing `http-400: column reference "endpoint" is ambiguous`,
your new WNS subscription JSON with **no matching row** in `push_subscriptions`, and
your column/index/trigger dumps. Your device is **WNS** (`wns2-pn1p.notify.windows.com`)
and the table held only apple ×1 and fcm ×5 — it was **never stored**, which is why "6
of 6 accepted" meant nothing: that counts DB rows, not the device being watched.

**Gates:** eslint 0 · node 61 files / **866** tests · DOM 10 files / 94 tests ·
`tests/migration-0004.test.js` **53/53** · `vite build` clean with asset hashes
**unchanged** (`index-B9HdToSV.css` 60.50 kB, `AdminApp-BfkjmtKi.js` 24.06,
`dist-DvjAMUvs.js` 214.18, `index-t5JBx-bj.js` 332.15) — nothing browser-facing moved.
Replayed **3×** by applying all three patches in sequence to a fresh clone — exactly
your state — `git am` clean every time, tree
`41984fb227fa29a080d197cf69c8ff007c3d27f2` every time, all three files byte-identical
to the working tree. **CRLF gate:** a fresh clone with `core.autocrlf=true`, 224 files
converted to `\r\n` on disk, `git add --renormalize .`, then all three patches — clean,
identical tree, and the **full suite re-run against those CRLF sources**: eslint 0,
node 61/866, DOM 10/94, DOM shuffled 10/94, build hashes identical. Clean `npm ci`,
no lockfile change.

**Mutation-tested baseline-first, 7/7 caught, each failing exactly one named test:**
restoring `on conflict (endpoint)` · dropping `#variable_conflict` from
`push_unsubscribe` · un-qualifying the `DELETE` · renaming the adopted function back to
the invented one · flipping `sent_at is not null` to `is null` · storing the raw
timestamp instead of the date · dropping `WHEN (new.published IS TRUE)`.

**Honest limit:** there is no `psql`, `postgres` or `initdb` in this sandbox, so **0004
has still never been executed anywhere**. The 42702 fix is reasoned from your error text
and from how plpgsql resolves names — not from running it. That is exactly how the
previous three defects escaped, so treat the first `push_subscribe` call as the real
test and tell me what it says.

**Rollback:** `git revert` this commit (then `2dfd00b`, then `f37ab37`). Section 9's
`-- ROLLBACK` note now warns that `push_queue_program` **pre-existed in production**, so
dropping it there removes a live feature.

# CHARTER A · PHASE 1 CORRECTION — APPLIED AS THE OWNER'S COMMIT 2dfd00b, PUSHED — is_admin() READS auth.users, NOT A CLAIM THAT DOES NOT EXIST

**What:** section 6 of migration 0004 hardened `is_admin()` with two conditions
and one of them was inert. It checked `claims ->> 'email_verified'`, but a
Supabase **access** token has no such claim — that field belongs to the OIDC ID
token and the UserInfo endpoint, which PostgREST never sees. Written to
tolerate a missing claim so that it could not lock anyone out, it failed open:
it passed for everybody and protected nothing, while reading exactly like
protection. The confirmed-email requirement now reads
`auth.users.email_confirmed_at` inside the definer function. The
`app_metadata.provider = 'google'` half was already sound and is unchanged.

Two guards were added, because reading a second schema introduces two new ways
to lock the committee out of its own dashboard: guard 1 aborts the migration if
the owning role reads zero rows from `auth.users` (a permission error is loud;
RLS filtering the read to nothing is silent, and then every admin is refused
with no error anywhere), and guard 2 names every admin the new gate will refuse.
3 files, +178/-27. **No dependency, lockfile, CSP, workflow or design change.
`npm install` is NOT needed.**
**sha256:** ff31486e0e53e1aa3720f6b05de72b0a0de21ff6cd96a95ba7767ce774024cc6
**Size:** 19,074 bytes · **Subject:** `Phase 1 correction: is_admin() reads auth.users, not a claim that does not exist`
**Base:** your Phase 1 commit `1c8486d`. A **SECOND** commit on top of it — the
commit you already have is NOT rewritten, precisely because you had applied it.

**Files:** `supabase/migrations/0004_push_and_hardening.sql` (section 6
rewritten; 812 → 900 lines) · `tests/migration-0004.test.js` (44 → 46 guards) ·
`config/README.md` (the Auth section now says the check reads `auth.users`, and
why the token cannot be used, so the claim version is not reinstated from the
docs).

**Found by:** the pre-flight query failing with
`column u.email_verified does not exist`. Nothing had reached the database —
`auth.users` has no such column either, which is the same mistake twice.

**Checked against your project before sealing:** both rows in `public.admins`
are `provider = 'google'` with a confirmed email, so nobody loses access;
`auth.users` returned 3 rows, so guard 1 passes instead of aborting.

**Gates:** eslint 0 · node 61 files / 859 tests · DOM 10 files / 94 tests ·
`vite build` clean, asset hashes **unchanged** from phase 1 (nothing
browser-facing moved). Replayed 3× by applying BOTH patches in sequence to a
fresh clone — exactly your state — `git am` OK both times, tree
`7bf22cd204362d36c72a3217a7443dcb51f2e82f` every time, all 7 phase-1 files
byte-identical to the working tree. Clean `npm ci` (322 packages, no lockfile
drift) in a replay tree passes every gate. CRLF gate: 229 files converted, both
patches OK, **identical tree hash**, all four gates green with the three changed
files at 900/900, 657/657 and 220/220 CRLF lines.
**Not verified:** still no Postgres here, so the SQL has NOT been executed. The
46 guards prove the properties it was written to have. Five deliberate
weakenings of the new section 6 each failed the right test; two earlier mutation
attempts were discarded as non-mutations — one left two of three notices intact,
one left the structural count unchanged — and rewritten before being counted.

**CORRECTED PRE-FLIGHT QUERY (phase 1 step 4 — the one that errored):**

```sql
select a.email,
       u.email_confirmed_at,
       u.raw_app_meta_data ->> 'provider' as provider,
       case
         when u.id is null then 'NEVER SIGNED IN'
         when coalesce(u.raw_app_meta_data ->> 'provider','') <> 'google'
              then 'NOT GOOGLE - loses admin rights'
         else 'ok'
       end as verdict
  from public.admins a
  left join auth.users u on lower(u.email) = lower(a.email)
  order by a.email;
```

Already run on 2026-09-29: both admins `ok`. The rest of the phase 1 runbook —
steps 5 to 10 — is unchanged, except that step 5 now applies the corrected
`0004`, and its output should contain **no** `ADMIN WILL BE REFUSED` notice. If
one appears, stop and send it to me.

# CHARTER A · PHASE 1 — APPLIED LOCALLY (2026-09-29), SECTION 6 SUPERSEDED BY THE CORRECTION ABOVE — DATABASE SECURITY AND REPRODUCIBILITY

**What:** the five Phase 1 items and nothing else. The push schema, which has
run in production since rounds 29/33/35 but was never committed, is now
migration `0004`; the anon key loses its write access to `push_subscriptions`
and writes through two SECURITY DEFINER RPCs instead; `seva_signups` stops
accepting public rows; `messages` gains the two length checks 0001 missed and a
locked-down public insert; `is_admin()` requires a verified Google session; and
no source file points at TRANSFER-NOTES any more.
7 files, +1816/-70. **No dependency, lockfile, CSP, workflow or design change.
`npm install` is NOT needed.**
**sha256:** b68a422b803e6c80fc3dae02677c4120ace817dd744aebe20a59026d34e9dcd1
**Size:** 106,439 bytes · **Subject:** `Phase 1: migration 0004 — push schema committed, anon writes revoked`
**Base:** your current HEAD, with Round 83 applied and pushed. A NEW commit on
top; nothing already applied was amended or re-sealed.

**New files:** `supabase/migrations/0004_push_and_hardening.sql` (812 lines,
ten sections, a rollback note per section, a verification section at the end) ·
`tests/migration-0004.test.js` (44 guards).
**Changed:** `src/utils/supabase.js` (RPC transport, one round trip instead of
POST-then-PATCH) · `src/admin/views/PushAdmin.jsx` (two error strings now name
the migration) · `config/README.md` (run every migration in order; the Auth
provider settings item 4 requires) · `src/utils/supabase.test.js` (+11
behavioural tests) · `tests/push.test.js` (the pinned assertion rewritten, +1).

**⚠ THIS PHASE NEEDS SQL RUN BY HAND IN SUPABASE.** Applying the patch alone
changes nothing in the database. The runbook for it is in this round's reply,
and section 6 of the migration carries a lockout warning with the exact query
to run BEFORE you apply it.

**Gates:** eslint 0 · node 61 files / 857 tests · DOM 10 files / 94 tests
(94/94 shuffled) · `vite build` clean (`AdminApp-BfkjmtKi` 24.06 kB,
`index-t5JBx-bj` 332.15 kB, CSS `index-B9HdToSV` 60.50 kB unchanged,
`dist-DvjAMUvs` 214.18 kB unchanged). Replayed 3× from a fresh clone: `git am`
OK, tree `cdcf6cf3c56199c188ddbffe8aa4f6b5bab5f6cb` every time, all 7 files
byte-identical to the working tree. Clean `npm ci` (322 packages, no lockfile
drift) in a replay tree passes every gate. CRLF gate: 229 files converted,
`git am` OK, **identical tree hash**, all four gates green again in that tree
with the new files at 812/812 and 601/601 CRLF lines.
**Not verified:** there is no Postgres here, so the SQL has NOT been executed.
The 44 guards prove the properties it was written to have, not that it runs —
six deliberate weakenings of the migration each failed the right test, and the
replay gate caught one bad assertion of mine before sealing (it required the
untracked TRANSFER-NOTES.md to exist, which no fresh clone has).

**STOP after applying and verifying. Phase 2 (CSP) waits for "go phase 2".**

# ROUND 83 — APPLIED, VERIFIED AND PUSHED (2026-12-04) — FOUR CODE FIXES FROM THE POST-82 AUDIT

**What:** one consolidated patch, four independent defects, each with a
behavioural test that fails against the Round 82 source and passes against this
one. 9 files, +770/-9: five production files and four new test files.
**No dependency, lockfile, CSP, migration, workflow or design change.**
`npm install` is NOT needed.
**sha256:** 5f8581573613709a4597d7c72b0acc767bda283feb7ea83055d46991d5e308dd
**Size:** 42,212 bytes · **Subject:** `Round 83 — four code fixes: the admin gate, JSON-LD escaping, footer directions, and a leaked auth subscription`
**Base:** your current HEAD `0cb4569` (Round 82 `dee8ff1..0cb4569`). A NEW
commit on top; nothing amended or re-sealed.

**Production files:** `src/admin/client.js` (1) · `src/utils/events.js` +
`src/components/EventsView.jsx` (2) · `src/App.jsx` (3) ·
`src/admin/useAdminSession.js` (4).
**Test files (all new):** `tests/round83-admin-gate.test.js` (13) ·
`tests/round83-jsonld.test.jsx` (11) ·
`tests/dom/admin-session-interactions.test.jsx` (8) ·
`tests/dom/footer-directions-interactions.test.jsx` (6).

**⚠ SEVERITY CORRECTION ON FIX 1 — read this before reviewing.** The audit that
proposed it could not see the RLS policies. `supabase/migrations/0001_init.sql`
is in the repo, and `admins_select` is already scoped to the caller
(`using (public.is_admin() or lower(email) = public.current_email())`), so
`checkAdmin` was **NOT exploitable as shipped** — it worked by accident of a
correct policy. Fix 1 is therefore HARDENING, not a vulnerability fix: the
function's name and doc comment claim a membership check, and it now performs
one. If you would rather not carry a non-defect fix, reverting
`src/admin/client.js` and `tests/round83-admin-gate.test.js` alone is clean —
the other three fixes do not depend on it.

The audit's proposed `.eq("email", email)` would have been a REGRESSION and was
not used: `admins.email` is plain text with no normalisation, so `.eq` compares
case-sensitively in Postgres and would lock out a row typed as `Asha@Gmail.com`,
while `.ilike` would treat the `_` in an ordinary address as a wildcard. The
comparison is done in JS, case-insensitively, mirroring `is_admin()`. The read
is also `.order("email").limit(64)` instead of `.limit(1)`, because for a person
who IS an admin the policy's `is_admin()` branch is true for EVERY row, so a
one-row read could return a colleague's and lock a real admin out.

**Counts after apply:** node suite **60 files / 801 tests** (777 + 13 + 11),
DOM suite **10 files / 94 tests** (80 + 8 + 6).

**Gates run:** lint 0 problems · node 60/801 · DOM 10/94 with 0 DOMException
noise, and 94/94 again under `--sequence.shuffle` · build green
(`AdminApp-mhcdOJ4A.js` 24.04 kB, `index-p6jsiub_.js` 332.15 kB,
`index-B9HdToSV.css` 60.50 kB unchanged, `dist-DvjAMUvs.js` 214.18 kB unchanged,
`dist/index.html` 9.11 kB) · clean `npm ci` replay on a post-am tree, 322
packages, no lockfile drift, all four gates re-run there · am-replay x3, each
tree-identical (`3c3bd117…`) and all 9 files byte-identical to live · CRLF
simulation, **225 files converted** → node 801 + DOM 94 + lint 0 + the SAME
asset hashes (only `dist/index.html` goes to 9.31 kB, the usual CRLF delta).

**Before/after proof, per fix:** every new test file was run against the
pre-fix Round 82 source in a scratch tree. Admin gate 2 of 13 fail there
(membership, and finding your own row among the whole allowlist); JSON-LD 3 of
11 fail (the block truncates and `<meta http-equiv` lands in the markup);
DOM 8 of 14 fail (4 unsubscribe, 4 directions). The tests that pass in BOTH pin
behaviour this round deliberately did not change.

**Not verified anywhere:** no browser was run, and nothing here is a measured
runtime observation. happy-dom has no layout engine and no CSS cascade, so the
directions test proves which venue the href is BUILT FROM, not that the link
renders or that Google Maps accepts the query. The RLS reasoning is read from
the migration file, not observed against a live database — the
`select policyname, roles, cmd, qual from pg_policies where tablename='admins'`
check is still worth running once yourself.

**Rollback:** `git revert <this commit>` — one commit, 9 files, no
dependencies, no config, nothing to reinstall.

# ROUND 82 — APPLIED AND PUSHED ON THE OWNER'S MACHINE (2026-12-04, all four gates verified on Windows) — ONE PATCH FOR ALL SIX SAFARI/iOS FINDINGS PLUS THE CONTACT FORM

**Owner transcript, verified line by line.** Base HEAD before applying was
`dee8ff1` "Round 81.1: refresh the delivery artifact", with `febaa09` (the 81.1
code commit) beneath it and `origin/main` already AT `dee8ff1`. Working tree
clean. This settles both baseline questions from the round report:

- **Round 81.1 WAS committed and WAS pushed.** Its artifact commit is `dee8ff1`.
  My report had flagged it as "unconfirmed" from an incomplete transcript — the
  owner's earlier closing line ("pushed too") was correct and my flag was wrong.
- **The node baseline really is 730, not the 729 the charter §10 expected**
  (729 + the one guard 81.1 added). After this round it is **777**.

`certutil` before the copy printed the 81.1 hash `6fc2165d…3dfe` (the tracked
root artifact was still 81.1's, as expected); after copying the fresh download
it printed **`46b5f6da71af0a3e418fdb0f3e53199bcc0655a114498976366cd9092925ea6a`**
— an exact match. `git am` exit **0**, "Applying: Round 82 — Consolidated
Safari/iOS Compatibility and Frontend Reliability". `git diff --stat HEAD~1 HEAD`
= **11 files, +1414/-41**, matching the sealed patch file for file.

**Gates on the owner's Windows box (node/npm as installed there):**
`npx eslint .` exit 0, no output · `npm run test:node` exit 0 = **58 files / 777
tests**, with `round82-safari.test.js (30)` and `round82-sw-caching.test.js (17)`
both present and passing · `npm run test:dom` exit 0 = **8 files / 80 tests**
(`contact-interactions` 14, `navigation-interactions` 18, `reveal-interactions` 9)
and **not one DOMException anywhere in the output** · `npx vite build` exit 0 with
`index-B9HdToSV.css` 60.50 kB, `AdminApp-jDySmGwy.js` 23.93 kB,
`dist-DvjAMUvs.js` 214.18 kB, `index-DKSvPWuI.js` 332.10 kB — all four exactly as
predicted — and `dist/index.html` **9.31 kB**, the usual CRLF-checkout delta
(9.11 kB in an LF tree); `index.html` carries no content hash and Vercel builds
from its own Linux checkout of the normalized bytes.

**Artifact commit `0cb4569`** "Round 82 artifact: consolidated Safari/iOS patch"
(1 file, +1690/-85 — the root patch replaced 81.1's), then
**pushed `dee8ff1..0cb4569 main -> main`**. Vercel picks it up through the r78
gated pipeline.

**One wrinkle worth remembering:** `git add omkar-ux-redesign.patch` warned
"LF will be replaced by CRLF the next time Git touches it". Harmless here — the
stored blob keeps LF and `git am` normalizes either way — but it means a patch
file checked out fresh on Windows will NOT hash to the sha announced in a round
report. Always take the patch from the preview chip (served LF from the Linux
sandbox), never from a Windows working copy, if the hash is being compared.

**Still unverified, and deliberately not claimed:** S3's cache speed-up, S5's
compositing, S6's iOS touch lock, and the S1/S4 "not a defect" verdicts are
argued from the specs and the source. happy-dom has no layout, no cascade, no
paint and an IntersectionObserver that never fires. No Safari or WebKit run
exists for any part of this round.

**What:** one consolidated patch, as the charter required — no per-finding
patches. 11 files, +1414/-41: five production files and six test files.
**No dependency changed, no lockfile change** — `npm install` is NOT needed.
**sha256:** 46b5f6da71af0a3e418fdb0f3e53199bcc0655a114498976366cd9092925ea6a
**Size:** 82,636 bytes · **Subject:** `Round 82 — Consolidated Safari/iOS Compatibility and Frontend Reliability`
**Base:** your current HEAD after Round 81.1 (Round 81 `77ab651` + artifact
`b7ef618` + the 81.1 artifact commit). A NEW commit on top; nothing is amended.

**Production files:** `src/App.jsx` (S2 reveal), `src/components/Header.jsx`
(S6 scroll restore), `src/components/ContactView.jsx` (§8 validation),
`src/styles.css` (S5 shimmer + S6 touch lock), `public/sw.js` (S3 caching).
**Test files:** `tests/round82-safari.test.js` (new, 30), `tests/round82-sw-caching.test.js`
(new, 17), `tests/dom/reveal-interactions.test.jsx` (new, 9),
`tests/dom/navigation-interactions.test.jsx` (+6), `tests/dom/contact-interactions.test.jsx`
(+2), `tests/dom/setup.js` (+9 lines of teardown).

**Per-finding:** S1 investigated, NOT a defect, left unchanged. S2 confirmed,
fixed. S3 confirmed, fixed narrowly. S4 investigated, NOT a defect, left
unchanged. S5 fixed on three of four sites (the fourth cannot take a
pseudo-element), and it also fixes a real reduced-motion omission. S6 confirmed,
fixed in two halves. §8 confirmed, fixed — and `noValidate` was evaluated and
REJECTED because it would have switched off the native email format check.
§9 reviewed, not justified, left unchanged.

**Counts after apply:** node suite **58 files / 777 tests** (730 + 30 + 17),
DOM suite **8 files / 80 tests** (63 + 9 + 6 + 2).

**Gates run:** lint 0 problems · node 58/777 · DOM 8/80 with 0 DOMException
noise · build green (`index-B9HdToSV.css` 60.50 kB, `index-DKSvPWuI.js`
332.10 kB, `AdminApp-jDySmGwy.js` 23.93 kB, `dist-DvjAMUvs.js` 214.18 kB
unchanged, `dist/index.html` 9.11 kB) · clean `npm ci` replay on a post-am tree,
322 packages, no lockfile drift, all four gates re-run there · am-replay x3,
each tree-identical (`4a843d75…`) and all 11 files byte-identical to live ·
CRLF simulation, **222 files converted** → node 777 + DOM 80 + lint 0 + the SAME
bundle hashes (only `dist/index.html` goes to 9.31 kB, your normal CRLF delta) ·
DOM suite also run with `--sequence.shuffle`, 80/80.

**Two defects of my own that the gates caught, both in tests, both fixed before
sealing.** (1) A CSS slice bounded by the wrong selector swallowed two
neighbouring rules, so a `not.toContain("position: relative")` assertion failed
on legitimate code; the slice is now bounded by the first closing brace.
(2) One assertion spanned a line break, so on a CRLF checkout it FAILED — and a
neighbouring NEGATIVE assertion (`not.toContain(" required\n")`) passed
VACUOUSLY, testing nothing. Line endings are now normalised in the file's shared
reader. The CRLF gate is what found this; it was not a theoretical risk.

**One shared-infrastructure fix, needed by these tests but good for all of
them:** `tests/dom/setup.js` now clears `window.location.hash` in teardown. App
writes the active view into the hash and `tabFromHash` reads it on mount, so a
test that clicked through to Events left `#/events` behind and the NEXT tests
silently rendered the Events view — correct counts, wrong page.

**Rollback:** `git revert <this commit>` — one commit, 11 files, no
dependencies, no config, nothing to reinstall.

# ROUND 81.1 — APPLIED ON THE OWNER'S MACHINE (2026-12-03, all gates verified; artifact commit + push still pending) — THE DOM SUITE STOPS SHOUTING ABOUT A FONT IT WAS NEVER GOING TO FETCH

**What:** one setting in `tests/dom/vitest.config.js`, plus one guard that pins
it. 2 files, +43/-0. **No production source changed, no dependency changed, no
lockfile change** — `npm install` is NOT needed this round.
**sha256:** 6fc2165dd827b987819dd07ef002c8a96782828f800e701094faa06ed7273dfe
**Size:** 5,016 bytes · **Subject:** `Round 81.1: stop happy-dom printing a DOMException for the stylesheet it refuses to load`
**Base:** your current HEAD `b7ef618` (Round 81 `77ab651` + its artifact commit).
This is a NEW commit on top — it does not amend or supersede either.

**The noise you reported, explained:** happy-dom ships `enableCSSFileLoading:
false`, so it refuses external stylesheets by default — correctly, and it makes
no request. Its companion default `handleDisabledFileLoadingAsSuccess: false`
then makes it `console.error(new DOMException(...))` and fire an `error` event
on the link instead of a `load` event. `src/App.jsx` appends exactly such a link
(the `#kn-fonts` Noto Sans Kannada `<link>`) whenever Kannada is chosen, so the
language tests printed **six** stack traces per run — on a suite that was
passing. Turning the setting on is happy-dom's supported remedy, and it is also
the honest model of production: the link IS added to the document; there is
simply nothing to fetch in a test.

**This was NOT your machine.** I reproduced it here: the unpatched Round 81 tree
prints the same six DOMExceptions from the same frame
(`HTMLLinkElement.js:380`). My Round 81 gate greps filtered on
`Test Files|Tests |FAIL` and never showed stderr, so I reported the suite as
clean without having looked. That verification gap is mine, and it is corrected
here.

**Nothing is suppressed.** External CSS stays disabled (`enableCSSFileLoading`
is deliberately NOT set), JS loading and evaluation stay off, and the network
blocker in `tests/dom/setup.js` still fails any test that attempts a request.
The new guard pins the camelCase key — vitest forwards
`environmentOptions.happyDOM` into `new Window({ settings })`, and a
`"happy-dom"` key would be silently ignored — and forbids the setting growing
into `enableCSSFileLoading` / `enableJavaScriptEvaluation`.

**Counts after apply:** node suite **56 files / 730 tests** (729 + 1 new guard),
DOM suite **7 files / 63 tests**. Before: 6 DOMExceptions per DOM run. After: 0.

**Gates run:** lint clean · node 56/730 · DOM 7/63 with 0 noise · build green
with **byte-identical bundle hashes** (`index-BjE2Pn3J.js` 331.56 kB,
`index-2eoY30z_.css`) · am-replay x3 tree-identical (manifest `f91289e9...`) ·
clean `npm ci` replay on a post-am tree (322 packages here, 320 on your Windows
box — pre-existing platform difference in optional native binaries; this patch
touches neither `package.json` nor the lockfile) · CRLF simulation, 222 files
converted → node 730 + DOM 63 + lint 0 + same bundle hashes · before/after
proved on byte-identical trees: base = 6 DOMExceptions / 63 passing, patched =
0 / 63 passing · DOM suite run 3x and node 2x on the live tree, no flake.

**Owner-verified on Windows (node v22.23.5 / npm 10.9.9):** base confirmed
`b7ef618`; `certutil` sha matched `6fc2165d...3dfe` exactly; `git am` exit 0;
`git diff --stat HEAD~1 HEAD` = 2 files, +43; `npx eslint .` exit 0;
`npm run test:node` = **56 files / 730 tests**, with
`round81-dom-tier-guards.test.js (10 tests)` present; `npm run test:dom` =
**7 files / 63 tests** and **not one DOMException in the output** — the noise is
gone at the source; `npx vite build` = all four asset hashes identical
(`index-BjE2Pn3J.js` 331.56 kB, `index-2eoY30z_.css` 60.19 kB,
`AdminApp-CB1v5Fv0.js` 23.93 kB, `dist-DvjAMUvs.js` 214.18 kB).
Their `dist/index.html` is **9.31 kB** where my LF tree gives 9.11 kB — that is
the Windows CRLF checkout, reproduced here exactly by the CRLF simulation
(9.31 kB), and `index.html` carries no content hash. Vercel builds from its own
Linux checkout of the LF-normalized repo bytes, so the deployed `index.html` is
unaffected. Pre-existing, not a regression from this round.

**Two runbook defects, both mine, both harmless here:** (1) I printed a literal
`cd <your repo>` placeholder, which PowerShell rejects — `<` is a reserved
operator; future runbooks give the real path or omit the line. (2) I put
"then re-download" inside a *comment* on the `Remove-Item` line, so the next
command ran before the file existed and `certutil` / `git am` failed with
ERROR_FILE_NOT_FOUND. Nothing partial happened: `git am` failed before opening
the file, so no am session was created, and the
`git diff --stat HEAD~1 HEAD` run at that point simply showed the pre-existing
`b7ef618` artifact commit. A download step is now its own numbered step with a
hard STOP after it.

**Rollback:** `git revert <this commit>` — two test-config files, nothing else.

# ROUND 81 — APPLIED ON YOUR MACHINE (owner `77ab651` + artifact `b7ef618`, NOT PUSHED) — THE SITE'S BUTTONS ARE PRESSED IN TESTS

**What:** the interaction tier the audit kept deferring. A SECOND test
environment under `tests/dom/` (happy-dom + React Testing Library), and the
root suite is untouched: still `environment: "node"`, still 720 of its own
tests. 12 files, +1707/-1, NO production source changed.
**sha256:** 00b26392effa0b3f3ae63c95f62ef7012262a70a6a2b93e01e7fa74f87415575
**Size:** 82,817 bytes · **Subject:** `Round 81: the site's buttons are pressed in tests, and nothing they press reaches the network`
**Base:** owner `cb5c284` (Round 80 artifact head).

**⚠ THIS ROUND NEEDS `npm install` BEFORE THE GATES — the patch adds five
devDependencies and deliberately does NOT ship a lockfile** (your standing
rule: the lockfile is regenerated on your machine). Order matters:
`git am` → `npm install` → `git add package.json package-lock.json` → gates.
After `npm install` the lockfile must be 346 packages, lockfileVersion 3, with
happy-dom 21.0.4 / RTL 16.3.3 / dom 10.4.2 / user-event 14.6.14 / jest-dom
8.0.0, react HELD at 19.3.0, and **no jsdom anywhere**. My rehearsal produced
a lockfile byte-identical to the one this round was built against.

**Counts after apply:** node suite **56 files / 729 tests** (720 + 9 new
tier-separation guards), DOM suite **7 files / 63 tests**. `npm test` runs
both; `npm run test:node` is still the original `vitest run` verbatim.

**The one config change, and why it was unavoidable:** `vitest.config.js` gains
an `exclude` list ending in `"tests/dom/**"`. The root `include` glob
(`tests/**/*.test.{js,jsx}`) reaches the new directory, and a DOM test run in
the node environment fails on its first render — there is no document. Without
the exclude, `npm test` (and therefore CI) fails. Environment, include pattern,
no-setupFiles and the 720-test collection are otherwise verbatim, and
`tests/round81-dom-tier-guards.test.js` pins all of it.

**Gates run (live tree, post-am tree, and clean `npm ci` replay):** lint clean ·
56/729 · 7/63 · build green with **byte-identical bundle hashes**
(`index-BjE2Pn3J.js`, unchanged from baseline) · am-replay x3 tree-identical ·
CRLF simulation 216 files converted → 729 + 63 green · DOM suite run 3x, node
2x, no flake.

**Safety:** `tests/dom/setup.js` replaces `fetch` and `XMLHttpRequest` with a
recorder that rejects, and FAILS any test that attempted a request — including
one the app swallowed, since every loader here catches and falls back to its
curated list. No Supabase credentials in a test run; no Notification,
PushManager or serviceWorker; `URL.createObjectURL` spied, so no download.

**Not claimed:** happy-dom has no layout and no cascade — every rect is zero,
its IntersectionObserver never fires. Nothing here verifies the logo flight,
the scroll reveals, animation smoothness, or real-browser focus behaviour.

**PRODUCTION FINDING, documented NOT fixed (needs separate approval):**
`ContactView`'s textarea carries `required`, so a browser blocks submission of
a COMPLETELY EMPTY field before the handler runs — the custom `aria-invalid` +
"Please write a message first" path is unreachable for that case (it IS
reachable, and now tested, for a whitespace-only message, which native
`required` accepts and `requiredErrors()` trims). Impact: an empty-message
visitor sees the browser's own bubble instead of the site's bilingual line.
Fix would be `noValidate` on the form or dropping `required` — a production
change, so not taken.

**ROLLBACK:** `git revert <round-81-commit>` then `npm install` — removes the
tier and the five devDependencies.

# ROUND 80 — APPLIED + PUSHED (owner `cb5c284`) — THE HEAD SCRIPTS RUN IN TESTS; STORED CHOICES ARRIVE WITH THE PAGE

**What:** audit phase 4, behavioural coverage. ONE new file
(tests/round80-behaviour.test.jsx, 19 tests, 302 lines) — nothing existing
touched. The four inline head scripts are executed in a vm sandbox byte-for-
byte as served (theme boot · GA hostname guard · KN font loader · webfont
swap); reload persistence runs through the REAL App (stored lang → Kannada
render, corrupt/throwing storage → English fallback, stored bells → pressed
on every future program); midnight rollover with an injected clock (upcoming
drops a program the moment its day turns; New-Year + leap-Feb day counts).
Deliberately absent: click/keystroke interaction (node env, no DOM; jsdom =
owner dependency decision, proposed not taken).
**sha256:** 4869468de97381ef5636f5baec2b2f326bbbf49c38e7c6407c01d256afba4ff0
**Size:** 14,229 bytes · **Subject:** `Round 80: the head scripts are executed in tests, and stored choices arrive with the page`
**Base:** owner e2787af (Round 79 artifact head). Test-only round: suite is
now 55 files / 720 tests. Gates: lint clean, 720/720, build green — on the
live tree, under FULL CRLF simulation (198 files converted: 720/720), and on
the post-am replay tree with clean npm ci. am-replay ×3 identical.
**ROLLBACK:** `git revert <round-80-commit>` — removes one test file.

# ROUND 79 — LIVE-PENDING OWNER PUSH (2026-11-03) — CSP BY HASH · CONTACT IN CONTENT · EVENTS SPEAK SCHEMA.ORG

**What:** audit phase 6 + the two queued micro-fixes, one patch (11 files):
script-src drops 'unsafe-inline' for 4 sha256 hashes (theme boot, GA guard,
KN font loader, NEW webfont media-swap script replacing the onload attribute);
both GA halves untouched; Contact.jsx hardcodes no address (contactEmailAlt in
both dictionaries); eventSchemaOrg() + ld+json Event beside DATED rows only
(stored fields only — no invented date/time/offers/endDate); deploy summary
takes the URL from the last https:// line (Vercel CLI 68 hint-line fix);
navigation-guards + round38-guards normalise CRLF (owner's Windows suite now
runs full-green locally); round79-csp-seo.test.jsx pins everything incl. the
hash-drift guard (13 tests; suite is now 54 files / 701 tests).
**sha256:** ed03352eaa112753ab2a40c64119dc90e8e1cb0cf7df7f34c859c0c99b95874b
**Size:** 29,564 bytes · **Subject:** `Round 79: the CSP names its scripts by hash; contact lives in content; events speak schema.org`
**Base:** owner cf5bdc1 (Round 78 hygiene head) — 10 context blobs listed in
the runbook. Verified: vite build leaves all 4 inline scripts byte-identical
in dist/index.html, so the hashes hold in production; full-suite CRLF
simulation (197 files converted) = 701/701 green. am-replay ×3 identical;
post-am gates with CLEAN npm ci: lint clean, 701 tests, build green.
**ROLLBACK:** `git revert <round-79-commit>` restores 'unsafe-inline' CSP,
onload swap, hardcoded email and removes the ld+json in one step.
**Chip note:** vite.config.js restored to committed original (single-file
whitelist + single gold chip); the dev-only two-chip window is over — the
r78 artifact is already committed in the owner's repo root.

# ROUNDS 76-78 LIVE (2026-11-03) — owner commits ad1de51 (r76) · f12f6ae (r77') ·
# b8b239e (r78 rev4) · cf5bdc1 (hygiene: app/ + supabase/.temp + @next/third-parties
# dropped, root artifacts refreshed). PUSHED to origin/main; CI green on cf5bdc1;
# FIRST GATED PRODUCTION DEPLOY succeeded: workflow_run → ci-gate(verified sha
# cf5bdc1098…) → deploy checked out cf5bdc1098… → "Target: PRODUCTION … ref 'main'"
# → --prod → omkar-5c6qno544-harshvmp23.vercel.app, 31s, no redundant build.
# Vercel Ignored Build Step (owner-set): exit 0 on main = native Git build SKIPPED;
# non-main proceeds. Production is Actions-CLI-only.
# KNOWN COSMETIC (queued for next approved round, NOT fixed in r78): the Deployment
# summary's URL extraction (`tail -n 1`) grabs Vercel CLI 68's "vercel redeploy …"
# line instead of the https URL — one-line fix: grep the https:// line.
# r77 history: original r77 (9de987c6…) FAILED on owner tree (its base carried a
# trailing blank line in tests/round69-readme-sync.test.js absent from owner blob
# ecee6ac7); regenerated r77' (7a65e7af…, 10,660 B) against the blob-verified base
# and applied clean. Windows CRLF working copies fail exactly 2 newline-regex tests
# (navigation-guards:612, round38-guards:24); LF checkout = 688/688; CI (Linux/LF)
# is authoritative. Candidate future addendum: make those two regexes CRLF-agnostic.

# TWO-ARTIFACT WINDOW (2026-11-02) — APPLY IN ORDER: r77' FIRST, THEN r78 rev4

Owner's true base = ad1de51 (Round 76). Original r77 (9de987c6…) FAILED on his
tree: its test-file hunk expected blob 7d47092 (trailing blank line at EOF);
his committed blob is ecee6ac7 (no trailing blank line). Reconstructed his
blob byte-exactly (git hash-object match) and RESEALED:

**ARTIFACT 1 — chip canonical `/transfer/omkar-ux-redesign.patch` = ROUND 77 REGENERATED (r77')**
sha256 7a65e7afd9dc2dcebeac155f8e50700e31f20f3fc3e50c70485b04b89d27c200 · 10,660 bytes
Base: ad1de51 exact (README blob 64b7f0a9, test blob ecee6ac7 verified).
Final blobs IDENTICAL to original r77 (README result + test result 1ac051f).
Replay ×3 identical; SUPERSEDES 9de987c6… (owner's preserved copy — do not apply it).

**ARTIFACT 2 — chip `/transfer/omkar-round78-gate-rev4.patch` = ROUND 78 REVISION 4, UNCHANGED**
sha256 8362c13faaaef503284063ab206269e9cd70d302623c62a64481441c2044ff84 · 24,749 bytes
Combined sequence r77'→r78 replayed on the true base; gates on the combined
tree with CLEAN npm ci: lint clean, 53 files / 688 tests, build green.

# ROUND 78 — (see two-artifact window above) — PRODUCTION DEPLOYS WAIT FOR CI; DEAD RESIDUE LEAVES

**What:** the production-engineering audit, phase 1 + 2, implemented small:
(1) `deploy-vercel.yml` no longer deploys on a bare push to main — it listens
for the CI workflow's completion and deploys only the exact commit CI
verified (workflow_run.head_sha) when its conclusion is `success`; failed,
cancelled or timed-out CI leaves the gate skipped and the deploy job
refuses. Manual dispatch runs its own lint/test/build verify first; arena/**
previews deploy exactly as before; `ci.yml` and its check names are
UNTACHED-by-round-78 so no required status check dangles or hangs.
(2) `diagnostics/feeds.html` (no code consumer) deleted by patch;
`.gitignore` gains `supabase/.temp/`; the runbook removes `app/` +
`@next/third-parties` (lockfile regenerated on the owner's machine, honestly)
and `git rm`s the tracked Supabase temp metadata.
**sha256 (REVISION 4 FINAL — supersedes 9724567577… rev 3, 139a413c… rev 2, 25436eca… rev 1; discard all older downloads):** 8362c13faaaef503284063ab206269e9cd70d302623c62a64481441c2044ff84
**Size:** 24,749 bytes · **Subject:** `Round 78: production deploys wait for CI; dead residue leaves the tree`
**Base:** any head from Round 74 onward — the three touched files are
byte-identical across all of them (verified via git ls-tree blobs
ede6ddf7… deploy-vercel.yml · e2bc31b9… .gitignore · 1326dfb8… feeds.html).
am-replay ×3 = tree-identical. Rev 2 hardens the gate: workflow_run must be
our repo + name 'CI' + event 'push' + head_branch 'main' + conclusion
'success' (fork PRs cannot reach the privileged path), and the deploy job
carries an explicit always() so arena preview pushes are not killed by
GitHub's implicit success()-on-skipped-needs rule. Rev 3 adds the explicit
production policy: --prod is passed if and only if the dispatched/verified
ref is main (guarded + logged by a 'Deployment target' step); dispatch on
any other branch yields a preview only; dispatching main is the documented
write-access-only privileged escape hatch, verified by dispatch-verify.
Rev 4 (final): the --prod decision and the target log both read a single
DEPLOY_REF env (workflow_run.head_branch on the gated path, github.ref_name
otherwise) — GITHUB_REF_NAME is never consulted in live lines. Decision
harness over all four trigger paths (arena push / CI-green main / CI-red or
fork-PR main / dispatch) passed; post-am gates re-run with a CLEAN npm ci. Gates on
the post-am tree with a CLEAN `npm ci`: lint clean, 53 files / 688 tests,
vite build green; both workflow YAMLs parse.
**ROLLBACK:** `git revert <round-78-commit>` restores the old deploy trigger
and the deleted file instantly; the hygiene commit reverts separately and
its revert restores package.json + lock together. No Vercel-side undo needed.
**PRE-CONDITION:** none beyond a head at Round 74+.
**Superseded downloads:** all earlier files — DISCARD.

# ROUND 77 — PENDING OWNER APPLY — THE README DESCRIBES THE SITE AND PWA AS THEY STAND

**What:** the owner's ask: bring the README in line with today's site. The
watch bullet now says horizontal row on desktop / column on phones, contained
fan, newest **uploads** by true upload date; the logo bullet names the crisp
WebP ladder re-encoded from the 512 emblem; the footer bullet and the blog
paragraph carry the round-73 ruling (Sandesh nowhere in user-facing copy, the
Samithi's own blogspot linked as "Omkar Samithi Blog"); the project tree gains
youtube.js / reminders.js / push-text.js and WatchStacks.jsx and drops the
"videos, blog, festival notes" ContentHub line; the content-updates paragraph
no longer claims videos/blog posts live in content.js; the YouTube section is
renamed to the stack cards. New round-77 pins in round69-readme-sync.
**sha256 (chip file, base = Round 76 head):**
9de987c6b4b95eb93d4c3e65f36de60c805e5868c89b14bf8552daf002770b1e
**Size:** 10,609 bytes · **Subject:** `Round 77: the README describes the site and PWA as they stand`
**Alternate:** for a repo still at Round 75, the combined 76+77 patch is sha
5694763b87cf4f57f425ec5e6ee609f1d8a26b9f5082bd2a731e8bce4192ab29
(17,761 bytes) — swap the chip before serving if the owner's log shows 75.
**Base:** the owner's round-76 commit (assumed applied; confirm via log).
am-replay ×3 = tree-identical for BOTH variants. Gates on the post-am tree:
53 files / 688 tests, eslint clean, vite build green.
**PRE-CONDITION:** `git log --oneline -1` shows Round 76 for the chip file
(or Round 75 for the alternate).
**Superseded downloads:** all earlier files — DISCARD.

# ROUND 76 — LIVE (assumed) — THE FAN TOPS WITH THE NEWEST UPLOAD, NOT THE NEWEST ROW DATE

**What:** the owner's report: one program's fan sat on a 2023 video while the
playlist's newest upload was a month old. Root cause: a playlist row's
add-date can lie — a re-added or reordered old row carries a fresh add-date
and outranks genuine new uploads. Round 76 fetches each row's TRUE upload
date with one extra `videos?part=snippet` call (50 ids, one unit) and sorts
by that; the row add-date remains only as the fallback when that call fails.
The shelf cache generation goes v2 → v3 (dateless/lie-prone caches discarded)
and the TTL drops 6 h → 1 h, so "latest" never lags behind the channel.
Pinned: v3 key, the videos endpoint, the uploadDate sort, the 1 h TTL.
**sha256 (chip file, base = Round 75 head — the owner's confirmed head ed6bdcd):**
ea755eb947b4f4a532887fdfe24c2df40b4b1d804bfc83a037c177dc3b38b5f2
**Size:** 7,713 bytes · **Subject:** `Round 76: the fan tops with the newest upload, not the newest row date`
**Alternate:** for a repo still at Round 74, the combined 75+76 patch is sha
623661124757bfe97323ac44beb61e2d055010e62d0e00dc6802e720560f6e45
(6,917 bytes) — swap the chip before serving if the owner's log shows 74.
**Base:** the owner's round-75 commit ed6bdcd… (confirmed head this turn).
am-replay ×3 = tree-identical for BOTH variants, and both land on the same
tree (609fdfdc…). Gates on that tree: 53 files / 687 tests, eslint clean,
vite build green.
**PRE-CONDITION:** `git log --oneline -1` shows Round 74 for the chip file
(or Round 75 for the alternate).
**Superseded downloads:** all earlier files — DISCARD.

# ROUND 75 — SUPERSEDED (folded into round 76's chip file) — NEWEST ADDITION TOPS THE FAN

**What:** the owner's ruling: the top of each fan must be the video most
recently ADDED to that playlist, never merely the playlist's first row. The
sort by YouTube's add-date (playlistItems snippet.publishedAt) was already
there — but six-hour caches written before that field existed carry no
dates, so the sort silently no-opped on them. The shelf cache generation is
bumped v1 → v2, discarding dateless caches on sight; the guarantee and its
pin now live in the round-70 test.
**sha256:** 68780419675984dbc1743c9094f83af592f24a42c1acd1b44aa93dd66830fe7b
**Size:** 2,926 bytes · **Subject:** `Round 75: the newest addition always tops the fan`
**Base:** the owner's head after round 74 (three-file incremental). am-replay
×3 = tree-identical. Gates on the post-am tree: 53 files / 687 tests,
eslint clean, vite build green.
**PRE-CONDITION:** `git log --oneline -1` shows the Round 74 subject.
**Superseded downloads:** all earlier files — DISCARD.

# ROUND 74 — LIVE (2026-11-02) — THE FAN KEEPS ITS FRAME; TEXT STAYS READABLE

**What:** the owner's screenshot showed playlist previews (portrait Shorts
thumbs among them) climbing out of the fan and covering the card's subtitle.
The photo box is now the fan's own height (height: 100% + object-fit cover),
so any source shape crops into the frame instead of growing through it, and
a fixed 20px gap separates the text block from the fan — hover lifts included.
Pinned by the round-70 test.
**sha256:** 1f42a93281215b4c0e07a23a8d25d33fea13ba1b1b48fa413c619342122a4594
**Size:** 2,257 bytes · **Subject:** `Round 74: the fan keeps its frame — previews never cover the card text`
**Base:** the owner's round-73 commit; the hunks live in regions identical in
round 72, so a tree still at round 72 applies it cleanly too. am-replay ×3 =
tree-identical. Gates on the post-am tree: 53 files / 687 tests, eslint
clean, vite build green.
**PRE-CONDITION:** `git log --oneline -1` shows Round 73 (or Round 72).
**Superseded downloads:** all earlier files — DISCARD.

# ROUND 73 — LIVE (2026-11-02) — THE SAMITHI'S OWN BLOGSPOT RETURNS; ROW STAYS HORIZONTAL

**What:** two owner rulings: (1) "On the Desktop — keep the all the cards
horizontal" — the stack row never wraps now: nowrap above 768px, the three
cards shrinking gracefully (flex 1 1 0, capped 380px) instead of dropping to
a second line; (2) "add the blogspots of Omkarsamithi only. Not Sandesh." —
the footer's Connect column carries the Samithi's own blog again
(omkarsamithi.blogspot.com, labelled "Omkar Samithi Blog" /
"ಓಂಕಾರ ಸಮಿತಿ ಬ್ಲಾಗ್", BookOpen icon, between Instagram and the separate
feedback property). The old brand name appears in no user-facing copy — a
test asserts the whole dictionary is Sandesh-free. The blog remains absent
from the homepage, the structured data and the CSP; this is a link, not a
revival.
**sha256:** 35a9b64d612ddb917ded4c35b38f7fda6e7623754c1a1ba671768791aa8bffe7
**Size:** 6,386 bytes · **Subject:** `Round 73: the Samithi's own blogspot returns to the footer; the desktop row stays horizontal`
**Base:** the owner's round-72 commit (e6b2078… locally). am-replay ×3 on
fresh copies of that tree = tree-identical. Gates on the post-am tree:
53 files / 687 tests, eslint clean, vite build green.
**PRE-CONDITION:** `git log --oneline -1` must show the Round 72 subject.
**Superseded downloads:** all earlier files — DISCARD.

# ROUND 72 — LIVE (2026-11-02) — THE DECK CARDS STAND APART ON DESKTOP

**What:** the owner's mobile screenshot showed the stack at its best —
contained fans, cards in a calm column — while desktop still scattered them
into each other with a negative margin. The overlap is gone: the row now
wraps with a 26px gap, three cards standing apart and centred, the same
held-deck look on every screen width. Pinned by the navigation-guards test.
**sha256:** 2c6e0429ee966ead7e0bd11c77229fc7e1c7facf49378326ad8dd8b89c3bab75
**Size:** 2,282 bytes · **Subject:** `Round 72: the deck cards stand apart, spaced like the mobile stack`
**Base:** the owner's round-71 commit (cb566c4… locally; "Round 71: the logo
ladder goes crisp and the deck stays in the box"). am-replay ×3 on fresh
copies of that tree = tree-identical. Gates on the post-am tree: 53 files /
686 tests, eslint clean, vite build green.
**PRE-CONDITION:** `git log --oneline -1` must show the Round 71 subject.
**Superseded downloads:** all earlier files — DISCARD.

# ROUND 71 — LIVE (2026-11-02) — CRISP LOGO LADDER + THE DECK STAYS IN THE BOX

**What:** two owner sightings fixed on top of live round 70: (1) the logo's
512w webp rung was a soft upscale of the 220px raster — the whole ladder is
re-encoded from the crisp 512x512 emblem already in the repo (icon-512.png),
so every screen scaling gets a sharp mark; (2) the card fan spilled over the
card's own border — the card now clips its deck, the top print sits straight
with the two behind peeking at the shoulders, and hover opens it a few
degrees, all inside the box. The stale "swipe for more" sub-line now reads
"The newest videos from every program." in both languages.
**sha256:** 0f5e7e6fa53cc0d2d1ba231c1a97bcc1b1d4495a67780e6410a1b9c18d9d2006
**Size:** 388,471 bytes · **Subject:** `Round 71: the logo ladder goes crisp and the deck stays in the box`
**Base:** the owner's round-70 commit 2c06f93 (the first round-70 seal,
applied and pushed by the owner the same day). am-replay ×3 on fresh copies
of that tree = tree-identical (9c2001c9…). Gates on the post-am tree:
53 files / 686 tests, eslint clean, vite build green.
**PRE-CONDITION:** `git log --oneline -1` must show "Round 70: Omkar Sandesh
retires; the programs fan out as stack cards". If a previous failed `git am`
left state behind: `git am --abort` first.
**Superseded downloads:** the two round-70 seals (49a7d635…, 0b70fabf…) —
DISCARD; 49a7d635… is already live as 2c06f93.

# ROUND 70 — LIVE (2026-11-02, owner commit 2c06f93) — SANDESH RETIRES; STACK CARDS

**What:** the owner's voice ruling, in full: the Omkar Sandesh blog and the
Festival Notes band leave the site and the PWA completely (footer link,
structured-data sameAs, reminder trigger, push-text branch, blogger utility,
CSP blogscript host); the recordings grid becomes THE STACKS — three fanned
cards, one per standing program, each fanning its three newest playlist
thumbnails (newest added on top, sorted by publishedAt), springing open with
a staggered pure-CSS spring on hover/focus, one click straight to that
program's YouTube playlist; photographs stay but sit below the stacks; the
section is named "Watch the Programs / ಕಾರ್ಯಕ್ರಮಗಳನ್ನು ವೀಕ್ಷಿಸಿ".
**sha256:** 0b70fabf0dab661e513c5a9163aab10842683d1c4814aeb58cee27e2579393be
**Size:** 490,202 bytes · **Subject:** `Round 70: Omkar Sandesh retires; the programs fan out as stack cards`
**Base:** the owner's round-69 head, tree 31f85b77… — recovered exactly from
a surviving tree object in the sandbox .git, so every hunk carries his real
bytes as preimage (content.js and the blogger deletes included; no runbook
pre/post steps needed beyond the usual). am-replay ×3 on fresh copies of that
tree = tree-identical (9c2001c9…). Gates on the post-am tree: 53 files /
686 tests, eslint clean, vite build green. RESEALED once the same day:
the logo ladder is now re-encoded from the crisp 512 raster (the old 512
webp was a soft upscale of the 220), and the card fan stays inside the
card box like a held deck; both pinned by tests.
**PRE-CONDITION:** `git log --oneline -1` must show "Round 69: the README
describes the app that exists" before applying.
**Superseded downloads:** everything before this — DISCARD.

# ROUND 69 — LIVE (2026-10-21) — README BROUGHT IN LINE WITH THE SITE

**What:** the owner's ask: "Make changes to the readme." Seven corrections:
storage story without seva (the table survives as history only, nothing
reads/writes it), the dashboard's Push section named beside Messages and
Events, programs described as a living list with the saved time's three
placements (.ics included), the installed PWA name stated, the project tree
showing the repo that exists (utils, admin folder, NextProgram, NotifyPanel,
tests), and Content updates saying events live in the dashboard while
content.js keeps the bilingual copy + fallback list. New round69 test pins
every statement.
**sha256:** 08af1d8866f71730faa5efeb1a88512449905efa68f8888d3cdc05abc2ce568d
**Size:** 13,021 bytes · **Subject:** `Round 69: the README describes the app that exists`
**Base:** the owner's round-68 commit (tree b368a019…). am-replay ×3 on fresh
clones of that base = tree-identical (31f85b77…). Gates on that tree:
53 files / 691 tests, eslint clean, vite build green.
**PRE-CONDITION:** round 68 must be applied first (its runbook went out just
before this). If `git log --oneline -1` does not show "Round 68: the saved
time reaches the card and the calendar file", apply round 68 first
(sha ccfae0e8…) — this patch's README hunk carries round 68's Events-bullet
sentence as context and will fail cleanly otherwise.
**Superseded downloads:** everything before this — DISCARD.

# ROUND 68 — APPLIED? (runbook out 2026-10-21; confirm) — THE SAVED TIME REACHES CARD + .ICS

**What:** the owner's screenshot showed the dashboard storing the time while
the public card showed none. Root cause: `mergeEvents` overlaid the stored
row onto the curated program and dropped `time` — the Events page, homepage
bar and clock chip all read it off that merged object. Fixed; the clock chip
now prints the saved text beside guest/venue. Second: the .ics file carries
the time — a new free-text reader (English am/pm, Kannada day-parts ಬೆಳಿಗ್ಗೆ /
ಮಧ್ಯಾಹ್ನ / ಸಂಜೆ / ರಾತ್ರಿ, or bare 24h) makes the calendar entry a timed event
(temple-local floating time, two hours long); unreadable/empty time keeps the
whole-day entry. Homepage calendar button passes its time too.
Files: calendar.js (reader + pure icsLines), events.js (merge), EventsView +
NextProgram (pass timeText), README, new round68 test.
**sha256:** ccfae0e812ccc0e4e2ee875ded75b196bca4aba6aa82482fe9b0f571b3606cfb
**Size:** 14,161 bytes · **Subject:** `Round 68: the saved time reaches the card and the calendar file`
**Base:** the owner's current HEAD — his round-67 commit (tree 255b5c4a…).
am-replay ×3 = tree-identical (b368a019…). Gates on the exact post-am tree:
52 files / 686 tests, eslint clean, vite build green.
**Superseded downloads:** everything before this — DISCARD.

# ROUND 67 — CURRENT (2026-10-21) — DELETE AN EVENT FROM THE DASHBOARD

**What:** the owner's ask — "Give the choice to even delete the event
(added) from the admin page." Every saved event card in `#/admin` → Events
gets a **Delete event** button beside Save: confirm-first naming the event
(the Messages-page pattern), the row leaves the database, the list re-reads,
and the round-33 push nudge fires. An unsaved new card shows a quiet
**Discard card** instead (no confirm, no database call). Both buttons lock
while either is in flight; they sit side by side in a new
`.admin-tile-actions` row. Files: EventsAdmin.jsx, styles.css (+2 lines),
README (Events bullet), navigation-guards test (the round-66 no-delete pin
is retired), new round67 guard test.
**sha256:** 030b2ffec88f443127ff746c79338b9f4175018e4f4ffbbf0e1ea7dc3b49c6ac
**Size:** 12,250 bytes · **Subject:** `Round 67: the dashboard can delete an event`
**Base:** the owner's current HEAD — his round-66 commit (tree fd4d9494…).
am-replay ×3 on fresh clones = tree-identical (255b5c4a…). Gates on the
exact post-am tree: 51 files / 680 tests, eslint clean, vite build green.
**Superseded downloads:** everything before this — DISCARD.

# ROUND 66 — LIVE (2026-10-21) — applied + pushed by owner, SQL done, tour confirmed

**What:** the client's five changes in ONE patch on the owner's proven b167d72
bytes: (1) events freed — dashboard card list, **+ Add event**, rename EN+KN,
new Time-of-day field (`events.time_text`) shown beside every date on the
Events page and homepage; (2) seva retired everywhere — SevaView/SevaInvite/
SevaAdmin deleted, tab, routes, footer link, 145-key EN/KN dictionary parity,
Supabase mappers and form plumbing gone (the `seva_signups` table stays in
the database, untouched); (3) installed-app name → "Omkar Samithi" (manifest
short_name + iOS apple title — an already-installed PWA may need a re-add to
pick up the new label); (4) carries round 65: compact phone footer +
footer-col--connect + round62 guard test; (5) completes round 51: the
drawer-open style rules his tree never received (his Header already toggles
the class). index.html keeps BOTH of his gtag blocks untouched — only the
og:description and apple-title lines change.
**Owner SQL (run once, before or after am — the site works either way until a
time is saved):** `alter table public.events add column if not exists
time_text text;` → expect `Success. No rows returned.`
**sha256:** 9d69fe8f7e75d04dc3988f9538af121b56c65ad50b0bc1ad2a7ec13a866c4f18
**Size:** 99,061 bytes · **Subject:** `Round 66: events freed up, seva
retired, installed app renamed`
**Base proof (rebased):** the first issue (e4a70c27…) assumed his HEAD was
b167d72; his `git am` proved round 65 is ALREADY on his main (commit
d272f77 — App 7f166dd9, styles 91f49786, content 92bc8d53, round62 test
present). This issue is built directly on the d272f77 tree: the App/styles/
round62-test hunks shrink to the r66-only delta (plus the drawer-open
completion and the stopgap-line cleanup). am-replay ×3 on fresh clones =
tree-identical (fd4d9494… — the same final tree the first issue produced,
so the gates already run on it hold: 50 files / 673 tests, eslint clean,
vite build green).
**Superseded downloads:** FIRST r66 issue (e4a70c27…, 103,747 B) — DISCARD,
it will not am on his tree; r65b (2d8aca7d…, 7,057 B) — DISCARD, already
applied on his main as d272f77.

# ROUND 65 — SUPERSEDED (folded into ROUND 66 above) (2026-10-18)

**What:** the compact phone footer + the footer-col--connect class (the half
of round 62 that never landed — the blog/Instagram links half did), plus the
round61/round62 guard tests. Round 64's form guards are already LIVE on the
owner's machine (his probes show errRequired/formWait and the honeypot CSS)
and are untouched here.
**Base proof:** App.jsx base blob = owner's git hash-object cda3da49…;
styles.css hunk contexts = lines his Get-Content paste shows verbatim;
content.js needed no change (his blob 92bc8d53… == live).
**Patch:** root `omkar-ux-redesign.patch` — sha256
`2d8aca7d3f5f634c8e6730972d532cb453df8448ddba90f4685994b75d351c1f`, 7,057 bytes,
3 files (App.jsx, styles.css, round62 test; the round61 test already lives in
the owner's repo via his c59c4c0). First issue aacdbe63… bounced on his three
round-61 stopgap footer lines inside the media-700 block; this issue anchors
on those very lines (owner-pasted) and inserts the compact block AFTER them
so it supersedes them in the cascade. am-replay byte-match x3.

# ROUND 64 (2026-10-17) — LIVE per owner (form guards: honeypot, velocity, field errors)

**What:** audit items A5 + B3 on the two conversion forms (Seva, Contact):
1. **A5 field-associated errors** — every required-field error is now a line
   UNDER its own field (aria-invalid + aria-describedby), focus jumps to the
   first invalid control; the seva card group gets the same treatment. New
   bilingual keys errRequired / formWait; one themed error colour (--err,
   #E06A6A dark / #9C3B2E on the ivory ground).
2. **B3 spam guards** — honeypot (off-screen, NOT display:none, untabbable,
   aria-hidden "Company" input; filled trap = silent discard with fake
   success) + velocity guard (<3s from mount warns via formWait, never
   discards — an autofill human is never lost). Pure rules live in
   src/utils/formGuard.js; the mount stamp sits in an effect (render stays pure).

**Patch:** root `omkar-ux-redesign.patch` — sha256
`28f817a87b4dcd605e25cff890cdc90df645c8bd4ecb04974fe39ca5badace3d`, 23,693 bytes,
subject "The forms guard themselves, and errors belong to their fields
(round 64)". 6 files +374/−17 (SevaView, ContactView, content.js, styles.css,
formGuard.js new, round64 test new). Gates: 49 files / 685 tests, eslint clean,
vite build green; am-replay byte-match x3.
(Issues 423aab70… and 6e6d2b6b… carried reconstructed-base seam slips
— a duplicated line each in SevaView/ContactView — and were rejected by
git am on the owner's machine. This issue's base embeds the owner's exact
blobs (SevaView 21bbfae3…, ContactView 788fd511…), restored byte-exact
from his Get-Content paste; am-replay x3 on that base.)

# ROUND 63 (2026-10-17) — LIVE per owner (domain review fixes + no-store + SW /api/ bypass)
# ROUND 62 (2026-10-17) — LIVE per owner (footer restructure + blog/Instagram links)

**What:** the external review's findings 3/4/5, answered:
1. **Domain:** index.html's canonical, og:url, og:image, twitter:image and JSON-LD
   url/logo were ALREADY https://omkarsamithi.com/ (migrated in the canonical-host
   round; the only old-domain string left is the GA comment about the retired
   origin). Pinned by tests so it cannot drift.
2. **README:** "No backend required" gone; Supabase + serverless gallery-sync
   documented; production = omkarsamithi.com with the old address as the permanent
   redirect it is; the admin Photos-upload bullet (removed in round 54) replaced by
   the blog-fed truth; new "Gallery sync" section (cron 0 4 1,15 * *, secret doors,
   no-store guarantee).
3. **Security:** api/gallery-sync.js answers `Cache-Control: no-store, max-age=0`
   on EVERY response (set before auth, so 401s too); public/sw.js bypasses `/api/`
   entirely and bumps the cache v4→v5 so activate purges any pre-v5 stored
   secret-carrying response. Bearer header stays the preferred manual door; ?secret=
   remains the browser emergency door (documented + rotate-if-in-doubt).

**Patch:** root `omkar-ux-redesign.patch` — sha256
`609ffb13d781d2efb4d0330557496f8edc994998cbe251ebe588f7868d713799`, 17,065 bytes,
subject "One canonical host in the docs, and the secret never lands in a cache
(round 63)". 5 files +165/−8 (README.md, api/gallery-sync.js, public/sw.js,
tests/round44-perf2.test.js, tests/round63-domain-and-cache.test.js).
Touches NONE of round 62's files → applies cleanly on round 60, 61 or 62 HEADs,
in either order with round 62. Gates: 48 files / 676 tests, eslint clean, vite
build green; am-replay byte-match x3.

# ROUND 62 (2026-10-17) — footer restructure + blog/Instagram links (carried round 61); application NOT yet confirmed

**Base:** round 60 (owner's last CONFIRMED HEAD — "Done"). Round 61 (blog +
Instagram links) was never confirmed applied, so round 62 carries it inside:
ONE patch, both rounds. If `git log --oneline -1` shows "(round 61)", do NOT
am — report back for the incremental build.

**Round 61 content:** footer Connect row gains Instagram
(https://www.instagram.com/omkarsamithi/, beside Facebook, brand name
untranslated) and Blog (https://omkarsamithi.blogspot.com/, BookOpen icon like
the "From the Blog" archive cards, ahead of the separate feedback blog).
footerBlog = "Blog" (EN) / "ಬ್ಲಾಗ್" (KN), i18n-parity guarded.

**Round 62 content:** the owner's report — the footer "looks odd" and "takes up
one whole screen on the phone" (measured: ~800px of stacked 44px links). Below
700px the footer now centres and tightens the brand, wraps Explore as one text
line, and wraps Connect as hairline chips (999px radius, one ground, no new
colour) — roughly half a screen, every link still a real tap target (36px +
padding ≥ WCAG 24px floor). Desktop three columns, iOS safe-area padding and
the KN label-legibility overrides are untouched, pinned by tests.

**Patch:** root `omkar-ux-redesign.patch` — sha256
`0e41f7c44d31ae3af173bd07bc0d2dda57db99f2b6a63136a7891db5e8e74632`, 14,903 bytes,
subject "The footer fits the phone again, and links to blog and Instagram
(round 62)". 5 files +226/−5 (src/App.jsx, src/data/content.js, src/styles.css,
tests/round61-blog-link.test.jsx, tests/round62-footer-compact.test.jsx).
Gates: 47 files / 667 tests, eslint clean, vite build green; am-replay
byte-match x3 on all 5.

**Preview:** the live preview site already renders the new footer — check it
narrow (phone width) before applying.

# ROUND 61 (2026-10-17) — folded into round 62, never applied alone
# ROUND 60 (2026-10-17) — LIVE per owner# ROUND 60 (2026-10-17) — LIVE per owner ("Done")

**Base:** the owner's round-59 HEAD (live proof: his sync produced the
post-2019 wipe this round fixes).

**The wipe:** round 59's byte probe asked Google's image servers whether each
nameless `/img/a/AV…=sNNN` URL was JPEG. Google answers with whatever format it
negotiates (WebP for a genuine camera JPEG), so EVERY post-2019 photograph was
judged a pasted graphic and dropped — only ~300 pre-2019 images remained. The
owner's ruling: keep ALL page images; remove only the border/header junk and the
pieces he identified by address.

**Removed:** `isPastedGraphic()` probe, `declaredSize()`/`MIN_SOURCE_PX` floor,
`fetchImage` plumbing. **Kept:** body slice (r57), JUNK_URL avatars/tiny border
sizes, logo-filename gate, the two named graphics (emblem + red clipart, by the
exact addresses the owner pasted), compound-thumb sharpening + dedupe. Future
pasted graphics get blocklisted by address — never guessed at again.

**No SQL:** the next sync re-sees every post-2019 photograph and re-inserts it;
the count goes UP sharply on the first run after deploy.

**Patch:** root `omkar-ux-redesign.patch` — sha256
`ac57e182da59a6e98f92abdc727c38c460547ecd89c366db337d71d3c3c88200`, 23,570 bytes,
subject "The gallery keeps every page image but the named junk (round 60)".
4 files +139/−166. Gates: 45 files / 659 tests, eslint clean, vite build green;
am-replay byte-match x3.

# ROUND 59 (2026-10-17) — probe REVERSED by round 60

**Base:** the owner's confirmed HEAD `e694613` (round 58). (A cumulative
57→59 patch was built first and correctly REJECTED by git am on the owner's
machine because round 58 was already applied; this is the rebuilt incremental.
The cumulative version must never be applied on top of round 58.)

**What round 59 adds** (the owner right-clicked the junk tiles and pasted six
addresses — the first exact classification):
1. `KNOWN_GRAPHIC_HASHES` — the two pasted graphics (circular emblem, red Hanuman
   clipart) ride the new-editor shape `/img/a/AV…=s480`: hash, no filename, 480px
   passes the size floor. Named outright; a blocklist cannot guess but never misses.
2. `isPastedGraphic()` — any OTHER nameless `/img/a/` URL is probed at s72 (~3KB)
   and its content-type read: JPEG = camera photograph = stays; PNG/GIF/WebP =
   pasted graphic = dropped. Any doubt (fetch error, missing type) KEEPS the URL.
3. `atSize()` compound-token fix — the muddy tile was a REAL photograph
   (DSC02368.JPG) stored as its `s72-w640-h426-c` feed-thumb crumb. Now rewritten
   to /s1600/ sharp, and deduped against the same photo's body row.
4. The three avatar tiles (w72-h72-p-k-no-nu) were stale rows — dead since round
   57's sieve, pruned by the first post-deploy sync.

**Patch:** root `omkar-ux-redesign.patch` — sha256
`6a448fe49c721e33b72c2719874fe0e9e6d5e6ce4781c56f85ec1842ed0210ac`, 15,736 bytes,
subject "The gallery checks the bytes and sharpens the thumbs (round 59)".
4 files +213/−12 (api/gallery-sync.js, tests/round57, round58, round59-new).
Gates: 44 files / 659 tests, eslint clean, vite build green; am-replay byte-match
x3 on the round-58 base.

**No cleanup SQL:** the auto-prune deletes rows a fresh sync does not re-see.

# ROUND 58 (2026-10-17) — SUPERSEDED by round 59, never shipped alone to origin

**What:** round 57 stopped the page FURNITURE; round 58 stops junk the blogger's
editor pasted INSIDE post bodies, and mud. The owner's screenshots after 57: a crisp
circular emblem, a red clipart graphic, and blurry tiles = tiny sources upscaled to
s1600. Two gates now sit behind the body slice in api/gallery-sync.js, applied to
every source URL:

1. `isLogoFile()` — any URL whose decoded path contains "logo" is the Samithi's own
   mark (Omkar%20Logo%20Final%20Transparent.png), never a photograph.
2. `declaredSize()` / `MIN_SOURCE_PX = 400` — Blogger URLs declare their pixels
   (/w640-h426/, /s1600/, =s640, s72-w640-h426-c). Anything declaring < 400px is
   dropped: avatars (w72-h72), header strips (=s60), small embeds (w200-h150),
   /s72-c/ crumbs. Real event photographs (w640-h426 and up) all pass. URLs with NO
   size token are trusted — guessing would drop real pictures.

**No cleanup SQL needed:** the round-57 auto-prune deletes rows a fresh sync does not
re-see; the first sync after this deploy clears emblem, mud and logo rows.

**Base:** the round-57 state of api/gallery-sync.js, tests/round54-gallery-feed.test.js,
tests/round55-gallery-source.test.js (fixtures moved to real photograph sizes) — so
round 57 MUST be applied first. New file: tests/round58-quality-gates.test.js.

**Patch:** root `omkar-ux-redesign.patch` — sha256
`216b2adda525e0519e6536b25401bb8eff19c0acff733dfdea16708390cc524e`, 11,680 bytes,
subject "The gallery demands real pixels and no logo files (round 58)". Gates:
43 files / 653 tests, eslint clean, vite build green; am-replay byte-match x3.

# ROUND 57 (2026-10-17)

**What:** the gallery sync stopped pulling page furniture. The owner's ruling after
the first live sync: the blog's header logo (Header1_headerimg), a sidebar widget
image (Image1_img), the profile photo (which is the Omkar logo itself) and the 72px
comment avatars (w72-h72-p-k-no-nu — the "bad low-quality pics") were all landing in
the gallery. Fix: postBodyHtml() reads ONLY the slice between
`class="post-body entry-content"` and the post-footer — the post's own photographs —
plus a JUNK_URL second sieve (comment avatars + bare tiny sizes like =s60). Feed
thumbnails (/s72-c/, /s72-w640-h426-c/) deliberately pass the sieve. Missing markers →
empty slice → feed content/thumbnail fallback, never a guess.

**No cleanup SQL needed:** junk rows already in the table are not re-seen by the next
sync, and the per-host prune deletes whatever a run did not re-see.

**Patch:** `public/omkar-round57.patch` (also root `omkar-ux-redesign.patch`)
sha256 `46958b3662defff8c6e2ee41cd749148af7997d176757f39cd7dd1c887c618c8`,
12,454 bytes, 3 files +174/−5.
Subject: "The gallery takes the photographs, not the furniture (round 57)".
Base: round-55 state of these files. FILE-DISJOINT from round 56 — applies cleanly
before OR after it, either order. Am-replay verified byte-identical on all 3 files.

**Files:** api/gallery-sync.js, tests/round55-gallery-source.test.js,
tests/round57-post-body.test.js (new).

**Gates:** 42 test files / 648 tests green (with round 56 in the tree), eslint clean,
vite build green.

**Ops after apply+push:** no SQL, no env changes. Re-trigger
`https://omkarsamithi.com/api/gallery-sync?secret=<CRON_SECRET>` — expect
`{"ok":true,"blogs":[{"host":"omkarsamithi.blogspot.com","posts":33,"images":N}]}`
with N LOWER than before (the junk left), and the gallery free of logos/avatars.
Optional proof (SQL editor): 
`select count(*) from public.gallery_blog_images where url ilike '%w72-h72%' or url ilike '%logo%' or url ilike '%=s60';`
→ expect 0.

# ROUND 56 — CURRENT (2026-10-17)

**What:** three audit fixes in one patch — (A1) the CSP now allows the feed hosts the
app dials (omkarsamithi.blogspot.com in script-src; www.googleapis.com in script-src
and connect-src), so the homepage blog/video feeds and the website-side new-post/new-video
reminder line come back to life in production; (B2 + owner ruling) the homepage
"From Our Gallery" strip shows the NEWEST blog post's photos in post order (lead tile
names the event once; curated six remain the fallback); (B1) the gallery pages its grid
in batches of 24 with a "Load more" button, and past 12 photos the lightbox shows a
"5 / 212" counter instead of a dot row (curated set keeps arrows + dots).

**Patch:** `public/omkar-round56.patch` (also root `omkar-ux-redesign.patch`)
sha256 `f17e08cb3c85f2a18585501259af5eeeb8c2d0a320c0713cdeb614d3d992b705`,
19,858 bytes, 7 files +245/−17.
Subject: "The feeds come back to life; the homepage leads with the newest event; the
gallery survives its own success (round 56)".
Base: round-55 HEAD (r52/r53/r55 all owner-applied and live). Am-replay verified
byte-identical on all 7 files.

**Files:** vercel.json, src/components/GalleryView.jsx, src/components/GalleryStrip.jsx,
src/utils/gallery.js, src/data/content.js, src/styles.css,
tests/round56-strip-scale-csp.test.js (new).

**Gates:** 41 test files / 642 tests green, eslint clean, vite build green.

**Ops after apply+push:** none — no SQL, no env changes; Vercel redeploys on push.
Verify: homepage "From the Blog" shows the newest actual post (ಓಂಕಾರ ನಾದಾಮೃತ ೨೦೨೬,
Oct 2026); homepage strip shows the newest event's photos; #/gallery shows 24 at a
time with "Load more"; open a photo → counter, arrows, caption link still work.

# ROUND 55 — CURRENT (2026-10-16)

**What:** gallery sync fixed to actually pull the Samithi's blog, and narrowed to
that one blog (omkarsandesh chucked by the owner's ruling; its rows are deleted
automatically by the sync itself — no hand-run SQL).

**Why the Samithi images were missing (round 54 live bug):** modern Blogger feed
entries for omkarsamithi.blogspot.com carry NO `content` field — only a summary
plus one thumbnail — while the 2014-era sandesh entries still embed their HTML.
So round 54's content-parsing sync found zero Samithi images. The fix reads each
post's PAGE (six at a time); the feed body and entry thumbnail are fall-backs.

**Patch:** `public/omkar-round55.patch` (also root `omkar-ux-redesign.patch`)
sha256 `bf5ff47c3dba5b4f63a71e46d0dfcabaf906ca6a129b78b67e0d4d56679854b4`,
13,318 bytes, 3 files +174/−21.
Subject: "One blog, and the images come from the post pages (round 55)".
Base: round-54 HEAD. Am-replay verified byte-identical on all 3 files.

**Files:** api/gallery-sync.js, tests/round54-gallery-feed.test.js,
tests/round55-gallery-source.test.js (new).

**Gates:** 40 test files / 632 tests green, eslint clean, vite build green.

**Ops after apply+push (Vercel auto-deploys):** no env or SQL changes needed.
Re-trigger `https://omkarsamithi.com/api/gallery-sync?secret=<CRON_SECRET>` —
expect `{"ok":true,"blogs":[{"host":"omkarsamithi.blogspot.com","posts":33,
"images":N}]}` with N well above 0, and the sandesh rows gone from the table.
Cron (1st+15th, 04:00 UTC) picks up new posts by itself.

**Still unapplied, file-disjoint from r55:** rounds 52 and 53.

# ROUND 54 — CURRENT (2026-10-15)

    omkar-ux-redesign.patch        1 commit · 40,494 bytes
    sha256 1886f361e9c13d947b6098e0f0aa1f1c01a65d2ae47b282b817b2298c8871200
    base   the owner's round-49 HEAD (b099c59) or his round-52/53 HEAD —
           none of these ten files moves in rounds 52 or 53
    also   public/omkar-round54.patch (same bytes)

Ten files, +473 / −355 (the deletions are mostly PhotosAdmin.jsx itself).

OWNER STEPS BESIDES THE USUAL APPLY (in this order):
  1. apply + push the patch (Vercel deploys the function);
  2. Supabase SQL editor: run supabase/migrations/0003_gallery_blog_images.sql
     (the runbook quotes it in full);
  3. Vercel env: SUPABASE_SERVICE_ROLE_KEY (Supabase → Settings → API,
     server-side only, never chat) and CRON_SECRET (any long random
     string; PowerShell [guid]::NewGuid().Guid); redeploy;
  4. manual first fill: open
     https://omkarsamithi.com/api/gallery-sync?secret=<CRON_SECRET>
     once — the cron itself then runs 04:00 UTC on the 1st and 15th.

WHAT IT DOES: the gallery leads with EVERY image of EVERY post of both
Omkar blogs (tile size + lightbox size, captions = post titles, lightbox
caption links to the post), refreshed fortnightly by Vercel Cron; the
dashboard's Photos section is deleted entirely.

---
# ROUND 53 — CURRENT (2026-10-14)

    omkar-ux-redesign.patch        1 commit · 4,594 bytes
    sha256 7cb95e336d8d53ee89f1249d4c7eaafb94be5abea49e3be9b7207940fe6a0399
    base   EITHER the owner's round-49 HEAD (b099c59) OR his round-52 HEAD —
           none of these three files moves in round 52, so it applies on both
    also   public/omkar-round53.patch (same bytes)

Three files, +41 / −3:

    config/apps-script.gs          ADMIN_EMAIL = omkarsamithi@gmail.com
                                   (was the day-one placeholder)
    config/README.md               step 3 no longer asks for the change
    tests/round53-admin.test.js    guards the address, the readme, and the
                                   boundary (database allowlist, never the
                                   VITE_ADMIN_EMAILS hint)

ADDING THE ADMIN ITSELF IS A DATABASE ROW, NOT CODE — the owner runs, in
the Supabase SQL editor:

    insert into public.admins (email, note)
    values ('omkarsamithi@gmail.com', 'Samithi committee admin')
    on conflict (email) do nothing;

The deployed Apps Script project also needs the same one-line address
change plus Deploy → Manage deployments → new version, or form
notifications keep going to the old placeholder.

---
# ROUND 52 — CURRENT (2026-10-14)

    omkar-ux-redesign.patch        1 commit · 22,639 bytes
    sha256 2fd5fa865837c16a00e203b38d85d9db875206d0d5c983371d7293dc79aba0e4
    base   the owner's HEAD after round 49 (subject ends "(round 49)", pushed b099c59)
    also   public/omkar-round52.patch (same bytes)

Nine files, +203 / −13. ROUNDS 50 AND 51 ARE FOLDED INTO THIS PATCH — apply
neither of them alone. Round 52 is round 51's content with the index.html
hunks re-anchored: the owner's index.html carries nine head lines this
tree does not (his charset meta sits at line 13, this tree's at line 4;
everything after shifts +9), measured from his own findstr paste. The
hunks now anchor only on measured lines, and carry trailing context
because both git and patch reject hunks that end without it.

Proven against three head shapes: this tree's, his measured shape (nine
dummy head lines), and a second insertion below the fonts block — all
apply clean and land byte-identical (his nine lines preserved untouched).

    index.html                     viewport-fit=cover; apple-mobile-web-app-title
    src/styles.css                 safe-area insets; html ground; the drawer's
                                   two :has() rules become one html.drawer-open class
    src/utils/push.js              isIos() (incl. iPadOS posing as Mac)
    src/components/NotifyPanel.jsx iOS route as the panel's state line
    src/components/Header.jsx      toggles html.drawer-open with the menu
    src/data/content.js            the two iOS lines, EN + KN
    tests/round50-ios.test.js      the iOS shell guards
    tests/round51-ios-perf.test.js the stutter guards
    tests/navigation-guards.test.js drawer-lock guard follows the class

THE STUTTER: Safari's :has() invalidation is document-wide; the scroll
loop's two per-frame transform writes re-matched both :has(.nav-drawer)
rules against the whole document mid-gesture — the iPhone-only lag in
the logo flight. Chrome/Firefox invalidate finely, hence Android was fine.

---
# ROUND 51 — FOLDED INTO ROUND 52, DO NOT APPLY ALONE (2026-10-14)

    omkar-ux-redesign.patch        1 commit · 22,501 bytes
    sha256 ac731a4c9b1bdbbed034fdc3d9f772ad548021bcbbdad6329a3684b48c358dfb
    base   the owner's HEAD after round 49 (subject ends "(round 49)", pushed b099c59)
    also   public/omkar-round51.patch (same bytes)

Nine files, +203 / −13. ROUND 50 IS FOLDED INTO THIS PATCH — do NOT apply
omkar-round50.patch first; it lives on only as history. If the owner's HEAD
already ends "(round 50)", stop: this patch will not apply and a perf-only
follow-up is needed instead.

    index.html                     viewport-fit=cover; apple-mobile-web-app-title
    src/styles.css                 safe-area insets; html ground; the drawer's
                                   two :has() rules become one html.drawer-open class
    src/utils/push.js              isIos() (incl. iPadOS posing as Mac)
    src/components/NotifyPanel.jsx iOS route as the panel's state line
    src/components/Header.jsx      toggles html.drawer-open with the menu
    src/data/content.js            the two iOS lines, EN + KN
    tests/round50-ios.test.js      the iOS shell guards
    tests/round51-ios-perf.test.js the stutter guards (no :has(), class carries
                                   both meanings, will-change, passive+transform-only)
    tests/navigation-guards.test.js drawer-lock guard follows the class

THE STUTTER: Safari's :has() invalidation is document-wide; the scroll
loop's two per-frame transform writes re-matched both :has(.nav-drawer)
rules against the whole document mid-gesture — the iPhone-only lag in
the logo flight. Chrome/Firefox invalidate finely, hence Android was fine.

Verified by replay onto a reconstruction of the post-round-49 tree: git am
applies clean and all nine files come out byte-identical to the tree that
passed 37 test files / 614 tests, eslint and npm run build.

---
# ROUND 50 — FOLDED INTO ROUND 51, DO NOT APPLY ALONE (2026-10-14)

    omkar-ux-redesign.patch        1 commit · 16,236 bytes
    sha256 43e4272922e682ca2aec60fbde7bfe6845bf4506a103e05931af4f1a39713b6d
    base   the owner's HEAD after round 49 (subject ends "(round 49)", pushed b099c59)
    also   public/omkar-round50.patch (same bytes)

Six files, +141 / −11:

    index.html                    viewport-fit=cover; apple-mobile-web-app-title
    src/styles.css                safe-area insets for header, bell panel,
                                  toast, footer, lightbox close; html ground
    src/utils/push.js             isIos() (incl. iPadOS posing as Mac)
    src/components/NotifyPanel.jsx iOS route as the panel's state line
    src/data/content.js           the two iOS lines, EN + KN
    tests/round50-ios.test.js     nine guards over all of it

iOS behaviour: installed home-screen app runs edge-to-edge and clears the
notch; Web Push only exists inside that installed app on iOS 16.4+, so a
tab-tapping iPhone owner is told the home-screen route instead of a dead
end. No service-worker bump: network-first shell, nothing precached changed.

Verified by replaying onto a reconstruction of the post-round-49 tree:
`git am` applies clean and all six files come out byte-identical to the
tree that passed 36 test files / 610 tests, eslint and `npm run build`.

---
# ROUND 49 — CURRENT (2026-10-14)

    omkar-ux-redesign.patch        1 commit · 4,201 bytes
    sha256 b00e1f9dfd0ef1259152327d928a56ea8bccb4152a9a0a52355f64292cdf0c83
    base   the owner's HEAD after round 48 (subject ends "(round 48)", pushed d18a02a)
    also   public/omkar-round49.patch (same bytes)

Two files, +32 / −14:

    vercel.json                 the round-48 www->apex 308 goes; only the
                                round-41 omkar-app.vercel.app hop stays
    tests/round46-pwa.test.js   the "pin the www rule" guard becomes two
                                loop guards: no redirect may carry the www
                                or bare-apex host, and every catch-all rule
                                must carry a host condition

WHY: an external hop (registrar forwarding / the Vercel domain setup)
already sends omkarsamithi.com to www.omkarsamithi.com. Round 48's return
hop closed the circle — apex -> www -> apex -> www — and every visit on
both hosts died with ERR_TOO_MANY_REDIRECTS. The www/apex relationship is
owned by that external layer alone; vercel.json must never add an
opposing hop. Installs on whichever host serves are fixed by the other
half of round 48, which stays live: relative manifest start_url, scope
and icon srcs, identity locked at "/".

STATUS OF THE NEIGHBOURS:
    round 46  1bffee51  WITHDRAWN as a direct apply (lives on only as the
                        owner's reverted commit); its content is inside 48
    round 47  c7d48dca  WITHDRAWN (inside 48)
    round 48  7c0e94ec  APPLIED AND PUSHED (d18a02a). Manifest half is
                        LIVE and stays. Redirect half is superseded by 49.
    round 49  b00e1f9f  APPLIED AND PUSHED BY THE OWNER (2026-10-14) as
                        b099c59, on top of round 48. Loop gone; the
                        external hop owns www/apex alone now.
                        LIVE-CONFIRMED 2026-10-14: apex renders on laptop
                        and phone; laptop Chrome offers the address-bar
                        Install button (installability silent); a phone
                        reports "This app is already installed" (WebAPK
                        present). Install saga closed pending per-person
                        bell opt-ins.

Verified on a clean checkout of the post-round-48 tree: `git am` applies
with no conflicts and the resulting vercel.json, test file and manifest
are byte-identical to the tree that passed 35 test files / 601 tests,
eslint and `npm run build`.

AFTER APPLY: browsers that hit the loop have the 308/301 cached. Verify
in an incognito window first; then clear "cached images and files"
(all time) in the normal window — cookies untouched, admin session kept.

---
# Where things stand

## GitHub `main` = `fdefffe` — round 25 is merged and deployed

`fdefffe` ("the header wordmark keeps the whole name on phones") is your current
main, live on Vercel. Everything before it is in too, back to the redesign
(PR #15).

This delivery is **incremental on `fdefffe`**: one removal (round 26) — the Om
mark leaves the Seva function row. Notifications (round 15) stay queued by your
choice.

## Waiting to go in — one patch, based on current `main`

    omkar-ux-redesign.patch        1 commit · 6,129 bytes
    sha256 2978c6aac1898e0167abc35062c35b5b3c4fd04ede6a1d07ad2cd2a0823ca47e
    base   fdefffe (current main)
    tree   after `git am`  10136375200ac25f1595dc1c853a66f70c9adb48

Three files, +20 / −34:

    src/components/SevaView.jsx      the OmMark component and its one use go
    src/styles.css                   the .om-mark rule goes
    tests/gallery-images.test.js     the two glyph guards become two absence guards

Every earlier round is in your main now; those patches are archived in
superseded/ and this one applies on top of them. It is text only — no binaries.

Verified on a clean checkout of `fdefffe`: `git am` applies with no conflicts, the
resulting tree is `10136375…`, byte-identical to the one the tests and the build
ran in (`diff -rq`, and all 121 files compared blob by blob; the applied tree
builds bundles with the same hashes as the workspace). The same patch with CRLF
line endings applies with `git am --ignore-whitespace` and produces the same
tree.

**`git am` is the only command needed.**

    git am omkar-ux-redesign.patch

Then redeploy on Vercel — twelve new files are added under `public/`.

## 0. Round 40 — the launch cuts and the owner's new rulings

The testing-phase furniture leaves, as promised when it was added: the
omkar-diag receipt stamp is out of the service worker, the bell panel's
diagnostic line and its three content keys are out of both languages,
and the round-38 guard test keeps only the handler guards that stay
forever. Enable and Disable now wear the very same button.

The owner's new rulings, bilingual wherever text moves:
  - seva cards are a MULTI-SELECT; the stored row joins chosen titles
    with " + ";
  - the seva contact field is an Oman number: digits only, at most
    eight, and submit refuses anything that is not exactly eight
    (contactDigits flash, EN + KN);
  - first seva renamed Prasada/Naivedya / ಪ್ರಸಾದ/ನೈವೇದ್ಯ;
  - caption under the name keeps its long sentence but ends
    "...through devotion, music and knowledge" (EN) /
    "...ಭಕ್ತಿ, ಸಂಗೀತ ಮತ್ತು ಜ್ಞಾನದ ಮೂಲಕ..." (KN) — the owner's
    correction of the earlier motto ruling;
  - light ground = silk ivory #F6EBDD;
  - admin gains per-row Delete on Seva signups and on Messages,
    behind a confirm. The …_admin_delete RLS policies and the delete
    grant exist since migration 0001 — NO SQL change needed.

    omkar-ux-redesign.patch        1 commit · 35,820 bytes
    sha256 8a231ff7f505c17fd4710698c9981fbaa4bfdd19a8f8fb13f9c1469b371f6288
    base   round 39 (main whose HEAD subject ends "(round 39)")
    status APPLIED AND PUSHED BY THE OWNER (2026-10-13) — round 40 is
           live on Vercel; this section is now a record, not a to-do.

Nine files, +259 / -147:

    src/data/content.js                 names, caption, 8-digit keys, cuts
    src/components/SevaView.jsx         multi-select + 8-digit contact
    src/components/NotifyPanel.jsx      diag line out, uniform button
    public/sw.js                        receipt stamp out
    src/styles.css                      silk ivory light ground, checkbox mark
    src/admin/views/SevaAdmin.jsx       per-row Delete
    src/admin/views/MessagesAdmin.jsx   per-row Delete
    tests/round38-guards.test.js        keeps the forever-guards only
    tests/round40-launch-cuts.test.js   twelve guards, all red on bare r39

Apply (PowerShell, one line at a time):

    cd C:\Users\HARSHA\Omkar-App
    git show -s --format=%s HEAD
        -> if it ends "(round 38)": apply round 39 FIRST
           (preview address + /omkar-round39.patch, its own certutil
           1348b47a…, git am, push, AND its functions deploy), then
           continue here. If it ends "(round 39)": continue now.
    git am --abort
    copy $HOME\Downloads\omkar-ux-redesign.patch .
    certutil -hashfile omkar-ux-redesign.patch SHA256
        -> 8a231ff7f505c17fd4710698c9981fbaa4bfdd19a8f8fb13f9c1469b371f6288
    git am omkar-ux-redesign.patch
        -> Applying: The launch cuts and the new rulings: many sevas,
           eight digits, silk ivory, one uniform bell button, and rows
           the dashboard can delete (round 40)
    git diff --shortstat HEAD~1 HEAD
        ->  9 files changed, 259 insertions(+), 147 deletions(-)
    findstr /C:"Prasada/Naivedya" src\data\content.js
    findstr /C:"F6EBDD" src\styles.css
    findstr /C:"contactDigits" src\components\SevaView.jsx
        -> one printed line each
    git push origin main

No edge-function change this round: no `supabase functions deploy`
(unless you came through the round-39 chain above — that round's
deploy is still required once, if it has not happened yet).

Vercel redeploys by itself. Then, per device: phones swipe-closed,
reopen, 10 s, closed; laptop Ctrl+Shift+R site and admin. What to look
at: Seva page takes several cards at once and refuses a 7-digit number;
light theme ground is silk ivory; the caption under the name reads
Bhakti, sangeeta mattu jnana; the bell panel is title + state line +
one uniform button, no diagnostic line; admin Seva signups and
Messages rows carry a Delete button.

Still pending, unchanged: rotate the CRON_TOKEN that appeared in
screenshots (guid, `supabase secrets set CRON_TOKEN=…`,
`select cron.unschedule(9);`, reschedule the same 10-minute curl).

## 0a. Round 39 — two swapped HMAC arguments, restored to the standard (THE RING ROUND — applied, the phones rang)

Rounds 29-38 encrypted every push payload with the PRK derived as
HMAC(ikm, salt). RFC 8188 (via RFC 5869) mandates HKDF-Extract(salt, ikm)
= HMAC(salt, ikm). The reversed order is self-consistent - our own round
trip decrypts fine - but every real browser derives the correct key,
fails to decrypt, and DROPS the push silently before any service worker
sees it. FCM still answers 201, the admin still says accepted, and no
device ever rings. That single swapped argument is the whole saga.

RFC 8291 appendix A pins the correct order: the new test encrypts the
RFC's published example byte-for-byte and decrypts the RFC's published
ciphertext. On bare round-38 code 3 of the 5 new tests fail.

    omkar-ux-redesign.patch        1 commit · 11,815 bytes
    sha256 1348b47aa0e54e590622f5c775195d2cfba72b523cac168f76398c5d0adc4972
    base   round 38 (your current main, tree 90ce063f168c91ddc6a670487e26b8f31d966170)

Four files, +174 / -7:

    supabase/functions/push-send/webpush.ts   prk = HMAC(salt, ikm), the edge sender
    tools/push-crypto.mjs                     the same fix in the PowerShell sender
    tests/push.test.js                        its subscriber side carried the same swap
    tests/round39-webpush-vector.test.js      RFC 8291 appendix A, pinned forever

Apply (PowerShell, one line at a time):

    cd C:\Users\HARSHA\Omkar-App
    git am --abort
    copy $HOME\Downloads\omkar-ux-redesign.patch .
    certutil -hashfile omkar-ux-redesign.patch SHA256
        -> 1348b47aa0e54e590622f5c775195d2cfba72b523cac168f76398c5d0adc4972
    git am omkar-ux-redesign.patch
        -> Applying: Two swapped HMAC arguments, restored to the order the
           standard mandates (round 39)
    git diff --shortstat HEAD~1 HEAD
        ->  4 files changed, 174 insertions(+), 7 deletions(-)
    findstr /C:"hmacKey(salt), ikm" supabase\functions\push-send\webpush.ts
        -> one printed line
    findstr /C:"hkdfExtract(saltBuf, ikm)" tools\push-crypto.mjs
        -> one printed line
    git push origin main

**THIS ROUND CHANGES EDGE CODE — the deploy is REQUIRED, not optional:**

    supabase functions deploy push-send --no-verify-jwt

Then Vercel redeploys by itself (green Ready). No device reload is needed
for the fix itself - the sender was the broken half - but do the usual
close/reopen once per phone and Ctrl+Shift+R on the laptop so the round-38
worker is certainly in control, then: admin -> Push -> one English line,
one Kannada line -> Send to everyone, phones closed. THIS is the send that
should ring. The bell panel's diagnostic line then reads "reached and
rang it" on the phones and "told in the tab" on the open laptop.

Still pending, unchanged: rotate the CRON_TOKEN (it appeared in
screenshots) - guid, `supabase secrets set CRON_TOKEN=...`,
`select cron.unschedule(9);`, reschedule the same 10-minute curl.
At full launch, remove the testing-phase diagnostic line (see 0b).

## 0b. Round 38 split — APPLIED and live; kept for the record

The owner's Downloads folder still held the round-37 patch, so round 37
went live without round 38: the old service worker's push handler still
read event.data.text() INSIDE the catch for a failed .json(), and .text()
on an unusable payload throws too — the handler rejected, and every
device stayed silent while the sender honestly reported "accepted".
This patch (base = round 37, tree 29621528…) is the split form of the
round-38 half of the consolidated patch in §0a; use THIS one when main
is at 3480d03, and the consolidated one only when main is at round 36.

Guards every step of the push handler, wraps showNotification, stamps
{at, mode} into the "omkar-diag" cache (kept across worker updates), and
teaches the bell panel to read it back as one testing-phase line
(pushDiagNone / pushDiagTab / pushDiagRing, both languages).

Expected apply outputs on a round-37 base:

```
60fb40bc612c8a1a10af1614546d4de513c0210420c88b719c8f19ef7b319126
Applying: A push that reaches a device may never again vanish without a fingerprint (round 38)
90ce063f168c91ddc6a670487e26b8f31d966170
 4 files changed, 161 insertions(+), 18 deletions(-)
```

No edge-function change. After Vercel's redeploy, EVERY device must take
the new worker once (phones: close and reopen the installed app; laptop:
Ctrl+Shift+R), then one send and the panel's diagnostic line on each
device names the world: no push yet / told in the tab / rang it.

## 0c. Rounds 37+38 consolidated — one patch from the round-36 base

GitHub's main was found rewound to round 36 (the round-37 commit vanished
from the remote; a force-push or hard reset outside this session), which
is why uploads appeared to change nothing: the live site kept serving
round 36. This single patch carries BOTH missing rounds from the round-36
tree straight to the round-38 state, so history tangles cannot bite again:

- round 37: the panel becomes title + state line + Enable/Disable +
  testing-phase diagnostics only (intro, promise list, footnote and the
  "Done —" sentence removed in code and in both languages); the admin
  dashboard gains the push listener it never had (PushInlineStrip under
  the sticky admin bar).
- round 38: the service worker's push handler can no longer reject
  silently (the old `.text()`-inside-catch death); every push stamps a
  `{at, mode}` receipt into the "omkar-diag" cache and the bell panel
  reads it back as one line: no push yet / told in the tab / rang it.

Files (7): public/sw.js, src/components/NotifyPanel.jsx,
src/data/content.js, src/styles.css, src/admin/AdminApp.jsx,
tests/round37-guards.test.js, tests/round38-guards.test.js.
No edge-function change: no `supabase functions deploy` needed.
Verified: applies cleanly onto a reconstructed round-36 state and
reproduces the gated tree byte-for-byte (28 files / 567 tests green).

Apply (PowerShell, repo folder):

```
cd C:\Users\HARSHA\Omkar-App
git am --abort
copy $HOME\Downloads\omkar-ux-redesign.patch .
certutil -hashfile omkar-ux-redesign.patch SHA256
git am omkar-ux-redesign.patch
git show -s --format=%s HEAD
git diff --shortstat HEAD~1 HEAD
findstr /C:"omkar-diag" public\sw.js
git push origin main
```

Expected outputs, each on its own line:

```
<the sha printed beside this section in chat>
Applying: Rounds 37+38 consolidated: the panel surgery, the listening dashboard, and the push that can no longer die silently
Rounds 37+38 consolidated: the panel surgery, the listening dashboard, and the push that can no longer die silently
 7 files changed, 290 insertions(+), 49 deletions(-)
(one or more matching sw.js lines)
```

Vercel redeploys by itself. Then EVERY device takes the new service
worker once (phones: swipe the installed app closed and reopen; laptop:
Ctrl+Shift+R site and admin), one send from the dashboard, and the bell
panel on each device shows its diagnostic line — the three worlds that
end all guesswork.

STANDING SECURITY ITEM: the cron token appeared in screenshots twice and
is burned. Rotate it (new guid → `supabase secrets set CRON_TOKEN=…` →
unschedule the current jobid → schedule the same curl with the new
token) and delete those screenshots.

## 0d. Round 38 — a push that reaches a device may never again vanish without a fingerprint

The three-device silence had a code-level culprit at last: the service
worker's push handler read `event.data.text()` INSIDE the catch for a
failed `.json()` — and `.text()` on an undecryptable/malformed payload
throws too, so the async body rejected: no notification, no in-tab line,
no trace, while the sender honestly reported "accepted". Every step of
the handler is now guarded (payload parse, client match, postMessage
hand-off, showNotification), so it always reaches a decision.

The decision leaves a receipt: `{at, mode: "ring" | "tab"}` is stamped
into an "omkar-diag" cache that survives worker updates (activate keeps
it). The bell panel reads it and shows one testing-phase line:

- pushDiagNone — "No push has reached this device yet." → look above the
  device (sender, FCM, keys, subscription).
- pushDiagTab — reached at HH:MM, told in the tab (site open in front of
  it) → the suppression rule working.
- pushDiagRing — reached at HH:MM and rang; if no sound was heard, the
  phone's battery sleep / DND swallowed it → look at the OS.

Files: public/sw.js, src/components/NotifyPanel.jsx, src/data/content.js
(pushDiagNone/Tab/Ring in both languages), tests/round38-guards.test.js
(all five fail on the bare round-37 base). No edge-function change: no
`supabase functions deploy` needed.

Apply (PowerShell, repo folder):

```
cd C:\Users\HARSHA\Omkar-App
git am --abort
copy $HOME\Downloads\omkar-ux-redesign.patch .
certutil -hashfile omkar-ux-redesign.patch SHA256
git am omkar-ux-redesign.patch
git show -s --format=%T HEAD
git diff --shortstat HEAD~1 HEAD
git push origin main
```

Expected outputs, each on its own line:

```
60fb40bc612c8a1a10af1614546d4de513c0210420c88b719c8f19ef7b319126
Applying: A push that reaches a device may never again vanish without a fingerprint (round 38)
90ce063f168c91ddc6a670487e26b8f31d966170
 4 files changed, 161 insertions(+), 18 deletions(-)
```

Vercel redeploys by itself. IMPORTANT after this deploy: every device
must reload the site once (close and reopen the installed app / hard
refresh the tab) so the NEW service worker takes control — the receipt
line only exists in the round-38 worker. Then send once and read the
bell panel's diagnostic line on each device; it names the world you are
in, and the next fix follows from it without guesswork.

## 0e. Round 37 — the panel becomes the state line and the button, and the dashboard learns to listen

- `src/admin/AdminApp.jsx` — new PushInlineStrip: the admin tree finally
  reads the service worker's `omkar:push` hand-off (the public site learned
  in round 35; the dashboard never did, so a send made from the owner's own
  laptop vanished in front of his eyes). Hung off the sticky admin bar's
  bottom edge, nine seconds, role="status".
- `src/components/NotifyPanel.jsx` — the owner's surgery: intro paragraph,
  four-bullet promise list, quiet-rule footnote and the "Done —" sentence
  are gone. The panel is title + state line (when on) + Enable/Disable +
  testing-phase diagnostics only (failure carries the database's words;
  an uninstalled browser is told once that rings live in the installed
  app). Enable-success sets no note (the state line IS the done); disable
  sets none (the button flipping back IS the off).
- `src/data/content.js` — removed in BOTH languages: alertsIntro,
  alertsItemProgram, alertsItemBlog, alertsItemVideo, alertsItemCustom,
  alertsQuiet, alertsOn, alertsOff.
- `src/styles.css` — .alerts-intro/.alerts-list rules removed; new
  `.admin-bar .push-inline { top: 100%; }`.
- `tests/round37-guards.test.js` — five guards; four fail on the bare
  round-36 base; round-34/35 panel contracts re-asserted inside.

No edge-function change this round: no `supabase functions deploy` needed.

Apply (PowerShell, repo folder):

```
cd C:\Users\HARSHA\Omkar-App
git am --abort
copy $HOME\Downloads\omkar-ux-redesign.patch .
certutil -hashfile omkar-ux-redesign.patch SHA256
git am omkar-ux-redesign.patch
git show -s --format=%T HEAD
git diff --shortstat HEAD~1 HEAD
git push origin main
```

Expected outputs, each on its own line:

```
28282353c532fe337966bfdf7d15e74ed605adfb2de29badb7589f5dac64a897
Applying: The panel becomes the state line and the button, and the dashboard learns to listen (round 37)
296215287f57427b2bc4e7313ff2a19a89adc47b
 5 files changed, 129 insertions(+), 31 deletions(-)
```

Vercel redeploys by itself. Launch-day cut list (owner's ruling): the
installed-app gate line and, if he wishes, the busy line are the only
testing-phase sentences left in the panel; everything else here is
permanent product.

## 0f. Round 36 — name every header in the preflight, and give the dashboard a plain-fetch fallback

The sender was provably alive (a plain tab GET answered
`{"error":"POST only"}`) while the dashboard's Send died with
"Failed to send a request to the Edge Function" — a fetch-level death:
the browser itself refused the cross-origin POST. supabase-js decorates
every invoke() with `apikey` and `x-client-info` on top of
`authorization`; the function's CORS allow-list never named them, so the
preflight was refused before the request left the machine.

What changed (4 files):

- `supabase/functions/push-send/index.ts` — the CORS allow-list now names
  authorization, content-type, x-cron-token, apikey, x-client-info and
  x-supabase-api-version, plus `access-control-max-age: 86400`.
  **Redeploy after applying: `supabase functions deploy push-send --no-verify-jwt`.**
- `src/admin/views/PushAdmin.jsx` — if invoke() fails at fetch level, a
  plain fetch retries with only authorization + content-type (headers
  every allow-list on this function has always named) and reports the
  sender's HTTP answer verbatim if even that fails. The queue row exists
  either way; nothing is ever lost.
- `tests/round35-guards.test.js` — the send-ask assertion now accepts
  either spelling (invoke alone, or invoke + fallback).
- `tests/round36-guards.test.js` — pins the allow-list, the max-age and
  the fallback; all four guards fail on the bare round-35 base.

Apply (PowerShell, repo folder):

```
cd C:\Users\HARSHA\Omkar-App
copy $HOME\Downloads\omkar-ux-redesign.patch .
certutil -hashfile omkar-ux-redesign.patch SHA256
git am omkar-ux-redesign.patch
git show -s --format=%T HEAD
git diff --shortstat HEAD~1 HEAD
git push origin main
supabase functions deploy push-send --no-verify-jwt
```

Expected outputs, each on its own line:

```
e5cb5f1570c9698c04a64082e70f3f9dc382fdabf6413d1e2992a3b9ba03f5e5
Applying: Name every header in the preflight, and give the dashboard a plain-fetch fallback (round 36)
196ebd169894ac41c6285cd23a0fd73ea02886ab
 4 files changed, 92 insertions(+), 5 deletions(-)
Deployed Functions on project lmuvmgplqjrmuinrmkkz: push-send
```

Vercel redeploys by itself on the push. Afterwards the dashboard's
Send to everyone reaches the sender from any browser, and the note
carries the sender's own counts as since round 35.

## 0g. Round 35 — the bell rings when enabled, the panel outranks the logo, and the send line tells the truth

Three failures the owner's own phone reported, fixed at the seams. The base
of this patch is the owner's round-34 commit `9fbc8a9` (tree `a479dc16…`),
i.e. exactly what `main` holds today.

What changed (7 files):

- `src/styles.css` — `.notify-scrim` / `.notify-panel` move from z 70/71 to
  z 1300/1301: above the flying hero mark (z 1200) and the header (z 1100),
  below the lightbox (z 2000) and the toast (z 3000). The open panel is a
  modal door; the logo no longer floats on top of its text. New
  `.push-inline` strip (z 5, one rank above `.remind-strip`): the quiet line
  under the header that shows a push which arrived while the site was open.
- `src/App.jsx` — listens for the service worker's `omkar:push` message
  (round 33's suppression hand-off, which until now NOBODY read, so a send
  made while the owner's app was open looked like a dead sender) and shows
  it in `.push-inline` for nine seconds, `role="status"`.
- `src/components/Header.jsx` — the bell wears its state: `BellRing`
  (bell with sound waves) whenever this device holds a subscription, plain
  `Bell` otherwise; re-reads on the `omkar:pushchange` event, so the icon
  flips the moment the panel enables or disables. Title/aria follow
  (`alertsStatusOn` when on).
- `src/components/NotifyPanel.jsx` — dispatches `omkar:pushchange` after
  enable and after disable.
- `src/admin/views/PushAdmin.jsx` — the "Send to everyone" note is now the
  sender's own answer: counts of subscribed / accepted / refused with the
  refusal codes, and a VAPID fingerprint comparison — the sender reports
  the first 12 characters of the key it signed with, the dashboard compares
  them with the first 12 of `VITE_PUSH_VAPID_PUBLIC_KEY`; a mismatch is the
  one failure no phone can ever report, and it now says its name.
- `supabase/functions/push-send/index.ts` — response gains `gone`,
  `errors` (refusal codes, capped at six) and `senderKey` (first 12 chars of
  the public half of the signing pair). **The function must be redeployed
  after this patch: `supabase functions deploy push-send --no-verify-jwt`.**
- `tests/round35-guards.test.js` — pins all of the above (z-order, the
  listener + strip, the ringing bell + the change event, the honest send
  line, the sender's refusal reporting). 10 guards; 8 of them fail on the
  bare round-34 base.

Apply (PowerShell, repo folder), after the usual download + certutil check:

```
cd C:\Users\HARSHA\Omkar-App
copy $HOME\Downloads\omkar-ux-redesign.patch .
certutil -hashfile omkar-ux-redesign.patch SHA256
git am omkar-ux-redesign.patch
git show -s --format=%T HEAD
git diff --shortstat HEAD~1 HEAD
git push origin main
supabase functions deploy push-send --no-verify-jwt
```

Expected outputs, each on its own line:

```
6e4a169e8ede016973fd0c89f194edd28fe4f26a1fc16334642379d5fbdc1b6c
Applying: The bell rings when enabled, the panel outranks the logo, and the send line tells the truth (round 35)
7114e620bb18c8bc977f29bc072e112c922b3f07
 7 files changed, 274 insertions(+), 11 deletions(-)
Deployed Functions on project lmuvmgplqjrmuinrmkkz: push-send
```

Then Vercel redeploys by itself (push to main). Behaviour afterwards:

- Open the bell panel: the hero mark sits BEHIND the scrim, text readable.
- Enable notifications: the header bell turns into the ringing bell at once.
- Send from the dashboard with the phone's app OPEN: the phone shows the
  quiet line under its header for nine seconds (no pop-up — the standing
  rule). With the app CLOSED or minimised: the phone rings.
- The send note now carries real counts; if the two VAPID halves ever
  disagree again, it says so in plain words instead of "Sent".

## 0h. Round 34 — the bell is the only door, and the save stops upserting

The evening's hunt, ended: every enable died at "storing the device
failed" because savePushSubscription sent
Prefer: resolution=merge-duplicates — PostgREST then runs an
ON CONFLICT DO UPDATE, and on THIS project that upsert path trips
row-level security for anon (HTTP 401, body 42501) while a plain insert
sails through. Policies, columns, keys, cache and service worker were
all innocent; the wire said so in the end (DevTools: 401 + RLS body).

  · the save is now a plain INSERT; a 409 (same device re-enabling) is
    followed by an explicit PATCH on that endpoint — two simple
    statements, no upsert, nothing for RLS to trip on;
  · the panel's failure note carries reason + detail, so a future
    failure names itself instead of saying "try once more";
  · the Alerts TAB IS GONE. The gold bell in the header opens a
    focus-trapped panel with everything the tab carried: what will
    arrive, the installed-app gate, enable/disable, the quiet-line
    promise. The old local-toast bell retires into it; the per-program
    reminder bells are untouched. Kannada parity for the new close
    label; every dead string removed.

Apply, as usual:

    certutil -hashfile omkar-ux-redesign.patch SHA256
    git am omkar-ux-redesign.patch

Hash, own line: be76391cf6da3aa816d4d802e85bbd9cb6b62a070933536a3a3c54d9f6c280e4
Size 34,137 bytes. Builds on 0f35b70 (round 33, already yours).

    git show -s --format=%T HEAD
    git diff --shortstat HEAD~1 HEAD

Expected, separate lines: a479dc16a8255d5baf24d5354e775877a73746ed, then
"11 files changed, 288 insertions(+), 239 deletions(-)". 543 tests green
(push.test and the guards now pin: no upsert header ever again, PATCH on
409, bell-only door, panel self-reporting; verified red against round 33).
ESLint clean; bundle 0.2 kB gzip SMALLER (the tab left). Push; Vercel
redeploys; no env change anywhere.

Then, on the phone: tap the GOLD BELL → panel → Enable notifications →
allow → "Done — this device will hear from the app itself." →
select id, lang from push_subscriptions; shows one row → admin Push →
custom block → Send to everyone → minimise the tab → the ring.

## 0i. Round 33 — notifications for everyone who asked, megaphone included

What the owner asked for, and what shipped:
  · the phone rings ONLY for people who installed the app and enabled
    notifications once, on the new public Alerts tab (EN/KN). Until the
    app is installed the tab explains how, in one sentence;
  · a visitor merely browsing never gets a pop-up: the service worker
    hands the push to any open window of the site instead, and the quiet
    line under the header tells them (moved dates, new post, new video);
  · after he presses Save on a program tile — or Send on a custom message
    — he does nothing else. A database trigger queues the date change,
    the edge function delivers the queue, and a ten-minute schedule polls
    the blog and YouTube feeds for anything new;
  · the push panel grew a custom block: English + Kannada message, sent to
    every subscribed device.

### Supabase, once, in the SQL editor (order matters)

    create table if not exists public.push_outbox (
      id bigint generated by default as identity primary key,
      kind text not null check (kind in ('program','blog','video','custom')),
      dedupe text not null,
      data jsonb not null default '{}',
      title_en text not null default 'Omkar Samithi',
      title_kn text not null default 'ಓಂಕರ ಸಮಿತಿ',
      body_en text,
      body_kn text,
      created_at timestamptz not null default now(),
      sent_at timestamptz,
      error text
    );
    create unique index if not exists push_outbox_pending_dedupe
      on public.push_outbox (kind, dedupe) where sent_at is null;
    alter table public.push_outbox enable row level security;

    create table if not exists public.push_feed_state (
      kind text primary key,
      last_id text not null,
      updated_at timestamptz not null default now()
    );
    alter table public.push_feed_state enable row level security;

    alter table public.push_subscriptions
      add column if not exists lang text not null default 'en';

    create or replace function public.push_queue_program() returns trigger
    language plpgsql security definer set search_path = public as $$
    begin
      if exists (
        select 1 from push_outbox o
        where o.kind = 'program'
          and o.dedupe = new.id::text || ':' || coalesce(new.starts_at::date::text, 'tba')
          and o.sent_at is not null
      ) then
        return new;
      end if;
      insert into push_outbox (kind, dedupe, data)
      values ('program',
              new.id::text || ':' || coalesce(new.starts_at::date::text, 'tba'),
              jsonb_build_object('title_en', new.title_en,
                                 'title_kn', new.title_kn,
                                 'starts_at', new.starts_at::date::text))
      on conflict (kind, dedupe) where sent_at is null
      do update set data = excluded.data, created_at = now();
      return new;
    end $$;

    drop trigger if exists push_queue_program on public.events;
    create trigger push_queue_program
      after insert or update of starts_at on public.events
      for each row when (new.published is true)
      execute function public.push_queue_program();

    create or replace function public.push_custom(body_en text, body_kn text)
    returns jsonb language plpgsql security definer set search_path = public as $$
    begin
      if auth.role() is null or auth.role() = 'anon' then
        raise exception 'sign in first';
      end if;
      insert into push_outbox (kind, dedupe, body_en, body_kn)
      values ('custom',
              'custom:' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint::text,
              body_en, body_kn);
      return jsonb_build_object('queued', true);
    end $$;
    grant execute on function public.push_custom(text, text) to authenticated;

    select supabase.schedule_function('push-send', '*/10 * * * *');

No policies on push_outbox / push_feed_state: only the trigger, the two
security-definer functions and the edge function (service role) ever touch
them, so anon can neither read the queue nor inject into it. Expected per
statement: "Success. No rows returned" (the last one returns one row).

### The sender itself (PowerShell, in the repo folder)

    npm i -g supabase
    supabase login
    supabase link --project-ref <the ref in your supabase.co dashboard URL>
    supabase secrets set VAPID_PRIVATE_KEY=<PRIVATE, 43 chars> VAPID_PUBLIC_KEY=<PUBLIC, 87 chars> BLOGGER_BLOG_URL=https://omkarfeedback.blogspot.com YOUTUBE_API_KEY=<same value as VITE_YOUTUBE_API_KEY in Vercel> YOUTUBE_CHANNEL_ID=<UC…>
    supabase functions deploy push-send

The VAPID pair MUST be the same one from round 29 (PUBLIC is already in
Vercel as VITE_PUSH_VAPID_PUBLIC_KEY; a different pair would orphan every
existing subscription, yours first). PRIVATE stays a function secret: it is
never in Vercel, never in the repo, never in a chat. If schedule_function
errors, say so and the cron gets replaced by an external ping with a
CRON_TOKEN secret.

### Apply the patch, as usual

    certutil -hashfile omkar-ux-redesign.patch SHA256
    git am omkar-ux-redesign.patch

Hash, own line: 14f9574d5299a8ffc5c71f6e61350d48883e0754797b6967bbbac3378f1c7634
Size 49,567 bytes. Builds on a8fbba8 (round 32, already yours).

    git show -s --format=%T HEAD
    git diff --shortstat HEAD~1 HEAD

Expected, separate lines: 8e1067b40995d5dc30c0bb22e040b521642dc699, then
"16 files changed, 962 insertions(+), 10 deletions(-)". 543 tests green
(new file pins the push wording against the in-tab strip in both languages
and pins the service worker's restraint; verified red against round 32).
ESLint clean. Bundle +2 kB gzip, all of it the new public page. Push; Vercel
needs no new variable.

### What to expect afterwards

  · a phone with the app installed: Alerts tab, Enable, allow — done once;
  · you save a date: every subscribed phone rings within seconds (the Save
    asks the sender directly), and again never for that same save;
  · a new blog post or video: within ten minutes, one ring per item;
  · push panel, custom block: both languages, Send to everyone;
  · a visitor on the website: nothing pops; the quiet line under the header
    already told them, in their language.

## 0j. Round 32 — a tile save can no longer land where the site never looks

What you hit: the tile said "saved — the site now shows exactly this", and
the site showed nothing of the sort. Not a cache, not the refresh. The
public events fetch reads ONLY rows with published = true (a column the
old free-form table carried), ordered by date; the round-31 tiles chose
their row by date alone and never wrote `published`. So when the row they
edited was not published-true — or an older published row outranked it —
the save went into a row the public page never reads, and the page kept
showing the built-in April date. My defect, fixed as follows:

  · a tile now picks its row exactly the way the public merge does:
    published rows first, then the latest date — the same row a visitor
    sees, never a shadow row;
  · every Save writes published: true, because saving a program IS
    publishing it;
  · if a program still has MORE THAN ONE stored row (leftovers from the
    old table), the tile says so on the card instead of silently guessing,
    and points here.

### One-time cleanup of duplicate rows (run in the Supabase SQL editor)

First look at what is there:

    select title_en, count(*) from public.events
    group by title_en having count(*) > 1;

If that returns anything, keep exactly the row each tile edits (published,
latest date) and remove the rest:

    delete from public.events
    where id not in (
      select distinct on (title_en) id
      from public.events
      order by title_en, (published = true) desc,
               starts_at desc nulls last, id desc
    );

Both statements are safe to re-run; the second keeps precisely the row the
site reads for each program. After it, the heads-up line on the tiles
disappears.

Apply the patch, as usual:

    certutil -hashfile omkar-ux-redesign.patch SHA256
    git am omkar-ux-redesign.patch

Hash, own line: dcce968488d6e8dae8386d5e2d3bd43d48be2fd2dd03451a39774292df4281d9
Size 6,261 bytes. Builds on ed81914 (round 31, already yours).

    git show -s --format=%T HEAD
    git diff --shortstat HEAD~1 HEAD

Expected, separate lines: 65fea9f44219a3312bf6ad5a61c57d99abea458a, then
"2 files changed, 50 insertions(+), 9 deletions(-)". 534 tests green (the new
guard pins published-first row choice, published: true on save, and the
duplicate heads-up; verified red against round 31). ESLint clean; bundle
unchanged in size class. Push; Vercel needs no config change.

Then re-save the Jnanamrutha tile once (7 Dec 2026, or whatever the committee
decided) and the public page will carry it on the next load — a future date
shows with its countdown under "Upcoming Programs", a past one as "Held" on
the Events record, exactly as stored.

## 0k. Round 31 — three fixed tiles in the dashboard, the year's record on the site

Your ruling, implemented exactly as you gave it:

DASHBOARD (Admin > Events). The free-form table and its add/delete are gone.
In their place: three fixed tiles, one per program, always present —
  · Omkar Jnanamrutha · ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ — date + guest (English) + guest (Kannada)
  · Omkar Naadamrutha · ಓಂಕಾರ ನಾದಾಮೃತ — date + guest (English) + guest (Kannada)
  · Sri Anjaneya Pooje · ಶ್ರೀ ಆಂಜನೇಯ ಪೂಜೆ — date only, as you asked
Names are fixed (they come from the one source of truth the dropdowns already
used); nothing can add, rename or delete a program. Each tile shows what is
stored right now; Save updates that program's row (or inserts it the first
time) and the site shows exactly what you saved — no redeploy needed, the
next page load has it.

EVENTS TAB — the year's record. All three programs are always listed, at the
stored dates, soonest first, past ones included: a program that has happened
carries a quiet "Held" / "ನಡೆದಿದೆ" chip and no bell and no add-to-calendar
(there is nothing to remind or download about a past day). So a visitor can
always check when a past program was — the gap you spotted in round 30.

HOMEPAGE. The featured card still leads with the next program; the small bar
under it now reads "Upcoming Programs" / "ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮಗಳು" (was "More
Programs") and lists the programs still ahead. With nothing ahead, the block
steps aside entirely — and the Events tab still shows the whole record.

UNCHANGED, on purpose: the lamps (same-year view, lit until New Year), the
festival calendar (panchang-computed), the per-row bells and the reminder
line (they only ever see dates still ahead), the push-test path from round 29.

Apply, as usual:

    certutil -hashfile omkar-ux-redesign.patch SHA256
    git am omkar-ux-redesign.patch

Hash, own line: 8614a3e46144d78c143f1dfa541e779423ea58da9c65078bbe8df58181a7e707
Size 39,169 bytes. Builds on fe8fb26 (round 30, already yours).

    git show -s --format=%T HEAD
    git diff --shortstat HEAD~1 HEAD

Expected, separate lines: e69af712bd394f6c2bd375f9db1a39bf73d7549c, then
"11 files changed, 330 insertions(+), 291 deletions(-)". 533 tests green —
including new ones that pin the tiles (three tiles from the fixed names, no
delete, no add, Pooje date-only, update-else-insert) and the record page (all
three programs present, Held chips exactly on the past ones, bells exactly on
the upcoming ones); verified red against the old code. ESLint clean; build
css 55.51 kB gzip 11.05, js 334.42 kB gzip 103.41. Browser-checked at 390x900
in both languages.

One note for your first save from a tile: if a program currently has MORE THAN
ONE row in the database (possible from the old free-form table), the tile edits
the latest one; tell me if you want the duplicates cleaned up and I will give
you the exact SQL.

Then push; Vercel needs no config change.

## 0l. Round 30 — what the dashboard stores is what the visitor reads

Your screenshots, exactly: the dashboard said 01 Apr 2026 and 02 Oct 2026
while the public page said 1 APR / 2 OCT with "173 days to go" and
"357 days to go" — i.e. April and October 2027, years nobody entered. The
cause was one function: `upcomingEvents` re-dated any program whose day had
passed to the same day NEXT year, so the list would never show a past date.
That rule made sense before the dashboard existed; with the dashboard it
invented dates behind your back. It is gone.

The rule now, on every public surface (program rows, homepage featured
block, the "also" rows, the Seva page chips, the reminder line, the per-row
bells and their notifications):
  - a dated program shows while its stored date is today or later — at the
    stored date, digit for digit, year included;
  - once that date is past, the program leaves the upcoming list. It has
    happened. The dashboard keeps every row (it is the record); the public
    list is what is still ahead;
  - with nothing ahead, the page says so in one plain line instead of
    showing arithmetic: "No upcoming programs yet — new dates will be
    announced here." / "ಇನ್ನೂ ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮಗಳಿಲ್ಲ — …";
  - the homepage featured block hides rather than leading with a year
    nobody entered.

What did NOT change, on purpose: the dashboard (it shows stored rows, as it
always did); the lamps (a lamp still lights 30 days before its program and
burns until New Year — that is `rollDates`, the same-year view, used only
there); the festival calendar (computed from the panchang, its own dates);
the add-to-calendar downloads and the per-row bells (they now only ever
attach to a stored future date, which is what you want a reminder on).

One honest detail: the countdown chip counts the part of today that is
left, so late in your evening it can read one day less than it does in the
sandbox's morning (69 vs 70 for 18 Dec, same date). Both are the same rule
at different clock times; the DATE itself is now always the stored one.

Apply, as usual:

    certutil -hashfile omkar-ux-redesign.patch SHA256
    git am omkar-ux-redesign.patch

Hash, own line: 55d55869ee6958829fba7f19b24757a9b19b69354b998deb931fbf36d776751b
Size 22,428 bytes. Builds on 556deb7 (round 29, already yours).

    git show -s --format=%T HEAD
    git diff --shortstat HEAD~1 HEAD

Expected, separate lines: 3fcabc6d253251892ab3ea008b4000b259bb7706, then
"8 files changed, 105 insertions(+), 93 deletions(-)". 523 tests green (the
eight that used to assert the year-roll now assert its absence — verified
red against the old code); ESLint clean; build css 55.23 kB gzip 11.00,
js 333.91 kB gzip 103.33. Browser-checked at 390x844 in both languages:
one row, 18 DEC, Sri Anjaneya Pooje, and the festival calendar below it.

Then push; Vercel needs no config change. The push-test walkthrough from
round 29 is unaffected and still stands.

## 0m. Round 29 — the push test path: subscribe, store, send, notify

Round 28 put reminders in the tab. This round makes a device REACHABLE, and
hands you the sender, so a test notification can travel the real path:
push service (FCM for Chrome) -> your phone, app closed. Nothing a visitor
sees changes; the only new surface is a fifth admin tab, "Push".

What landed:
  - public/sw.js: a `push` listener renders { title, body, url, tag } as a
    notification; `notificationclick` reuses an open window or opens one.
  - src/utils/push.js: subscribe / unsubscribe / local test toast. With no
    VITE_PUSH_VAPID_PUBLIC_KEY in Vercel the module is asleep: every call
    reports not-configured and nothing breaks. Permission is NEVER asked by
    the public site — only the admin panel asks, on your explicit click.
  - src/utils/supabase.js: savePushSubscription (insert-only, upserted by
    endpoint) and deletePushSubscription, same anon-key posture as the forms.
  - Admin > Push: status line, "Send test notification to this device" (no
    keys, no server — the device's own service worker shows it), "Enable push
    on this device", "Copy subscription JSON", "Disable push on this device".
  - tools/push-keys.mjs: generates the VAPID pair.
  - tools/send-test-push.mjs: sends ONE push with zero packages installed —
    VAPID JWT (RFC 8292) + aes128gcm payload (RFC 8188/8291) on Node's own
    crypto. tests/push.test.js decrypts a payload back to plaintext with an
    independent subscriber-side implementation, and verifies the JWT
    signature, so the wire format is proven, not hoped for.

### The one-time setup, in order

1. Apply this patch (certutil first, as always), push, let Vercel redeploy.
2. Supabase SQL editor, run once:

       create table if not exists public.push_subscriptions (
         id bigint generated by default as identity primary key,
         endpoint text not null unique,
         p256dh text not null,
         auth text not null,
         created_at timestamptz not null default now(),
         updated_at timestamptz not null default now()
       );
       alter table public.push_subscriptions enable row level security;
       create policy "push insert" on public.push_subscriptions
         for insert to anon with check (true);
       create policy "push update" on public.push_subscriptions
         for update to anon using (true) with check (true);
       create policy "push delete" on public.push_subscriptions
         for delete to anon using (true);

   (The update policy exists only because re-subscribing upserts; anon still
   cannot SELECT, so the list of devices stays server-side.)
3. Keys, in the repo folder:

       node tools/push-keys.mjs

   Two lines: PUBLIC (87 chars) and PRIVATE (43 chars). PUBLIC goes to Vercel
   as VITE_PUSH_VAPID_PUBLIC_KEY, Type Config — the public-prefix warning is
   expected. Redeploy. PRIVATE stays on your machine; it is never in Vercel,
   the repo, or a chat.
4. On the phone: open the site (installed PWA or Chrome), sign in to the
   admin, Push tab, "Enable push on this device", allow. The panel then says
   subscribed and stored.
5. "Copy subscription JSON", paste into subscription.json next to tools/.

### Sending the test

    node tools/send-test-push.mjs --private <PRIVATE> --public <PUBLIC> --sub subscription.json --title "Test" --body "Hello from PowerShell"

Expected, own line: `push service said: 201 Created` — and a notification on
the phone with the app fully closed. Tapping it opens the site. A 403 means
the PRIVATE key does not match the key the device subscribed with (regenerate
and re-enable); a 404/410 means the subscription expired (enable again).

Before any of that, "Send test notification to this device" works with no
keys at all — it proves the channel on each of your devices in one click.

Apply checks, as usual:

    certutil -hashfile omkar-ux-redesign.patch SHA256
    git am omkar-ux-redesign.patch

Hash, own line: 58be1a81db7853542523604a245261af4c2705693eb3cc965ebe8b7f41616b86
Size 36,784 bytes. Builds on c9e42fc (round 28, already yours).

    git show -s --format=%T HEAD
    git diff --shortstat HEAD~1 HEAD

Expected, separate lines: 4d2a25868fde17459e29e9c60a1f884f950ffcbf, then
"10 files changed, 784 insertions(+), 1 deletion(-)". 522 tests green (10 new:
key shape, JWT verify, encrypt/decrypt round trip, wire structure, wiring
guards); ESLint clean; build css 55.14 kB gzip 10.99, js 333.66 kB gzip 103.27
(the sender and key tool live outside the bundle entirely).

Next round, once the test lands on your phone: the scheduled sender (daily
check for the 1-week and 1-day windows, plus a send when an admin save moves a
program date, plus blog/YouTube deltas) as a Supabase Edge Function on a
schedule — same payload shape, same sw.js renderer.

## 0n. Round 28 — the reminder line: programs, blog and channel, in the tab

The first half of the notification split we agreed: a visitor with a browser
tab open gets the reminders IN THE TAB, no permission popup, no new dependency
and no server. (The installed PWA's real push is the next round: same three
triggers, sent from a server once VAPID keys exist — checklist below.)

What it says, one quiet line under the header, one notice at a time:
  - on the day of a program:            "Sri Anjaneya Pooje is today"
  - the day before:                     "Sri Anjaneya Pooje is tomorrow"
  - anywhere in the last seven days:    "Sri Anjaneya Pooje in 4 days"
  - when a program's date moved since this browser last looked:
                                        "Sri Anjaneya Pooje now on 20 Dec"
  - a blog post this browser has not seen:  "New on the blog: <title>"
  - a YouTube video it has not seen:        "New video: <title>"
Kannada mirrors every line ("ಇಂದು …", "ನಾಳೆ …", "{name}: {days} ದಿನ ಬಾಕಿ", …).
Highest urgency first; the X dismisses one notice and reveals the next, and a
dismissal sticks in that browser (localStorage key `omkar:seen`). A first visit
is a baseline, never news: nothing is announced until something CHANGES.

Two things worth knowing about how it sits in the page:
  - It is parked absolutely under the sticky header, over the hero's empty sky.
    In flow it would have cost the fold exactly its own height — on the very
    short phones round 27 rescued — so it costs nothing: measured with the line
    showing, the CTA row still ends at 651/664 (en) and 655/664 (kn), and it
    scrolls away like any other line.
  - role="status", so a screen reader reads the line when it appears; nothing
    grabs focus, nothing animates, both themes use the existing tokens.

The engine (src/utils/reminders.js) never reads a clock: today is handed in, so
every window is tested to the day (21 new tests; 512 total, all green; ESLint
clean; build css 54.86 kB gzip 10.93, js 333.48 kB gzip 103.23). The DEV-only
?remindDay=YYYY-MM-DD preview probe is stripped from the production bundle —
verified: the string does not exist in the built js.

Apply as usual:

    certutil -hashfile omkar-ux-redesign.patch SHA256
    git am omkar-ux-redesign.patch

Hash, its own line: b9994e1252a536ba2d29cbd57373623ac9825589f219d5a0c04b633bc341822d
Size 23,510 bytes. (This patch builds on round 27, which you already applied as
f4ce264 — so apply it on a clean tree at that commit; if `git am` ever says the
patch already exists in index: `git am --abort`, re-download, re-check the hash.)

    git show -s --format=%T HEAD
    git diff --shortstat HEAD~1 HEAD

Expected, separate lines: c5c32b3ee6b8ea6d57fb730fb9461ed48210a013, then
"6 files changed, 506 insertions(+)". New files: src/utils/reminders.js (the
pure engine), src/components/ReminderStrip.jsx (the line), tests/reminders.test.js
(21 tests: windows to the day, moved-once, blog/video-once, urgency order,
bilingual parity, and guards — strip announces itself, labels its X, reads no
clock, opens no connection, costs the fold nothing). Changed: App.jsx (renders
the strip between header and main), content.js (7 strings x 2 languages),
styles.css (the strip, token-coloured, both themes).

Then push; Vercel needs no config change.

### What the push round (next) will need from you
Real push for the installed PWA, same three triggers plus app updates:
  1. A VAPID key pair (any web-push tool generates one; the public key goes into
     Vercel as a VITE_ variable, the private one stays server-side).
  2. A Supabase Edge Function (or the Apps Script) that holds subscriptions and
     sends the push — a daily schedule covers "1 week / 1 day", and the admin
     save already knows when a program date moves.
Nothing to do now; this round's engine is the same one the push sender will use,
so the wording and the triggers stay identical across both halves.

## 0o. Round 27 — the last 25 pixels: CTAs onto the first screen of short phones

What you saw on the 664px-class phones: everything was there, but the two buttons
("Explore Programs" / "Programs") ended 23px (English) to 29px (Kannada) below the
first screen, so a visitor had to scroll before the homepage offered anything to
do. Round 24 had already tightened the spacing; what was left was one whole line.

That line was the small gold name above the headline — and on a phone it is a
duplicate: since round 25 the header carries the FULL name ("Omkar Karnataka
Aradhana Samithi", wrapped over two lines), so within about 90px the name appeared
twice. On viewports up to 744px tall AND up to 700px wide (phones only) the hero's
copy of the name now steps aside, and four spacing values tighten by ~14px more.
The 744px cut-off is measured, not guessed: between 701 and 744px tall the buttons
still fell 10-16px short, and from 745px up the round-24 spacing already wins.

What did NOT move, checked in a real browser engine at 11 viewport sizes x 2
languages: the mark keeps its exact size and its exact centre (220px on a normal
phone, centred at half the viewport height); the headline, the lead sentence and
the three lamps are untouched; on every viewport 745px or taller — including all
tablets and desktops — the gold name above the headline is still there, exactly
as before. The docking flight, the drawer, the calendar, the gallery and the
Kannada wording are untouched: this patch changes one CSS band and adds tests.

Measured after (CTA row bottom vs first-screen height, both languages):
360x640: 635/639 of 640 - in. 375x667: 653/657 of 667 - in. 390x664: 651/655 of
664 - in. 390x701: 675/679 of 701 - in. 390x744: 701/705 of 744 - in. 390x745:
738/744 of 745 - in (eyebrow back). 390x844, 768x800, 1280x720: unchanged, in.

Apply exactly as before (one command block, then the checks):

    certutil -hashfile omkar-ux-redesign.patch SHA256
    git am omkar-ux-redesign.patch

The hash must print a9d0eddef4a6d5e91288bc008c4bfad2864a7c829974eb83fedace912eb919d1
and the file must be 4,701 bytes. If `git am` ever says the patch "already exists
in index", run `git am --abort` first, then re-download and re-check the hash.

    git show -s --format=%T HEAD
    git diff --shortstat HEAD~1 HEAD

Expected, on separate lines: f41c20c33335ae69285b83779ceb7e3e4aaf0485, then
"2 files changed, 58 insertions(+)". Files touched: src/styles.css (the new band)
and tests/navigation-guards.test.js (six guards: band exists at the 744px cut-off,
it hides only the eyebrow, it tightens only spacing, it never touches the mark /
its centre / the type scale, the eyebrow survives everywhere else, and the
round-24 band is byte-identical). Test count goes 485 -> 491, all green; ESLint
clean; build css 54.15 kB (gzip 10.81), js unchanged at 329.58 kB (gzip 101.89).

Then push as usual; Vercel needs no config change (pure CSS + tests).

## 0p. Round 26 — the Om mark leaves the Seva row

Your words: the Om symbol beside "Sri Anjaneya Pooje" "looks very odd … not
aligned … just remove the ohm symbol completely". Gone: the `OmMark` SVG
component, its single use in the function row, and the `.om-mark` rule. The
function name stands alone.

For the record, the mark's three lives: the U+1F549 emoji, which each device draws
as its own coloured glyph (the purple tile you photographed on Android); then an
SVG carrying the Kannada webfont's ಓಂ in the page's gold, transparent everywhere
(round 21); now nothing. The guards assert both absences — neither the emoji nor
any glyph may return beside the name — and they fail against `fdefffe`, which
still has the SVG.

## 0q. Round 25 — the name keeps its whole self on phones

You caught this on your own phone: beside the logo the header read only "OMKAR".
Round 23 had stepped the name down to its first word where one line cannot fit
(85 px of room at 390 px wide, 129 px of name) — the wrong trade, because it read
as the Samithi losing half of its name. The name now **wraps to two lines** on
phones: the header row is 44 px tall for the buttons and two 0.8 rem lines are
about 30 px, so the header keeps one row and its 65 px height. One more type step
at 374 px; below 360 px — where even two lines cannot fit — the wordmark yields to
the logo and the menu label, both of which carry the name.

Measured in a real browser at 320–480 px in both languages: the whole name is
visible from 360 px up (two lines to 412 px English / 390 px Kannada, one line
above that), no horizontal overflow, no collision with the controls, header
height unchanged, and the 60-combination page audit stays clean. The rules are
written as `.header-left .wordmark` on purpose: the ≤600 px rule forces `nowrap`
on that selector pair, and a plainer `.wordmark` loses the tie and silently
reverts to one truncated line — the first draft did exactly that, and the browser
caught it before you could.

## 0r. Round 24 — the four small ones you approved

**Festival calendar.** A plain `1fr` track takes its minimum from its CONTENT, so
one long chip widened its own column and starved the rest — measured on a 390 px
phone: 72/23/110/23/65/23/88 px inside a 348 px wrapper, and the calendar's
`overflow: hidden` sliced the Saturday column off (your screenshot: "Omkar
Naadamruth" cut mid-word; my audit: the "Mahalaya" chip on the 10th). The tracks
are now `repeat(7, minmax(0, 1fr))` with `min-width: 0` on the cells: seven equal
49.7 px columns, nothing outside the grid, and a long name truncates with an
ellipsis — the full name stays in the DOM and in the tooltip.

**Kannada display type.** `--font-display` named only Cinzel, and seven rules
hardcoded a family (the primary button among them), so Kannada set in those fell
through to the device — a different face, or empty boxes where there is no
Kannada system font (reproduced here: the gold button was pure tofu). The token
is now `'Cinzel', 'Noto Sans Kannada', serif`, every element routes through the
two tokens, and a guard fails if a hardcoded family ever returns. Latin is
untouched: Cinzel and Karla still come first.

**The viewer hint** read "Use ← → keys or click to browse · Esc to close" on
phones. Both languages now lead with the gesture a phone has and keep the
keyboard path: "Swipe or use the arrows to browse · Esc or tap outside to close"
/ "ಸ್ವೈಪ್ ಅಥವಾ ಬಾಣಗಳಿಂದ ಬ್ರೌಸ್ ಮಾಡಿ · ಮುಚ್ಚಲು Esc ಅಥವಾ ಹೊರಗೆ ಟ್ಯಾಪ್ ಮಾಡಿ".

**Short phones.** On a ~745 px-tall phone the CTA row — already one row from
700 px down — sat 15–40 px below the first screen, because the mark's reserved
clearance plus the copy is taller than the viewport. The mark's size and centre
are untouchable, so a phones-only, short-viewport-only media query tightens
spacing (hero padding, h1 and CTA margins): the row is above the fold at 745 px
and 844 px, in both languages. On a 664 px phone (iPhone SE class) it stays
~25 px below — the price of the full-size centred mark you chose; reported, not
shaved.

**The preview now carries its own download link.** A dev-only middleware serves
this patch (and these notes) from the repository root at `/transfer/<name>`
behind a two-name whitelist — everything else 404s, path traversal included
(checked) — and a dev-only transform (`apply: "serve"`) puts a gold chip in the
bottom-right corner of every preview page, linking to it and labelled with the
file's own size and sha256 prefix, read at request time so a stale copy cannot
present itself as the new one. `configureServer` and the transform never run in a
production build: the deployed site ships neither the endpoint nor the chip, the
shipped `index.html` is untouched, and `dist/` contains no patch — all asserted by
`tests/transfer-download.test.js`.

Verified in a real browser: 60 page × width × language combinations with no
overflow, off-screen or silently clipped element; the calendar, the fold and the
Kannada faces measured and screenshotted. 7 of the 11 round-24 guards fail against
`97e295b`.

## 0s. Round 23 — the phone header

*Superseded in part by round 25: on phones the wordmark no longer steps down to
its first word — it wraps to two lines and keeps the whole name.*

On a 390 px phone the wordmark read "OMKAR S…". Beside the four controls it is
given W − 305 px (English) or W − 320 px (Kannada, whose language button reads
"English"), and the whole name needs 129 px / 86 px — so it only fits from 440 px
up (412 px in Kannada). Round 21's ellipsis stopped it being overprinted, but a
truncated name is not a finished header.

It now steps down by what fits, measured with the real typefaces:

    width            English           Kannada
    from 440 px      OMKAR SAMITHI     ಓಂಕಾರ ಸಮಿತಿ
    375 – 439 px     OMKAR             ಓಂಕಾರ
    below 375 px     (the logo and the controls only)

Every step keeps at least 5.8 px to spare at its narrowest width; in the browser
the empty space before the buttons was 13 px at 440 px (full English name) and
19 px at 375 px (first word). The steps are written in `em`, so they follow the
visitor's text-size setting, and the ellipsis stays as the last line of defence.
The wordmark was already `aria-hidden` (the logo's alt text and the menu's label
carry the name), so hiding it costs nothing for screen readers. `Header.jsx`
splits the translated name into a lead word and a tail — no new text, both
languages on one rule.

Checked in the browser, 22 widths from 320 to 767 px in both languages: no step is
cut, none touches the buttons, the page never overflows, and the docked mark stays
aligned in its slot. Tablet and desktop headers (768–1440 px) are unchanged — every
rectangle within 0.02 px of the previous build, both languages. If you would
rather have no wordmark at all on phones, it is one line: hide `.wordmark` below
440 px instead of stepping it down.

## 0t. Round 22 — why only the website glitched

You said it plainly: installed, everything is smooth; in the browser, on iPhones
and the OnePlus, it glitches. Same code, same phone, same files — so the
difference has to be the browser itself, and the one thing a phone browser does
that an installed app never does is **retract its toolbar while you scroll**.
Nothing in the project could test for that, so this round started by making it
testable: a real Chromium (Chromium 153, not WebKit), with the toolbar modelled —
the page's height switched between "toolbar shown" and "toolbar hidden" in the
middle of the scroll, `vh` and `svh` pinned the way a phone pins them, and
`clientHeight` modelled both ways (following the bar, as on Chrome; stuck at the
small value, as iOS may report it) — on four phone shapes.

    toolbar sliding during the scroll           before                after
    mark size at rest, iPhone 14 / SE /
      OnePlus / small Android                   199 / 166 / 220 / 192   220 / 189 / 220 / 209 px
    mark drifts on its own when the bar moves   28–43 px              0 px
    docked mark vs its slot (every page)        28–43 px too low,       0 px
                                                never self-correcting
    biggest jump per 5 px of scroll             up to 34 px           11–13 px (the glide's own slope)
    stutter (largest 2nd difference)            19–25 px              1.0–1.2 px
    forced layouts from the header, per slide   13                    0
    gap from mark to copy at rest               81 px                 28 px (the design)

**Cause.** The mark's size and centre were recomputed in script from
`documentElement.clientHeight` and written over the stylesheet as pixels, while
its anchor in CSS was `top: 50%` of a fixed box, which is half of the *dynamic*
viewport. A phone browser has several "viewport heights" — small, large, dynamic —
that differ by the toolbar's height (50–90 px); `clientHeight` is a different one
on iOS and on Chrome, and percentages follow a third. On a desktop and in an
installed app there is no toolbar, so all of them are the same number, and the
code looked perfect there.

**Fix.**

- The stylesheet anchors the mark and the hero's clearance in `svh` — the viewport
  with the toolbar shown, constant while the bar moves — with an explicit
  `@supports not (top: 1svh)` fallback to the old `50%` (a block, because the
  minifier drops a plain repeated declaration it thinks is redundant).
- The effect parks the mark on its own anchor and **reads the rendered box back**
  (`restGeometry`) instead of recomputing it; it no longer writes the mark's width
  or height at all. The size is the stylesheet's own `clamp(88px, 30vh, 220px)`.
- Hero `min-height` uses `svh`, never `dvh`. (On phones the hero's height is set by
  its content, so `dvh` was a latent hazard rather than the active cause — measured,
  not assumed.)
- The progress bar is clamped at both ends: iOS rubber-bands, and a negative
  `scrollY` drew it mirrored.
- `--header-h` is re-read only when the **width** changes. A phone browser fires
  `resize` on every frame its bar slides, and each one forced a synchronous layout.
- `touch-action: manipulation` on controls: a fast second tap on a chevron is no
  longer read as double-tap-to-zoom (pinch-zoom is untouched).

**Installed app and desktop are unchanged.** Where there is no toolbar `svh`,
`vh`, `dvh` and `100%` are the same number. Checked in the browser: the mark, the
slot, the hero, the headline and the document height are identical to 0.000 px at
nine scroll positions on seven screen shapes (installed phone, small phone,
tablet, landscape phone, three desktops), and the pixels differ by at most one
level of 255 apart from the lamps' own flicker. A real 10 px scrollbar was checked
separately — the mark still centres on the layout viewport, error 0.00.

### The photo viewer — last round's explanation was wrong

Round 21 said the viewer's empty maroon panel was the 1,600 px original still
loading. **It was not.** `<main class="view">` runs its entrance animation with
`animation-fill-mode: both`, which keeps the animation's end state applied for
good — and the end state of a transform animation is an identity matrix, not
`none`. An ancestor with *any* transform is the containing block for
`position: fixed` descendants, so the viewer, a fixed overlay inside `<main>`, was
laid out against the **page** instead of the screen: 2,495 px tall on a phone,
with the photograph, the arrows, the dots and the caption far below the fold and
only the close button in view — and, trapped in `<main>`'s stacking context,
painted *under* the header and the mark. That is your screenshot exactly. It was
also true on a desktop window, and in the installed app.

Reproduced on the previous build, after scrolling the gallery and tapping a photo
(four phone/theme combinations and a desktop window): the overlay was never the
screen; the photograph, arrows, caption and dots were all off-screen; the header
and the mark were drawn on top of the viewer. Now, in all five: the overlay is
exactly the screen, everything is on it, and the viewer is on top.

Fixed twice over: `.view` uses `backwards` (the same entrance, but nothing left
behind), and the viewer is rendered into `<body>` through a portal, so no future
animation, filter or `contain` on an ancestor can capture it again. The arrows and
the dots **already existed** (eight dots, the current one gold) — they were simply
off-screen; nothing had to be added. Round 21's placeholder, pulse and *Try again*
stay: a slow connection really does leave the original in flight.

### What this round could not verify

There is no iPhone and no WebKit here. Everything above ran in Chromium with the
toolbar modelled; it demonstrates the mechanism and proves the fix against it, but
it is not iOS Safari. On a phone, check: (1) the first flick — the mark leaves the
centre and docks in the header slot with no hop, and the slot and mark line up
once the bar has hidden; (2) scroll back up — it returns to the centre; (3) open
the Events page, then scroll — the mark stays in the slot; (4) tap a photograph —
photo, arrows and dots are all on screen; (5) rotate and rotate back.

## 0t. Round 21 — what the owner's device screenshots found

Five reports. Three of them are one root cause, and it was ours.

### The docking flight was a fraction of the PAGE, not of the viewport

The flight ran over `maxScroll * 0.15`. On a long page — a phone, with the feed
and the gallery loaded — that is 600–1200px of scrolling for a mark that only
needs to travel a couple of hundred. Hence the report, in the owner's words:
*"first the text moves and then the logo starts moving towards the corner"*, the
mark still over the hero copy further down the page, and the "alignment" looking
wrong because the mark had not arrived yet. And anything that changed the page's
height — a feed arriving, an image settling, the `ResizeObserver` on `<body>`
that keeps `maxScroll` current — rescaled the ramp *mid-scroll* and made the mark
jump: the jitter, on every device except the one that had everything cached.

It is now `flightDistance(size) = size * 0.75 + 40`, a viewport quantity derived
from the clamp the stylesheet already owns:

    220px mark  →  205px of scroll
    138px mark  →  143px
     88px mark  →  106px

The same on a short page and on a long one, and immune to content arriving. The
collision "lift" went with it — it clamped the flight to a *measured* hero
position, which is the part that went stale (font swap, language change, the
address bar collapsing), and is why the mark sometimes stopped early, sat on top
of the text and would not settle back. `measure()` is down to one layout read
(the navbar slot) as a side effect. The CSS rest anchor, the snap path for
reduced motion, the compositor-only write and the smoothstep easing are all
unchanged.

### The header could be overprinted by its own wordmark

"OMKAR SAMITHI" ran underneath the theme and language buttons on mid-width
phones, because neither the text nor its group could shrink. The wordmark now
shrinks and ellipsises, the action buttons keep their size, and every responsive
`.wordmark` rule that forces `nowrap` carries the truncation too.

### The names had no container — "just a few hanging dots"

The roll-of-honour treatment put the separator dot **inside** each name, so every
wrapped line ended with a stray "·". The names are tiles again — same markup, same
list semantics, still centred — and the separation is carried by the flex gap,
where wrapping cannot leave anything behind.

### The Seva row's 🕉 was a purple tile on Android

An emoji is drawn by the device and cannot be themed. The mark became real text
inside an SVG — the Kannada webfont's ಓಂ, coloured by `currentColor` — transparent
and gold on every platform. *(Round 26 then removed the mark entirely at your
request — see section 0.)*

### The lightbox could open as an empty maroon panel

**Corrected in round 22 (section 0): the cause below was not the cause of the
empty panel — the viewer was laid out against the page.** What this round did add
is still right for a slow connection: the full original (1600px, up to 330kB) is
fetched with nothing shown until it arrives, so the panel now shows the 480px
variant as a placeholder — the file the grid already downloaded, so no extra
request — plus a loading pulse, a minimum box so it cannot collapse, and
**Try again** instead of a dead end. A failure from an earlier transient error no
longer follows the photograph in.

### Kannada was unreadable in the small tracked labels

ಅನ್ವೇಷಿಸಿ / ಸಂಪರ್ಕ at 0.66rem with 0.2em tracking. That treatment is a Latin
convention (it exists for uppercase) and Kannada has no case and sets wider.
Footer headings and links, the voices labels, the fact labels and the also-list
heading are enlarged and de-tracked **only** when the document is Kannada;
English sizes are untouched.

## 1. A programme that has happened is never shown as "upcoming"

**The defect, as a visitor met it.** On 8 October 2026 the page headed *Upcoming
Programs* listed the April programme (six months past) and the 2 October
programme (six days past), each with a live "Add to calendar" and a reminder
bell, because `rollDates()` answers "*which day is this programme in THIS year*"
— deliberately, because the lamps and the panchang calendar need that answer.

**The fix.** A second question now has its own primitive, `upcomingEvents()`: a
date that has passed this year moves to next year's occurrence, a date today
stays today, a date set for a future year is left alone, an undated programme
keeps its TBA place at the end, and the list comes back sorted. `nextEvent()`
(the homepage card) is now its first dated entry, so the two can no longer
disagree. `rollDates()` is untouched and now documents who needs it: the lamps
(a lamp stays lit from a month before its programme until New Year, so April's
lamp must stay April) and the calendar's year view.

App renders two views of one loaded list — `programs` for the rows, the homepage
blocks, the calendar **and the Seva page's "Our Yearly Programs" chips**; the
same-year list for the lamps.

**The Seva page was the fourth surface** (found in the owner's screenshots, not in
the review): `SevaView` mapped `t.eventsList` directly, so its chips printed
"1 April 2026 · 2 October 2026 · 18 December 2026" — two of them already past —
while the homepage promised a next programme. It now takes the same rolled list
as the rows. The wiring is guarded and the rendered page is asserted to print no
past date.

**What the list prints now** (same code path as the page, replayed at each date):

    today 2026-10-08     2026-12-18  Sri Anjaneya Pooje
                         2027-04-01  Omkar Jnanamrutha      ← was 2026-04-01
                         2027-10-02  Omkar Naadamrutha      ← was 2026-10-02
                         featured: Sri Anjaneya Pooje — 2026-12-18

    today 2026-12-18     2026-12-18  Sri Anjaneya Pooje      ← the day itself still counts
                         2027-04-01  Omkar Jnanamrutha
                         2027-10-02  Omkar Naadamrutha

    today 2027-01-05     2027-04-01  Omkar Jnanamrutha
                         2027-10-02  Omkar Naadamrutha
                         2027-12-18  Sri Anjaneya Pooje
                         featured: Omkar Jnanamrutha — 2027-04-01

Reminders, countdowns and the .ics downloads all read the same list, so nothing
can fire for a day that has passed — there is no past row left to tap.

## 2. The light theme's focus ring is visible again

The ring was the bright metal (`#DCB849`) on cream: **1.79:1** against the ground
and 1.10:1 against a gold-filled button — under WCAG 2.1 SC 1.4.11 (3:1 for
non-text), and in practice no keyboard indicator at all. It is now its own
token, `--focus-ring`: the bright metal on the dark ground (unchanged, 10.43:1)
and the deep text gold on cream.

    --focus-ring on …        light      dark
    --bg   #FAF7F2/#170B10    6.83:1   10.43:1
    --panel                   7.06:1    —
    --panel-light             6.96:1    —
    --field (white)           7.30:1    —
    --gold (a filled button)  3.47:1   (unchanged by direction)

Still a 2 px outline with the same offset and the same decorative halo; the light
theme simply gets a colour a person can see. The dark theme's appearance is
untouched, and a test asserts that.

## 3. The gallery no longer sends a 1600px original into a 270px tile

Eight photographs, 1,278 kB, painted into tiles 170–560 px wide, with no
`srcset` anywhere. Twelve WebP variants are generated from the originals
(ImageMagick, quality 82, metadata stripped) and declared in `GALLERY_SOURCES`
with the ladder each tile may use. The ladder **stops at 900 px**, so no tile can
ask for the full-size file; the lightbox keeps the original and fetches it only
when a photograph is actually opened.

    photo                      before     480px     900px
    OJ2026_DSC06494            166 kB     28 kB     71 kB
    imga-sEgru_e_BFHf-5SY       40 kB     20 kB        —
    imga-sEhySs0wHN7Rj2P-       59 kB     34 kB        —
    LIR09963                   242 kB     37 kB     99 kB
    Blog-6                     106 kB     48 kB        —
    Blog-10                    129 kB     58 kB        —
    F28A5437                   321 kB     41 kB    118 kB
    F28A4999                   215 kB     38 kB     93 kB

    what a visit actually downloads      before    after
    homepage strip, 6 photos
      phone / desktop, 1x–2x              742 kB    268 kB   (−64%)
      3x screens                          742 kB    504 kB   (−32%)
    gallery tab, 8 photos
      desktop 1x                         1278 kB    304 kB   (−76%)
      phone or desktop 2x                1278 kB    715 kB   (−44%)
    lightbox, one photo                   166–321 kB — unchanged, only on open

Nothing was downscaled for its own sake: the same files are offered, chosen by
what the box needs. `sizes` follows the real layout (880 px section, 2fr/1fr
strip, `minmax(240px, 1fr)` grid), the boxes are still sized by CSS
(`aspect-ratio`), so no candidate can shift the layout, and `src` stays the
original for browsers without `srcset` — with width descriptors the browser
ignores `src`, so nothing is downloaded twice. A photograph uploaded through the
dashboard has no variants and keeps its plain `src` exactly as before.

## Verified

- **Tests: 21 files / 485 tests** (was 19 / 367). ESLint clean. Build green.
- **Rounds 22–23's guards fail against the previous code.** The new test file run
  against the round-21 tree: 23 of 57 logo tests fail, and 4 of the 6 new viewer
  guards fail; against the round-22 tree 4 of the 6 new header guards fail (the
  others are invariants true in both). Last round's tests could
  not see the viewer bug because they read source files; the browser run did.
- **Run in a real browser, not just read**: toolbar model on four phone shapes ×
  two `clientHeight` behaviours (every number in section 0); every page (Home,
  Events, Gallery, Seva, About) × six widths (320–1280) × English and Kannada, with
  the real typefaces — 60 combinations, **no horizontal overflow and no silently
  clipped text** except the calendar finding below; rotation portrait → landscape
  → portrait; reduced motion; a slow-loading mark (no size pop: 220 px from first
  sight, where the old build painted 220 and shrank to 199).
- **The date tests fail against the old implementation.** Restoring the previous
  behaviour on purpose produced 8 failures across the new and existing date
  tests; the fix passes all of them. The Seva-page guards likewise fail against
  the old wiring (verified: 2 failures).
- **The rendered page is checked, not just the helper**: the whole app is
  statically rendered for the Events tab and every printed date is asserted to be
  today or later, the homepage's featured date is asserted equal to the first
  row's, and the rows are asserted to be in date order.
- **The focus ring is measured numerically** on the ground, panel, panel-light,
  field and a gold fill, and a guard fails if `outline: 2px solid
  var(--gold-bright)` is ever reintroduced.
- **The photo viewer was verified on every screen shape the site is opened on.**
  Nine shapes (three portrait phones incl. a 320 px one, two landscape phones, a
  tablet in both orientations, a laptop, a desktop) × three tap positions (the
  first photo with the page at the top, a middle photo mid-scroll, the last photo
  with the page at the bottom) = 27 scenarios, run in a real browser against the
  current tree: the overlay is exactly the screen; photo, caption, both arrows and
  all eight dots are in view; the photo is centred horizontally (0 px offset) and
  21–29 px above the vertical centre — the caption and the dots sit below it;
  nothing overlaps; the page behind does not move while the viewer is open (a
  600 px wheel changes nothing); the arrows and the dots navigate; Escape closes
  and leaves the page where it was. Rotating with the viewer open
  (portrait → landscape → portrait) keeps every part in view in both
  orientations. The same 27 scenarios against the deployed build (`be7096b`)
  fail 27/27 — the photo 271–952 px off the screen, on phones nothing of the
  viewer visible without scrolling, and opening it can jump the page itself
  (852 → 15 px in one probe): exactly your report, which is the deployed build,
  not this patch.
- **Every gallery variant is decoded**: magic number, canvas size, declared
  width, aspect ratio within 1%, and a smaller file than its original. The
  manifest is asserted to cover every photograph in `content.js`, so a new
  picture without a ladder fails the suite rather than a phone.
- **No duplicate download**: the only image preload on the page is the mark
  (asserted — `index.html` contains no `gallery/` reference), and the lightbox has
  no `srcset` at all.
- **Preserved**: hero mark at 220 px and its docking animation, the scroll loop's
  zero-layout reads, the archive redesign, the Voices roll of honour, both
  languages and every approved name, the lamps, reduced motion, the drawer
  scroll-lock, JSON-LD, the OG tags, the routes, the PWA and the admin
  code-split. No new dependency, no dependency removed.

## Cost

    before (be7096b)   JS 328.26 kB (gzip 101.42)   CSS 51.73 kB (gzip 10.38)
    this patch         JS 329.94 kB (gzip 102.03)   CSS 53.84 kB (gzip 10.77)

Round 24 on its own: +0.07 kB of JavaScript and +0.20 kB of CSS (+0.04 kB gzip).
Round 25 *removes* code: −0.11 kB of JavaScript, +0.18 kB of CSS (+0.02 kB gzip).
Round 26 removes more: −0.25 kB of JavaScript, −0.07 kB of CSS.
The twelve variants add 685 kB to the repository and take 574–974 kB off what a
visitor downloads.

## Worth knowing before you merge

- **The festival calendar follows the same list as the rows** (it always has —
  "the SAME list the programs above show"). So a programme that has already
  happened this year is no longer chipped in *this* year's grid; it appears in
  the grid for the year it is next happening. The panchang festival dates
  themselves are untouched and still computed per year, and the "2 Oct" chip is
  in the October 2027 grid — which is where the next Naadamrutha is.
- **The lamps are deliberately on the other list.** On 8 October 2026 the April
  lamp is still burning, because it stays lit to New Year (PR #8's rule). Feeding
  the lamps the rolled list would have put it out early.
- **Some photographs have no 900 px variant** — the three that are 800 px or
  640 px originals. Their ladder ends at the original, which is already small;
  generating an upscale would add weight for nothing.
- **The suite is no longer browser-free in spirit**: the responsive work is
  guarded by decoding the actual files, because there is still no headless
  browser in this environment.

## Found in the owner's screenshots, reported and NOT fixed

- **On a 664 px-tall phone (iPhone SE class) the hero CTA row sits ~25 px below
  the first screen.** Round 24 lifted it above the fold at 745 px and 844 px by
  tightening spacing; the rest is the mark's reserved clearance, which your
  full-size-centred-mark rule protects. A 430 px media query cannot recover it —
  only a smaller mark or a shorter hero copy would, and both are yours to decide.

## Remaining known limitations (reported, not fixed — none block 9.75)

- The sitemap lists five fragment URLs (`/#/events`, …). Fragments are ignored by
  search engines, so it advertises one URL five times. Cosmetic for SEO.
- The OG/Twitter banner has `omkar-app.vercel.app` burned into the artwork.
- There is still no browser test in the project (Vitest + static render only).
  Round 22's checks ran in a throwaway Chromium harness kept outside the repository
  — it needs a browser binary and would add a dependency — so the repository's own
  guards for the flight and the viewer are source guards, backed by that run. It
  is Chromium with the toolbar modelled, not iOS Safari; see section 0.
- On a phone about 745 px tall, the second hero button sits roughly 15–40 px
  below the fold. That is the cost of the full-size mark the owner chose; a
  430 px media query putting the two buttons on one row would close it.

## Round 41 — the domain becomes canonical (APPLIED AND PUSHED)

The owner bought omkarsamithi.com; both hosts served the same app
(duplicate content). Round 41 moves every machine-readable URL to the
domain, shrinks the sitemap to the single honest root entry (hash
fragments are forbidden by the protocol and a hash router is one
crawlable document), bumps the sw cache v1 -> v2, and makes the old
host answer 308 with paths preserved.

    omkar-ux-redesign.patch        1 commit · 10,165 bytes
    sha256 9e054cc153fd29c14b0e9e86440d77dba08f1ff255e96e2156c9c0156078aba8
    base   round 40 (main whose HEAD subject ends "(round 40)")

Seven files, +60 / -30: public/sitemap.xml, public/robots.txt,
public/manifest.webmanifest, public/sw.js, index.html, vercel.json,
tests/navigation-guards.test.js.

GATE BEFORE APPLYING: open https://omkarsamithi.com and see the Omkar
site. If it does not serve the app, wire the domain in Vercel first
(Settings -> Domains) — the 308 redirect assumes it.

After deploying: resubmit the sitemap in Search Console (and Bing),
recheck /robots.txt, and confirm the vercel.app URL 308s. Devices
pick up cache v2 on the normal close/reopen cycle; the bell needs
one re-enable on the new domain per person (new origin).

## Round 42 — analytics on the canonical host (APPLIED, PUSHED, LIVE 2026-10-13)

main = 5cd1574. GA Realtime screenshot from the owner shows 1 active
user on the canonical domain; checklist item 5 closed.

The owner's GA property: G-NKV9DZ5W9B, stream registered against
https://omkarsamithi.com. index.html gains the gtag.js loader behind a
hostname gate (fires on omkarsamithi.com and www. only — preview URLs
and the retired vercel.app origin never report). sw cache v2 -> v3.

    omkar-ux-redesign.patch        1 commit · 4,259 bytes
    sha256 7342015d30d38357a4dc55142d9868c2d64180fcf36794046425040a35ccbe6b
    base   round 41 (main whose HEAD subject ends "(round 41)")

Three files, +42 / -1: index.html, public/sw.js,
tests/round42-analytics.test.js.

After deploying: view-source https://omkarsamithi.com and search
"googletagmanager" (must be found); GA -> Reports -> Realtime from
plain Chrome must show 1 user within a minute. No functions deploy.

## Round 43 — the performance audit (APPLY NEXT)

    omkar-ux-redesign.patch        1 commit · 4,128,691 bytes
    sha256 a76aa8847cf4b26fc6ff8df66e7de4b3f78d0e29dd972ce488bd65e136688110
    base   round 42 (main whose HEAD subject ends "(round 42)")

29 files, +93 / -22 (the bulk is re-encoded gallery webp): thumbnails
to hqdefault.webp with dimensions; logo width/height + fetchPriority;
fonts stylesheet non-blocking with noscript fallback; preload gets
fetchpriority; gallery re-encoded q70 and the four 1600px fulls
resized to 1400px (folder 2.0 MB -> 1.2 MB); GALLERY_SOURCES updated;
vercel.json immutable cache for /assets and week cache for /gallery;
round43-perf guards added.

Deliberately untouched: docking animation + pre-paint theme write
(the 'forced reflow' finding), the GA tag (owner's property). TTFB
and the robots.txt timeout were network-moment artifacts; the cache
headers are the in-code answer.

## Round 44 — the mobile report, answered (APPLY NEXT)

    omkar-ux-redesign.patch        1 commit · 178,848 bytes
    sha256 a9c264a32ab33d0e5c3b798f8afa617d6b0d09d5e1d322ff96d91b325b93aa53
    base   round 43 (main whose HEAD subject ends "(round 43)")

13 files, +133 / -32. Fixes the round-43 vi_webp 404 bug (thumbs now
i.ytimg.com/vi_webp with a jpg fallback chain); defers gtag to
load+idle; Kannada webfont on demand only (inline pre-paint for stored
kn + App effect on flip); 32px favicon; precache slimmed, cache v4;
CSP + HSTS on every response; logo webps re-encoded. Route-level lazy
views were tried and reverted (broke the full-markup suite for ~30 KiB).

Post-deploy checks: video cards show thumbs again; EN visit fetches no
Noto Sans Kannada woff2; DevTools network shows gtag starting only
after load; response headers show content-security-policy and
strict-transport-security.

## Round 45 — CSP GA fallback + tile trim (APPLY NEXT)

    omkar-ux-redesign.patch        1 commit · 578,039 bytes
    sha256 2bec6ae2487a766fb56b8e06c7827919819b28c2aff8685b10d0d97da8f15cd3
    base   round 44 (main whose HEAD subject ends "(round 44)")

10 files, +25 / -1. connect-src gains https://www.google.com (gtag's
fallback transport, blocked in round 44's CSP - desktop console proved
it); the eight 480px tiles re-encoded at q60 (~18 KiB total); guard
round45-csp-ga keeps both honest.

Scores after round 44, for the record: mobile 77/100/100/100,
desktop 72/100/92/92 (the desktop run was polluted by
ERR_NETWORK_CHANGED mid-test - the owner's VPN switching - which is
also the robots.txt 'timeout' that passed on mobile seconds earlier).

## Round 46 — the PWA installs again (APPLY NEXT)

    omkar-ux-redesign.patch        1 commit
    sha256 1bffee512b782d03957f9340881cf812f28da662d22a9ed4dc59a024b77b3dd7
    4,620 bytes · 3 files, +48 / -6
    base   round 45

    round 47: sha256 c7d48dca3224aa7bdef9244c1d88a89a6dc784adca45838bb365a80a28056eb5 (main whose HEAD subject ends "(round 45)")

3 files: manifest start_url/scope/icons relative (scope must contain
the installing page's origin; absolute apex URLs broke www installs
with 'this app cannot be downloaded'); vercel.json 308s
www.omkarsamithi.com to the apex; round46-pwa guard.

## Round 47 — manifest id lock (APPLY NEXT, AFTER confirming 46 landed)

    omkar-ux-redesign.patch        1 commit
    base   round 46

2 files: manifest gains "id": "/" (Chrome DevTools prescribed it; stops
WebAPK identity churn on every future manifest edit); guard extended.

CHAIN NOTE: the owner's DevTools paste proved round 46 was NOT live
(www + absolute-apex manifest errors). Before applying 47, HEAD must
say "(round 46)"; if it says "(round 45)", apply round 46
(1bffee51...) first.

## Round 48 — SUPERSEDES 46+47, applies on the post-revert HEAD (APPLY NEXT)

    omkar-ux-redesign.patch        1 commit · 5,278 bytes
    sha256 7c0e94eccef2f2c732d64a33cc2632fbdebf718c336a4b5e49ebd7acb26926c5
    base   the owner's HEAD after the emergency revert of round 46
           (HEAD subject: Revert "The PWA installs again: ... (round 46)")

3 files, +56 / -6: relative manifest (start_url/scope/icons) + id "/"
+ www->apex 308 + round46-pwa guard. Rounds 46 and 47 are WITHDRAWN as
direct applies (46 lives on only as the reverted commit; 47 never
applied). Owner must run `git am --abort` first: his failed round-47
attempt left a rebase-apply directory.
