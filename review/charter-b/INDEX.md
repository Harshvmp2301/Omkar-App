# Charter B Phase 1 — Review Package (B1–B7)

Generated 2026-09-29. **Nothing in Charter B has been committed, pushed, merged or deployed.**
This directory is an untracked review artifact; it is not part of any batch.

## 1. The diffs

21 unified diffs, in batch order. Files touched by more than one batch appear once per
batch, each against **that batch's own baseline** — not against git HEAD, which in this
sandbox tracks 46 files against 263 live and whose diff is noise.

```
B1/01-public-sw.diff                              159 lines
B1/02-push-send-index-ts.diff                      62 lines
B1/03-tests-notification-navigation-test.NEW.diff (new file)
B2/01-public-sw.diff                              101 lines
B2/02-round82-sw-caching-test.diff                232 lines
B3/01-public-sw.diff                               27 lines
B3/02-round82-sw-caching-test.diff                 81 lines
B4/01-content-js.diff                              37 lines
B4/02-utils-push-js.diff                           96 lines
B4/03-NotifyPanel-jsx.diff                        178 lines
B4/04-PushAdmin-jsx.diff                           29 lines
B4/05-tests-push-client-recovery-test.NEW.diff    (new file)
B4/06-tests-dom-notify-panel-recovery-test.NEW.diff (new file)
B5/01-manifest-webmanifest.diff                    11 lines
B5/02-tests-manifest-icons-test.NEW.diff          (new file)
B6/01-public-sw.diff                              180 lines
B6/02-round82-sw-caching-test.diff                382 lines
B7/01-Header-jsx.diff                              56 lines
B7/02-styles-css.diff                              85 lines
B7/03-round82-safari-test.diff                     89 lines
B7/04-tests-dom-drawer-scroll-lock-test.NEW.diff  (new file)
```

No files were deleted by any batch.

### Chain proof

Each ordered diff was applied with `patch` to its baseline and compared with `cmp` to the
next baseline, or to the live file for the last in a chain. **All 16 files reconstruct
byte-for-byte.** `public/sw.js` and `tests/round82-sw-caching.test.js`, the two files four
and three batches touched, were proven through their full chains:

```
sw.js      B1BASE -B1-> B2BASE -B2-> B3BASE -B3-> B6BASE -B6-> live   all OK
test.js    B2BASE -B2-> B3BASE -B3-> B6BASE -B6-> live                all OK
```

The five new files were proven by extracting the `+` lines of each `.NEW.diff` and
comparing to the live file: all MATCH.

## 2. Test ledger, reconciled

Counts below were **measured** (`grep -cE '^[[:space:]]*it\('` on each snapshotted
baseline) and cross-checked against vitest's own reported totals. Two figures in my
previous summary were wrong and are corrected here.

### `tests/round82-sw-caching.test.js` — 17 → 46

| Point | `it(` count | Delta | What happened |
|---|---|---|---|
| Charter B baseline (`/tmp/B1BASE`, identical to `/tmp/B2BASE`) | **17** | — | round 82 as shipped |
| post-B2 (`/tmp/B3BASE`) | **29** | **+12** | `putRejects` harness + a "cache refuses to write" describe + a waitUntil-coverage describe; then `putDelay` (a `put` committing on a later macrotask) + 2 slow-write tests |
| post-B3 (`/tmp/B6BASE`) | **33** | **+4** | the pinned round-82 asset-fallback test **reversed** (1 test became 4, net +3), plus 1 test pinning the deliberate SWR-image scope decision that mutation `P4` had shown to be unguarded |
| post-B6 (live) | **46** | **+13** | the B6 eviction describe |

**Correction:** I previously reported B2 as "+6 new tests". The measured figure is **+12**.
The intermediate values 27 and 29 were both real — 27 after the first four edits, 29 after
`putDelay` and the two slow-write tests — and my summary quoted the wrong one.

**Correction:** the "32" in circulation was an intermediate B3 reading (32/32 before the
`P4` pinning test was added). The B3 baseline for B6 was **33**, and 33 + 13 = 46.

### `tests/round82-safari.test.js` — 30 → 33 (B7)

One pinned test (`locks the GESTURE on the root element`) was **replaced by four**: the
reversal itself, a viewport-permissiveness guard, a non-passive-listener guard, and a
pinch/drawer/bell exemption guard. Net **+3**.

### New files

| File | Tests | Note |
|---|---|---|
| `tests/notification-navigation.test.js` | **42** | 33 static `it(` + one `it.each(RULES)` expanding to 9 cases |
| `tests/push-client-recovery.test.js` | 13 | |
| `tests/manifest-icons.test.js` | 14 | |
| `tests/dom/notify-panel-recovery.test.jsx` | 19 | |
| `tests/dom/drawer-scroll-lock.test.jsx` | 10 | |

**Correction:** B7 was reported as "10 (+4)". The accurate figure is **+10** in the new
DOM file and **+3** net in `round82-safari.test.js`.

### Reconciliation with the suite totals

```
NODE  873 (61 files) -> 974 (64 files)   delta +101 across +3 files
  B1 notification-navigation ............ +42
  B2 round82-sw-caching ................. +12
  B3 round82-sw-caching ................. + 4
  B4 push-client-recovery ............... +13
  B5 manifest-icons ..................... +14
  B6 round82-sw-caching ................. +13
  B7 round82-safari ..................... + 3
                                     sum = 101  ✓ exact

DOM    94 (10 files) -> 123 (12 files)   delta +29 across +2 files
  B4 notify-panel-recovery .............. +19
  B7 drawer-scroll-lock ................. +10
                                     sum =  29  ✓ exact
```

`tests/dom/notification-interactions.test.jsx` (8 tests) was deliberately left without
push mocks — its absence of mocks is its guarantee.

## 3. File integrity — all 16 distinct files

| File | SHA-256 (first 12) | Bytes | Batches |
|---|---|---|---|
| `public/sw.js` | `bec30c325b10` | 26,248 | B1, B2, B3, B6 |
| `supabase/functions/push-send/index.ts` | `59a72bb0e9d8` | 13,753 | B1 |
| `tests/notification-navigation.test.js` | `96538563f8d4` | 24,136 | B1 (new) |
| `tests/round82-sw-caching.test.js` | `84492d73d3c6` | 38,631 | B2, B3, B6 |
| `src/data/content.js` | `f65c3284c767` | 41,119 | B4 |
| `src/utils/push.js` | `92770c427406` | 7,307 | B4 |
| `src/components/NotifyPanel.jsx` | `7a3577e885ce` | 11,641 | B4 |
| `src/admin/views/PushAdmin.jsx` | `46bd3c7b1106` | 12,720 | B4 |
| `tests/push-client-recovery.test.js` | `26e668f71a67` | 9,747 | B4 (new) |
| `tests/dom/notify-panel-recovery.test.jsx` | `8771c57e7411` | 19,685 | B4 (new) |
| `public/manifest.webmanifest` | `02f587596d50` | 814 | B5 |
| `tests/manifest-icons.test.js` | `4f738df1e70b` | 7,878 | B5 (new) |
| `src/components/Header.jsx` | `8693bcd30f07` | 12,330 | B7 |
| `src/styles.css` | `ede559439927` | 108,209 | B7 |
| `tests/round82-safari.test.js` | `978be149bcd8` | 25,597 | B7 |
| `tests/dom/drawer-scroll-lock.test.jsx` | `b75959be23be` | 9,747 | B7 (new) |

Every one of these was confirmed to equal its baseline plus the ordered batch diffs
(§1). Baselines used: `/tmp/B1BASE`, `/tmp/B2BASE`, `/tmp/B3BASE`, `/tmp/B4BASE`,
`/tmp/B5BASE`, `/tmp/B6BASE`, `/tmp/B7BASE`, plus `/tmp/R83FIX/src/data/content.js` for
`content.js` — that file's B4 baseline was proven to differ from live by exactly the two
B4 blocks and nothing else.

### Confirmed untouched by all of Charter B

`index.html`, `vercel.json`, `package.json`, `vite.config.js` — each byte-identical to its
R83-era copy. (`index.html`'s mtime changed because the B7 mutation harness wrote and
restored it for mutation T11; content is identical.)

Charter A Phase 1 artifacts, re-verified by blob hash:
`0004_push_and_hardening.sql` `a939da6576d1a6dd6860583ddd138b15d5a38c6c`,
`tests/migration-0004.test.js` `7e6d047f35f3d1e53312b4039b681125b0f863e8`,
`config/README.md` `c869aca19628eb850db006af466684aab6d4969e`,
`omkar-ux-redesign.patch` 51,442 bytes
`e719286ae834c8e1fb430ccc1bee42d9ae4ed6ec060121f33f0ed64ea86b66c1`.

## 4. Outstanding verification register

Nothing below has been verified. There is no browser, no iOS device, no network and no
TypeScript/Deno checker in this sandbox; every statement about runtime behaviour in
Charter B rests on code reading and on happy-dom/node-level tests.

**iOS Safari — physical device required**
- [ ] Open drawer: page behind does **not** scroll or rubber-band (B7)
- [ ] Open drawer: pinch-zoom **does** work (B7 — the entire point of the batch)
- [ ] Drawer content scrolls on a viewport too short for five rows (B7)
- [ ] Scroll position is where it was after closing the drawer (B7)
- [ ] Scroll chaining past the drawer's end on Safari < 16, where
      `overscroll-behavior: contain` is unsupported (B7 residual risk)
- [ ] White flash on installed-app launch: iOS ignores manifest `background_color`,
      and there is no `apple-touch-startup-image` (Phase 0 P-1, still open)

**Notifications — real browser + real push service**
- [ ] A real tap navigates to `/#/events`, `/#/gallery`, `/#/hub` (B1)
- [ ] External, protocol-relative and `javascript:` destinations are refused and fall
      back to the safe same-origin home (B1)
- [ ] Permission prompt, granted / denied / revoked-between-check-and-call (B4)
- [ ] The bell panel recovers and stays usable after a real subscription refusal (B4)
- [ ] iOS: Enable is offered only when the app is installed and iOS ≥ 16.4 (B4)

**Cache Storage — real browser**
- [ ] A failed hashed-asset fetch surfaces as a network error, not a MIME error (B3)
- [ ] Writes survive worker termination under `waitUntil` (B2)
- [ ] Eviction actually trims at 12 assets / 48 entries in Chrome and Safari (B6)
- [ ] `Cache.keys()` yields insertion order in Safari — the *bound* does not depend on
      this, only the choice of which superseded build to drop (B6)
- [ ] A partial precache still activates (Phase 0 P-2, still open)

**Build / deploy**
- [ ] `supabase/functions/push-send/index.ts` — edited by B1, **never type-checked**;
      correct by inspection only
- [ ] The Vercel build and the deployed bundle reflect these changes
- [ ] Launcher/splash rendering of the now-correctly-declared 220px icon (B5)

**Translation**
- [ ] The three new B4 Kannada strings (`alertsEnableFail`, `alertsDisableFail`,
      `alertsRemoveFail`) are my prose and need a native reader's eye

**Out of scope, reported not fixed**
- `src/utils/push-text.js:52` — `feedPush(kind, title)` ignores `kind`, so a blog post is
  announced as "New video: …"
- `push_feed_state` has no `video` row, so video announcements have never worked
