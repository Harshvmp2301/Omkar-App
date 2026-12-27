# Deferred defects — prepared for individual owner selection

**DECIDED.** The owner selected individually on 2026-09-29. This sheet is kept
as the record of what was offered and why, so any declined item can be picked up
later without re-investigation.

| Item | Decision | Where it landed |
|---|---|---|
| 2 `pollFeed` abort | **AUTHORISED** | `DEFERRED/01`, sealed |
| 9 token read-back docs | **AUTHORISED** | `DEFERRED/03`, sealed |
| 11 scratch not ignored | **AUTHORISED** (`superseded/` + `r70work/` only) | `DEFERRED/04`+`05`, sealed |
| 12 "New video" mislabel | **AUTHORISED** | `DEFERRED/02`, sealed |
| 1 video feed dead | declined | untouched |
| 3 7-day window | declined | untouched |
| 4 no retry path | declined | untouched |
| 5 secret in query string | declined | untouched |
| 6 `admins_select` bypass | declined | untouched |
| 7 fallback expires 2026-12-18 | declined | untouched |
| 8 anon DML grants | declined | untouched |
| 10 repo weight / visibility | declined | untouched |

Item 11 was authorised for the two unambiguous scratch directories only.
`tools/`, `scripts/`, `diagnostics/` and `patches/` are deliberately **not**
ignored, and `tests/repo-hygiene.test.js` pins that decision so a later tidy-up
cannot silently hide changes to a tracked utility.

Item 7 remains time-bounded whether or not it is implemented: the curated events
fallback goes empty of future items on **2026-12-18**. Item 3 has no data to
migrate today (`push_outbox` holds 0 pending), so it stays the cheapest of the
declined set if it is ever revisited.

---

*The original sheet follows, unaltered.*

**None of these is implemented** — at the time it was written. This sheet exists
so each can be authorised or declined on its own merits, with the evidence, blast
radius and coupling visible before the decision rather than after.

All line numbers were re-checked against the live tree for this document. Items
are ordered by severity, not by number; the original numbering is preserved so
it still matches earlier reports.

**How to answer:** name item numbers individually (e.g. "2, 5, 9, 12 — decline
the rest"). Anything not named is treated as declined and left untouched.

---

## HIGH — a failure here is silent and total

### Item 2 — `pollFeed()` runs before the send loop with no `try/catch`

**Evidence:** `supabase/functions/push-send/index.ts:248-251`

```ts
  if (mode === "full") {
    enqueued += await pollFeed("blog");
    enqueued += await pollFeed("video");
  }
```

The drain of `push_outbox` does not begin until line 253. `pollFeed` throws — at
`:146`, `if (error && !/duplicate/i.test(error.message)) throw error;`, and on any
feed-fetch failure.

**Blast radius:** every queued announcement, including ones an admin typed by
hand and pressed Send on, is skipped for that cycle whenever Blogger or the
network is down. The cron still reports success-shaped behaviour to anyone
watching `push_outbox`, because nothing was stamped. This is the single defect
most likely to look like "push stopped working" with no error anywhere.

**Fix shape:** wrap each `pollFeed` call so a feed failure is recorded and the
drain proceeds. Roughly 6 lines, no schema change.

**Coupling / risk:** low. Requires redeploying the edge function
(`supabase functions deploy push-send --no-verify-jwt`), which only the owner can do. Cannot be
end-to-end tested here — no network, no Supabase.

**Decision needed:** authorise the change; owner deploys the function.

---

### Item 6 — `admins_select` bypasses the hardened `is_admin()`

**Evidence:** Charter A migration §6b — the policy predicate carries
`or lower(email) = current_email()` alongside `is_admin()`.

**Blast radius:** it is High *in both directions*. The clause re-opens exactly the
bypass §6b was written to close, so any row whose `email` matches the caller's is
selectable regardless of `is_admin()`. But removing it can also **lock the owner
out of the admin panel** if their own admin row is not the one `is_admin()`
resolves — which is presumably why the clause is there.

**Fix shape:** a migration that drops the `or` clause, plus a pre-flight check
that the owner's own email satisfies `is_admin()` first.

**Coupling / risk:** **highest of the ten.** It is a live RLS change against
production data. Getting it wrong costs admin access, and recovery requires
another migration. Should not be attempted in the same batch as anything else.

**Decision needed:** whether to attempt it at all, and confirmation of the email
that must keep working. Recommend deciding this one separately from the rest.

---

## MEDIUM — wrong behaviour, or data that silently rots

### Item 3 — the sender's 7-day window strands rows invisibly

**Evidence:** `:253-261`

```ts
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  ... .is("sent_at", null).gt("created_at", weekAgo).order("id").limit(25)
```

**Blast radius:** a row older than 7 days is excluded from the drain *and* never
stamped, so it stays `sent_at IS NULL` forever. It looks pending in any query
that counts pending rows, and will never be sent or marked failed. Interacts
with item 2: a long outage ages rows straight past the window.

**Fix shape:** either widen/remove the window, or stamp aged-out rows with a
terminal `error` so they stop looking pending. Which one is a policy choice, not
a code choice.

**Coupling / risk:** low code risk; needs a decision about rows already stranded
in production. `push_outbox` currently holds 0 pending and 15 sent, so there is
nothing to migrate today — the cheapest moment to fix this is now.

**Decision needed:** widen the window, or terminal-stamp aged rows?

### Item 4 — no retry path anywhere

**Evidence:** `:319-320` stamps `sent_at` after **one** attempt and stores only
`` `${rowFailed} of ${list.length} failed` `` in `error`.

**Blast radius:** a transient 5xx from one push endpoint is indistinguishable
from a permanent failure; the per-device reason is discarded. A device that was
briefly offline never receives that announcement.

**Fix shape:** an attempt counter plus a `next_attempt_at`, i.e. a **schema
change** to `push_outbox` and a rewrite of the stamping logic. This is the
largest of the ten by lines changed.

**Coupling / risk:** medium. Migration + edge function + the admin dashboard's
reading of `error`. Note the production table has exactly five constraints and
no length checks, and Charter A's twelve constraints live in a commented-out
§3b — a migration here must not assume those were ever applied.

**Decision needed:** authorise a schema change, or leave single-attempt semantics
and only improve the recorded `error` text (a much smaller subset).

### Item 8 — anon still holds inert DML grants

**Evidence:** production grant dump — anon holds
SELECT/UPDATE/DELETE/**TRUNCATE**/TRIGGER/REFERENCES on `seva_signups` (no
INSERT) and all seven on `messages`. RLS blocks the operations, so the grants are
inert today.

**Blast radius:** defence in depth only. `TRUNCATE` in particular bypasses row
checks in some configurations, so an inert grant is not a harmless one.

**Fix shape:** `REVOKE` statements in a migration.

**Coupling / risk:** **known trap.** Revoking anon DML broke the *old deployed
bundle* once before, because shipped JS still issued those statements. Before
authorising, the live bundle must be dated by grepping `dist/assets/*` for the
affected calls — a check that can be done here, but only meaningfully against
what is actually deployed, which is not observable from this sandbox.

**Decision needed:** authorise, conditional on the owner confirming the deployed
bundle is current.

### Item 12 — blog announcements are labelled "New video" *(reported out of scope earlier; listed because it is user-visible and cheap)*

**Evidence:** `src/utils/push-text.js:52`

```js
export function feedPush(kind, title = "") {
  return { ..., body_en: `New video: ${title}`, body_kn: `ಹೊಸ ವಿಡಿಯೋ: ${title}` };
}
```

`kind` is accepted and ignored. Meanwhile `push-send/index.ts:249-250` polls
**both** `"blog"` and `"video"`, and production's `push_feed_state` holds only a
`blog` row — so the path that actually fires is the blog one, and it announces
every new post as a new video. The function's own comment claims "round 70
retired the blog half", which the caller contradicts.

**Blast radius:** every subscriber sees a wrong label in Kannada and English.
Purely cosmetic, but it is the most visible wrong thing in the product today.

**Fix shape:** branch on `kind` in `feedPush`, plus the wording decision for the
blog case (needs a native Kannada reader — my Kannada prose elsewhere in Charter
B is already flagged as wanting review). A test can pin both branches.

**Coupling / risk:** low, and fully testable in this sandbox. Related to item 1:
fixing the label without fixing the video feed means the video branch stays
unreachable.

**Decision needed:** authorise, and supply or approve the blog wording.

### Item 1 — video announcements have never worked

**Evidence:** production `push_feed_state` contains **one `blog` row only**; no
`video` row exists, so `pollFeed("video")` has no cursor to advance.

**Blast radius:** the YouTube half of the announcement feature is dead, and has
been since it was written.

**Fix shape:** not a code fix alone — it needs YouTube API credentials, which are
secrets this engagement never handles in chat or in committed files.

**Coupling / risk:** blocked on the owner supplying credentials through their own
secret channel, plus a decision about quota. Should not be bundled with anything
else.

**Decision needed:** whether to pursue at all; if yes, the owner provisions the
credentials and names the channel/playlist to watch.

---

## LOW — hygiene, documentation, and one date

### Item 5 — `api/gallery-sync.js` accepts the cron secret in the query string

**Evidence:** `api/gallery-sync.js:328-337`

```js
  const queried = String(req.query.secret || "");
  if (!secret || (bearer !== secret && queried !== secret)) {
```

The comment records it as deliberate: "Round 63: a manual trigger may carry the
secret in its query string."

**Blast radius:** a query string lands in Vercel's request logs, in browser
history and in any `Referer` header — the secret is more exposed there than in an
`Authorization` header. Severity is real but the exposure is to logs, not to the
public.

**Fix shape:** drop `queried` from the condition, header-only.

**Coupling / risk:** **one hard coupling — this can break the working cron.**
The live job (jobid 12, `push-send-10min`, verified returning 200) and the
`/api/gallery-sync` schedule in `vercel.json` must both be checked for how they
authenticate. `api/gallery-sync.js:14`'s own documentation shows
`?secret=<CRON_SECRET>`, and `cron.job.command` stores secrets in plaintext and
must never be selected — so how the gallery cron authenticates cannot be read
from the database safely. If it uses the query form, removing it stops gallery
sync at 04:00 on the 1st and 15th.

**Decision needed:** authorise only together with confirmation of how the gallery
cron authenticates. Recommend the owner checks the Vercel cron configuration
(which holds the URL) rather than the database.

### Item 7 — the curated fallback expires **2026-12-18**

**Evidence:** `src/data/content.js` — `eventsList` e3 dated 2026-12-18 (e1
2026-04-01 is already past, e2 2026-10-02 is past as of today).

**Blast radius:** after that date the curated events fallback is empty of future
items. Only matters when the database feed is unavailable — which is exactly when
the fallback exists.

**Fix shape:** content edit. Trivial in code.

**Coupling / risk:** none technical; blocked on the owner's real programme dates,
which I must not invent.

**Decision needed:** supply the next programme dates, or decline.

### Item 9 — the token read-back technique is missing from `config/README.md` §6

**Evidence:** `config/README.md` §6 documents provisioning but not how to read a
token back once set.

**Blast radius:** documentation only. Costs the owner time on the next machine
setup; risks nothing.

**Fix shape:** a paragraph. **Lowest risk of all twelve items**, and the only one
that cannot break anything.

**Decision needed:** authorise or decline.

### Item 10 — repository weight and visibility *(partly resolved by Phase 2)*

**Resolved already:** `dist/` was 7.7 MB, of which 5.0 MB was the nineteen
deployed patch archives; Phase 2 moved them out, so `dist/` is now **2.8 MB** and
`public/` 2.2 MB.

**Still open, and only the owner can answer:**
- Are the historical `omkar-round*.patch` files tracked in the authoritative
  repository? Twelve sit at the root of this tree (5.0 MB, `omkar-round43.patch`
  alone is 4.1 MB). If tracked, they are permanently in history — removing them
  from the working tree does not shrink the repository, and rewriting history is
  out of scope for this engagement.
- **Is `Harshvmp2301/Omkar-App` public?** No GitHub reachability from here, so
  this cannot be checked. It matters more than the weight question: if the
  repository is public, then everything ever committed is public, including the
  hardcoded Supabase host in `vercel.json` (harmless — it is a public anon
  endpoint by design) and any historical patch content. A secret scan of the
  live tree found **zero** secret-shaped values in 298 files, and zero
  JWT-shaped strings in any archived patch, so nothing currently on disk is a
  leak. History was not scanned and cannot be from here.

**Decision needed:** answer the visibility question; then decide whether root
patch files should be archived the same way `public/`'s were.

### Item 11 — 55 scratch files are untracked **and not ignored** *(new, found during Phase 2 hygiene)*

**Evidence:** `superseded/` (41 files, 6.2 MB), `r70work/` (3), `diagnostics/`
(1), `tools/` (3), `scripts/` (2), 12 root patches (5.0 MB). `git check-ignore`
returns NO for every one of these directories.

**Blast radius:** a single `git add -A` or `git add .` on the owner's side commits
roughly **11 MB of dead artifacts**, permanently. This is why the engagement
never uses `git add -A`, but the protection is currently a habit rather than a
rule the repository enforces.

**Fix shape:** ignore rules for the scratch directories.

**Coupling / risk:** one real hazard, and the reason this was not simply done as
part of Phase 2 — **an ignore rule on a path the owner's repository already
tracks silently hides future changes to it from `git status`.** If any of
`tools/`, `scripts/` or `diagnostics/` is tracked upstream (they look like real
utilities, not scratch — `tools/push-crypto.mjs`, `scripts/download-gallery.mjs`),
ignoring them would be actively harmful. Only `superseded/` and `r70work/` are
unambiguously history.

**Decision needed:** per-directory — which of `superseded/`, `r70work/`,
`diagnostics/`, `tools/`, `scripts/` and root `*.patch` should gain an ignore
rule. Recommend `superseded/` and `r70work/` yes; `tools/` and `scripts/` no
(they are probably meant to be tracked); root patches only after item 10 is
answered.

---

## Summary for a quick decision

| Item | Severity | Testable here | Needs owner input | Needs production change |
|---|---|---|---|---|
| 2 `pollFeed` abort | High | partly | deploy the function | yes |
| 6 `admins_select` bypass | High (both ways) | no | the email that must work | yes, RLS |
| 3 7-day window | Medium | yes | policy choice | maybe |
| 4 no retry | Medium | yes | schema decision | yes, migration |
| 8 anon DML grants | Medium | no | confirm deployed bundle | yes, migration |
| 12 "New video" label | Medium (visible) | **fully** | Kannada wording | no |
| 1 video feed dead | Medium | no | YouTube credentials | yes |
| 5 secret in query | Low | yes | how the cron authenticates | yes, config |
| 7 fallback expires | Low | yes | real programme dates | no |
| 9 docs §6 | Low | n/a | none | no |
| 10 weight/visibility | Low | partly | is the repo public? | maybe |
| 11 scratch not ignored | Low | yes | per-directory call | no |

**Cheapest real wins, in order:** 9 (docs, cannot break anything), 12 (fully
testable here, fixes the most visible wrong behaviour), 2 (6 lines, prevents a
silent total outage), 3 (nothing stranded in production today, so no migration).

**Should be decided alone, not in a batch:** 6 (can cost admin access), 4 (schema
change), 1 (blocked on credentials), 8 (previously broke a deployed bundle).
