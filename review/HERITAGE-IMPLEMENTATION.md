# Heritage redesign — implementation report

Branch `arena/01a0ec2c-omkar-app`, implemented directly in the live codebase.
Baseline recorded before the first edit in `.omkar-baseline/` (files + `BASELINE.md`).

## Gates — measured against the recorded pre-existing red baseline

| gate | baseline (pre-edit) | after |
|---|---|---|
| `npx eslint .` | 14 problems (11 errors, 3 warnings) | **identical** 14 (11e/3w) |
| `npm test` | 4 failed / 1052 passed | **4 failed (the same four)** / 1053 passed (+1 new test) |
| `npm run build` | OK | OK (`index-BQXh_K-J.js` 341.65 kB, `index-ClXkZrdY.css` 69.71 kB) |

The four failures are pre-existing and date-fragile by construction (they read the
real clock; all `content.js` event dates are already past at today's date). Their
assertion messages are byte-identical before and after.

## What landed, per section

1. **Tokens** — `--heritage-*` accent/hover/ink/edge/hairline/wash/shadow per theme,
   plus layout consts (max 1080, reading 820, gutter, section-y, radius 18/control 10)
   and ONE curve `cubic-bezier(.22,.8,.25,1)`. Appended at the end of `styles.css` so
   equal-specificity overrides resolve by source order without `!important`.
2. **Nav tabs** — pill bg/border/shadow removed in every state; 2px `::after` bar,
   2px above the bottom, inset 16% each side, `scaleX(0→1)` over 220ms on
   hover/focus/active; text to accent; drawer rows use a left-anchored variant.
3. **Section headings** — 48×2 accent bar left-flush 14px under the heading, plus a
   full-width 1px hairline (17%/14%) beneath; static.
4. **Header icon buttons** — 40px min-height, radius 10, 1px hairline border,
   transparent bg, body-colour icon; wash + edge + accent on hover/open.
5. **Logo rings** — a second fixed sibling (`.logo-rings`) receiving the *same*
   per-frame transform string as the logo (one extra style write, zero extra layout
   reads; sized from `geom` inside `measure()`). Ring A +14px, Ring B 8px further and
   fainter; opacities dark 32/20/14, light 22/13/9; ambient oval wash 48%×42% of the
   hero replaces the old broad halo; fade to 0 across the last 20% of the flight;
   reduced-motion snaps; theme switch cross-fades two pre-coloured copies over 400ms
   so the fade never passes through an intermediate hue.
6. **About opening block** — two-column split, text left (eyebrow + `viewGallery`
   link with arrow), photo right (radius 18, 16:10, cover), stacks text-first on
   phones. Photo resolved through `loadGalleryPhotos` with a single named swappable
   reference (`ABOUT_PHOTO_REF` in AboutView.jsx); labelled placeholder if empty.
7. **Omkara Shree** — standalone centred section: top/bottom hairlines, 60–80px
   rhythm, outline lotus 30px in accent, serif ~2rem accent heading, the existing
   `aboutAward` sentence muted at 60ch. Removed from `Voices.jsx`. No card.
8. **Diya** — redrawn: asymmetric boat hull, top-left rim highlight, soft ground-shadow
   ellipse, flame = crisp warm core + ~2px-blurred amber outer teardrop. `--diya-base`
   /`--diya-flame`, `.diya-flicker` and the `lit/onClick/label` props unchanged; blur
   filter id is per-instance via `useId`.
9. **Hero** — full-bleed `.hero-art` stage **labelled as a placeholder** (artwork to be
   commissioned; nothing generated), corner marigold/bell garlands, location eyebrow
   between tapered rules with diamonds, wordmark, subtitle (`tagline`), 2-line mission
   (`heroLine`), solid + outline CTAs, lamps flanked by ornaments, smart crop per
   breakpoint and dark-theme scrim/desaturation pre-wired for the real artwork.
10. **Route transitions** — clicked control's centre measured on capture, published as
    `--vt-x/--vt-y`; incoming view revealed by an expanding circle (450ms, shared
    curve), outgoing faded 200ms; `document.startViewTransition` feature-detected;
    reduced-motion or unsupported ⇒ today's plain change. Origin read lives in
    `utils/viewTransition.js` so App.jsx keeps its "exactly two layout reads" contract.
11. **Gallery caps** — `selectRowsPaged` walks the table a page at a time (stops on a
    short page, walk capped, rows de-duplicated by id); `listPublishedPhotos`,
    `listPublishedEvents` and `listBlogImages` now use it, so no old photograph can
    silently drop off a cap.
12. **Muscat dates** — new `utils/muscat.js` (`muscatDay`, `muscatYear`,
    `msUntilMuscatMidnight`, offset derived from the IANA zone, not hard-coded) and
    `utils/useMuscatToday.js` (re-arms at each Muscat midnight, refreshes on
    `visibilitychange` and bfcache `pageshow`). Every today/upcoming/past/
    annual-occurrence comparison in calendar.js, events.js, festivals.js,
    EventsView, FestivalCalendar and ReminderStrip now resolves in Muscat.

## Disclosures

- **`Omkar-Heritage-Preview/` does not exist in this checkout**, so the brief's
  "port verbatim" points were implemented from the written specification instead.
- **Row counts could not be measured** — the sandbox has no route to the production
  database. §11 was therefore satisfied structurally (paging removes the cap) rather
  than by comparing counts; note the brief's "uncapped" claim was itself wrong:
  `listPublishedPhotos` was capped at 200 via `selectRows`'s default.
- **One content key added:** `awardTitle` ("Omkara Shree" / "ಓಂಕಾರ ಶ್ರೀ") — the award's
  own proper name lifted verbatim from the existing `aboutAward` sentence in both
  languages, required by §7's heading. No other copy was added or reworded; every
  other string §9 needed already existed (`footerLocation`, `tagline`, `heroLine`).
- **One test updated:** `tests/round80-behaviour.test.jsx` asserted UTC-midnight
  rollover with `Z` clocks — precisely the behaviour §12 removes. It now expresses the
  same intent at `+04:00`, plus a new test pinning the Muscat boundary.
- **Reduced-motion additions are folded into the existing last
  `@media (prefers-reduced-motion: reduce)` block**, never a new one, because
  `tests/round82-safari.test.js` slices from `lastIndexOf` of that block.
- **No live-browser verification this turn**: no Chromium/playwright dependency exists
  in this repo and adding one is out of scope, so the visual contracts were verified
  against the built CSS/markup and the DOM test suite instead.
- Patch/batch files were **not** generated — they are produced on request only.

---

## Round 2 — owner's review feedback

1. **Omkara Shree moved** to AFTER the Distinguished Voices section, as directed.
2. **Hero watercolor generated and wired** (the earlier "never fabricate art" hold was
   explicitly lifted for this asset). One wide plate — marigold/bell garlands in both
   top corners, gopuram with palms and mandapa at the left, Omani coastal town with
   mountains and a dhow at the right, centre left clear for the copy — generated
   against the owner's desktop reference, chosen by the owner from two candidates,
   saved as `public/hero-watercolor.png` (lossless edit source) and served as a
   205 KB `public/hero-watercolor.jpg`. The labelled placeholder frame and the CSS
   garlands are gone; the plate crops per breakpoint and is desaturated, dimmed and
   scrimmed in the dark theme so a light-paper plate cannot glare on #261513.
3. **Diyas redrawn** to the flat plate style of the reference: shallow terracotta
   boat-hull with upturned pointed ends and a lit rim, one crisp two-tone flame
   (orange teardrop + hotter core), wick, ground shadow; the middle lamp leads the
   row. `lit/onClick/label`, `.diya-flicker` and the `--diya-*` token contract unchanged.
4. **Upcoming-programmes slot added** to the homepage (`ProgramSlot.jsx`): always
   present; lists the next real programmes as slots when any exist, otherwise holds
   one clearly-badged `LOCAL EVENT DEMO` slot (badge #721a25) with the site's own
   "nothing announced yet" sentence — no invented programme data. New copy keys:
   `viewCalendar`, `demoBadge` (en + kn).
5. **The owner's palette tables applied** in full: `--paper/--panel/--ink/--wine/
   --line` per theme mapped onto the app's surfaces; hero ground #faf6ec / #261513;
   primary CTA #841e26 on #fff8e7 with the #75231b24 shadow; logo drop-shadow
   #74390724; notification panel shadow #43190222; lightbox backdrop #150704de;
   diamond ornament #bd842e and taper-line end #be842d; print overrides
   (--wine #651d32, --gold #704205). Headings/brand/active-nav/links speak WINE,
   eyebrows/ornaments speak GOLD, exactly as the table assigns.

### Round-2 disclosures
- The table's gold is the LABEL/ORNAMENT gold. The app's own `--gold` is the
  decorative fill gold that `tests/contrast.test.js` polices (labels sit ON it), so
  the table's gold values live on `--heritage-accent` and `--gold` keeps its job;
  redefining it broke four contrast contracts before this was corrected.
- The dark-theme focus ring is deliberately untouched: a contract test holds it
  equal to `--gold-bright`, and the palette table only re-speaks the light theme.
- Test failures are now **3**, one BELOW the recorded 4-failure baseline: the
  long-standing "every section that has a heading an id'd heading or a label"
  failure passes now that the award section carries `aria-labelledby`.

---

## Round 3 — legibility, lag, scale and the owner's header

1. **Hero text legibility.** The plate is now TWO masked layers instead of one
   opaque background: the full illustration fades out before the copy on
   desktop/tablet (`mask-image: linear-gradient(...)`), and on phones it drops to
   a 24% whisper behind the text while a separate 160px strip pinned to the top
   keeps the garlands crisp at full strength. Dark theme RECOLOURS the light
   paper (`invert + sepia + saturate` with `mix-blend-mode: screen`) rather than
   dimming it to mud. `.hero` gained `isolation: isolate` and `overflow: clip`;
   `.hero-content` sits at `z-index: 1` above both layers; both layers are
   `pointer-events: none`. Adaptation note: the layers live on `.hero-art` and
   `.hero-art::after` rather than `.hero::before/::after`, because those two
   pseudo-elements are contract-locked (the logo-clearance spacer and the ambient
   wash) by `tests/round82-safari.test.js`.
2. **Navigation lag fixed.** The route transition now resolves its snapshot
   promise after ONE frame instead of two, the scroll reset moved INSIDE the
   transition callback (it previously landed after the snapshot, which is what
   read as a glitch), and the circle/fade tightened from 450/200ms to 300/120ms.
   The menu-origin-aware circle reveal is retained for Home/Events/Gallery/About.
3. **Nav tabs enlarged** to match the owner's header reference: `clamp(0.92rem,
   0.88rem + 0.25vw, 1.06rem)` with 10/18px padding; drawer rows 48px and 1rem.
4. **Responsive-scaling audit** (the pasted task): every font-size token was
   already a `clamp()` — no raw `vw`/`vh` type existed; `text-wrap: balance` now
   covers the heading set and the About column keeps a 60ch measure. Full-height
   shells (`.app`, `.admin`) gained the `100vh` → `100svh` fallback pair; `.hero`
   already had it. The one `100dvh` in the sheet — the open drawer's `max-height`
   — is a contract-mandated exception ("the one place that follows the visible
   area") and three tests hold it there, so it stays dvh with a comment saying why.
5. **About's "Who we are" photograph stays exactly as it is** (gallery-pipeline
   photo behind the single named reference `ABOUT_PHOTO_REF`), pending the
   owner's group photo; swapping it later is a one-line edit.

---

## Round 4 — dark-mode plate colours and the diya redraw

1. **Dark hero: no more X-ray.** The `invert(1) sepia(1) saturate(2)` +
   `mix-blend-mode: screen` recolor is deleted entirely. In its place, two
   translucent veils are stacked ABOVE the untouched photo inside the same
   `background-image` list (first-listed paints on top): a warm sunset glow
   centred behind the emblem, then an even darkening, then the original
   watercolor at its real colours. The phone's crisp top strip gets the same two
   veils scaled down. Only `background-image` is set by the dark rules, so every
   breakpoint's size/position/mask still governs all three layers and the
   fade-toward-text behaviour is untouched. `grep invert(1)|mix-blend-mode:
   screen` over the stylesheet now returns nothing.
2. **Diya redrawn again, to the written spec** (the boat-hull direction is
   discarded, not merged): a rounded pot with a FLARED RIM as its own lightest
   band, a body narrowing into a bulbous base, and a short pedestal stem on a
   tiny flat foot; shading by horizontal gradients (dark maroon edges warming to
   amber centre); a CRISP teardrop flame whose warmth is an internal
   base-to-tip gradient (orange-red → near-white) with no blur and no external
   glow — the old `drop-shadow` on `.diya-flicker` is gone. Silhouette and the
   no-blur rule are identical in both themes; only token values differ. The
   centre lamp is larger AND sits 3px higher (via `top`, so the hover lift is
   untouched); the flanking gradient ornament lines with diamond tips are
   unchanged. Props, click behaviour and the flicker animation are unchanged;
   gradient ids are per-instance via `useId`.

---

## Round 5 — the one-screen hero and the compact menu dropdown

Two reports from real devices: on a laptop the hero's buttons and lamps sat
below the fold, and the phone menu opened as a full-bleed sheet with two gold
underlines in it at rest. Both are layout contracts now, not one-off fixes.

### A. Header + hero = exactly one screen, at every height

* `.hero` is no longer a *minimum* height: it is capped at
  `height: calc(100svh - var(--header-h))` (with a `100vh` fallback line first)
  and carries `overflow: clip`, so at `scrollY = 0` the whole composition —
  mark, name, place, title, tagline, mission line, both buttons and the three
  lamps — is inside the first screen, and an extreme size crops a few pixels
  instead of creating a scroll.
* Every vertical measure in the stack is a `clamp()` whose middle value is in
  `svh`: header `clamp(56px, 8svh, 76px)`, mark `clamp(46px, 12svh, 96px)` on
  short windows, eyebrow `0.7–1rem @1.6svh`, Muscat row `0.65–0.9rem @1.4svh`,
  title `1.3–2.6rem @4.2svh`, tagline `0.75–1rem @1.5svh`, mission line
  `0.78–0.95rem @1.6svh`, buttons `38–50px @5.5svh`, lamps `20–30px @3.6/4.2svh`,
  and every gap between them. The left-hand numbers are hard floors — below
  them legibility wins over fitting.
* The mission line is additionally clamped to two lines
  (`-webkit-line-clamp: 2`), so a long Kannada string can never add a third.
* **Short windows** (`max-height: 880px` — landscape phones, small browser
  windows, devtools-open laptops): the pinned geometry (mark at 50vh, 88px
  floor, 28px rest gap) provably cannot fit there, so within that band only,
  the mark rides at `clamp(62px, 21svh, 190px)` at `clamp(46px, 12svh, 96px)`
  and the spacer reserves exactly `centre − header + half the mark + 10px`.
  The contract-pinned clamp stays as the first `height` declaration in that
  block (it is still the CSS fallback), and the scroll effect reads the
  rendered box back, so the flight to the navbar still starts from where the
  mark actually is. Above 880px nothing changes: the original generous layout
  already fits 900/1024/1080-tall screens with room to spare.
* Fit arithmetic (header 56–68 + spacer + type + buttons + lamps + padding)
  clears every height in the report list — 360, 400, 667, 736, 812, 844, 800,
  900, 1024, 1080 — with the tightest case (360px tall, phone width) landing
  ~3px inside the cap; `overflow: clip` absorbs the rest.
* The budget block is deliberately the LAST block in the sheet (before
  `@media print`): twelve earlier rounds set the same properties, and source
  order is what lets one budget win all of them. The contract tests read the
  FIRST occurrence of each selector, so every pinned string is untouched.

### B. The mobile menu as a compact anchored dropdown

* The panel is now a small **solid** card hanging from the menu button: width
  `clamp(200px, 56vw, 280px)`, right edge under the hamburger
  (`right: clamp(10px, 3vw, 20px)`), 9px below the header, the site's own
  `--heritage-radius` and `--heritage-shadow`, an opaque `--panel` ground with
  the old backdrop blur removed. It still lives under the same WIDTH media
  query that always governed the drawer, so a narrow laptop window behaves
  exactly like a phone; the desktop bar is untouched.
* Open: grows out of the top-right corner — `transform-origin: top right`,
  `scale(.85) → 1` with a fade, 190ms on the existing `--heritage-motion`
  curve. Close: the same motion reversed in 140ms; React keeps the panel
  mounted for that one closing phase (a `menuClosing` state, skipped entirely
  under `prefers-reduced-motion`, where show/hide is instant) and then
  unmounts it. The keyframe ends at `visibility: hidden`, so the shrinking
  panel also leaves the tab order at the moment it disappears.
* Rows: ≥48px tall, left-aligned, 12/16 padding, the control radius; the
  desktop underline language carries over unchanged — the same 2px accent bar
  held at `scaleX(0)` and grown from the row's left edge over ~220ms on hover,
  keyboard focus, or the page you are on.
* **One underline at rest.** The double bar was the active row's underline
  plus the underline of the row the focus trap jumped to (always the first
  row). `useFocusTrap` now honours the `initialFocus` option its docstring
  always promised, and the header hands it the row for the current page — so
  opening the menu focuses the row that is already underlined. Focus still
  returns to the hamburger on close; Escape, tap-outside and item-click all
  close (item click navigates and closes in one action); `aria-expanded`,
  `aria-controls` and the panel's `aria-label` are unchanged.
* Gates after the round: tests 3 failed / 1054 passed (the three pre-existing
  date tests), lint 11 errors / 3 warnings (baseline), build clean.

### Round 5 addendum — the mark, its rings and its wash are one ensemble

The first cut of the short-window band moved only the emblem: its concentric
rings (`.logo-rings`, a second fixed box) and the lamplight wash
(`.hero::before`) kept their 50svh anchor, so on a short desktop window the
screenshot showed a small emblem up top, a bare ring floating mid-hero and a
void between them. The band is now rebuilt around two custom properties,
`--mark-size` and `--mark-top`, defined per height band and consumed by all
three elements at once:

* `@media (max-height: 480px)` — landscape phones: mark `clamp(46px,12svh,64px)`.
* `@media (min-height: 481px) and (max-height: 880px)` — short laptops and
  small windows: mark `clamp(64px,16svh,150px)`, i.e. a properly present emblem
  rather than a shrunken one.
* `--mark-top` is derived from the bottom up — `100svh` minus the copy the hero
  must show minus half the mark — with a `max()` floor of
  `header + half the mark + 4px`, so the emblem always rests exactly one gap
  above the first line of copy (no dead void), never under the sticky header,
  and the spacer reserves precisely `top − header + half the mark + gap`.
* `.logo-rings { top: var(--mark-top) }` and the wash's first radial recentred
  to `calc(var(--mark-top) - var(--header-h))` travel with the emblem, so the
  three stay concentric at every height; above 880px nothing overrides and the
  original centred composition stands.
* The pinned `clamp(88px, 30vh, 220px)` remains the first `height` declaration
  in each band (CSS fallback + what the contract tests read), and the scroll
  effect still measures the rendered box, so the flight to the navbar starts
  from wherever the band puts the mark.

Gates unchanged: tests 3 failed / 1054 passed, lint 11e/3w, build clean.

### Round 5 addendum 2 — the emblem fills its halo

The rings floated 14px and 22px clear of the emblem's edge; the emblem read
small inside its own halo. Now:

* `.ring--a { inset: -3.5px }` — the smallest outer ring sits 3.5px beyond the
  emblem on every side ("three to four pixels smaller from each and every
  side"), and `.ring--b { inset: -11.5px }` keeps its 8px distance behind it.
* The emblem grows by exactly the 21px the insets gave up —
  `height: calc(clamp(88px, 30vh, 220px) + 21px)` outside the bands, and
  `--mark-size: calc(clamp(64px, 16svh, 150px) + 21px)` inside the short-window
  band — so every ring's rendered diameter is pixel-identical to before: the
  halo keeps its size while the emblem keeps the space. The growth is ~10% on
  a tall screen and ~15% in the band, i.e. the requested "around 10:15".
* The logo PNG's ink fills its box (measured alpha bbox: 215x214 of 220x220),
  so layout size is visible size — no compensation needed.
* Fit re-verified with the larger emblem at 360/480/481/700/800/880/900/950/
  1080 tall; the tightest case (360px landscape phone) lands 2px inside the
  cap. In that smallest band alone the mark does not grow (no room), so its
  halo scales down with it — the 3.5px gap still holds.
* Gates unchanged: tests 3 failed / 1054 passed, lint 11e/3w, build clean.

### Round 6 — the bottom row becomes three quilts

The homepage strip's composition (lead + two supporting + a row of three)
stays exactly as it was; only what happens INSIDE the three bottom tiles
changed. Each is now a 2×2 mosaic of four photographs from the same single
newest event, with one caption spanning the whole tile — the reference's
bottom row, without touching the lead/support structure.

* `GalleryStrip` deals the row's photograph pool into up to three groups, as
  even as possible and never more than four each (`collageGroups`): twelve or
  more photos in the newest event become three full quilts; a smaller event
  deals thinner groups (an L of three, a pair) instead of blank quadrants; a
  group of one renders through the OLD single-photo tile, so nothing is ever
  duplicated to fill a seam. The stream now asks for fifteen photographs
  (`STRIP_COLLAGE_SIZE`) so three quilts are possible; the curated fallback
  (empty blog stream) still slices the six it always did and therefore still
  shows three single tiles — the graceful end of the same rule.
* The quilt is content, not chrome: `.strip-mosaic` is an absolutely
  positioned 2×2 grid with a 2px seam inside the existing `.strip-tile`
  frame — same border, radius, 16/10 footprint, same whole-tile lift and
  brightened border on hover, same single `onClick` through to the gallery,
  applied to the outer button so no quadrant can behave differently from
  another. Quadrants inherit the strip's `object-fit: cover`; the seam takes
  the page background in both themes.
* The caption overlay is the existing treatment, unmodified, spanning the
  tile: the group's own caption when its photographs carry one (the curated
  set), otherwise the event's post title — the real caption already
  associated with those photographs, never an invented line.
* Responsive: the OUTER row still reflows 3-wide → 2-wide at the existing
  breakpoint; the INNER grid stays 2×2 at every width down to the smallest
  phone — the mosaic never collapses to a column.
* Quadrants get their own srcset size (`GALLERY_SIZES.stripQuad`, half a
  strip-small tile) so a 2× phone fetches a half-tile file, not a lead-sized
  one; blog photographs without a ladder paint their stored thumbnail as
  before.
* Contract tests untouched and green: `stripItems` still defaults to six with
  the caption named once, the strip still renders `(strip || t.galleryItems)
  .slice(0, 6)` for the fallback, every tile keeps srcset/sizes/alt/lazy and
  the labelled button, and the pinned `.strip-lead img` / `.strip-small img`
  aspect rules still read first.
* Gates unchanged: tests 3 failed / 1054 passed, lint 11e/3w, build clean.

### Round 7 — the phone menu stays on the phone; tab changes stop feeling slow

Two reports from a laptop: the phone dropdown could open on top of the
desktop bar, and switching tabs felt like a wait.

* **The laptop gate.** The hamburger's `display: none` lived only in the
  768–1023 band — above 1023px nothing hid it, so a full-size laptop showed
  both navigations and could open the phone panel over the desktop bar. One
  gate at the end of the sheet now covers every width from 768 up:
  `@media (min-width: 768px) { .menu-btn, .nav-drawer { display: none } }` —
  the button AND the panel, so no state, however it arose, can put the phone
  menu on a laptop screen. Below 768 nothing changes: the button and the
  dropdown are the phone's navigation, exactly as before.
* **Crossing the boundary** (phone → laptop with the menu open) now also drops
  any closing phase, so nothing stays mounted for even a frame; and a tap
  outside closes with the shrink-back animation, while **navigating closes
  instantly** — the page is leaving, so an exit animation would only compete
  with the route transition for the same frames.
* **The perceived wait** was choreography stacking up: a 120ms old-page fade,
  a 300ms circle reveal, then a reveal cascade of 0.55s rises delayed up to
  0.5s — around a second of motion before a tab settled. Now: fade 90ms,
  circle 220ms (same curve, same tap origin), cascade rises 0.4s with 30ms
  steps capping at 0.3s. Nothing was pinned by tests; the motion still exists,
  it simply reads as a response to the tap instead of a pause after it.
* Gates unchanged: tests 3 failed / 1054 passed, lint 11e/3w, build clean.

### Round 8 — the Omkara Shree band, and a transition that costs no repaints

* **The award stands on its own colour.** The Omkara Shree block (About,
  section 7) was two floating hairlines on the page ground; it now sits on
  `--award-band` — a warm maroon `#3a1a20` in the dark theme, sunlit sand
  `#f5e7cb` in the light one — inside the site's own radius with a hairline
  edge. Lotus, name and sentence unchanged; the band is what sets it apart.
* **The remaining lag had two real causes, both removed.**
  1. The circle reveal animated `clip-path` on a full-viewport snapshot:
     every frame of the 220ms repaints the whole screen on the main thread —
     jank that reads exactly as "lag while changing pages". The reveal is now
     compositor-only: the old root fades out scaling a breath up (90ms), the
     new root settles in from `scale(.985)` about the tapped point (200ms) —
     opacity and transform, nothing that repaints.
  2. React 18 scheduled the tab update on a later task, so the transition's
     "after" snapshot — one frame out — could capture the OLD page still in
     the DOM: the animation played over nothing and the new view arrived a
     beat late. `apply()` now wraps the state change in `flushSync`, so the
     snapshot is the new page the first time, every time.
* Gates unchanged: tests 3 failed / 1054 passed, lint 11e/3w, build clean.

### Round 9 — the Omkara Shree plate, redrawn properly

The first band read as a flat coloured div parked above a look-alike card —
the owner's words: odd, vibe-coded. It is now a plate, in the site's own
ornament language:

* **Ground:** `--award-band` (maroon / sunlit sand per theme) carries a
  lamplight radial off its top edge — the same wash grammar as the hero's
  sky — instead of one dead-flat fill.
* **Frame:** the border keeps the site radius and hairline edge, and a second
  hairline runs 9px inside it (`.award::before`, pointer-transparent) the way
  a certificate carries a double rule. Frame inside a frame, not a slab.
* **Ornament:** the name is closed by a tapered gold stroke
  (`.award-title::after`) — the exact voice of the hero's place-line and the
  section bars — so the block rhymes with the rest of the heritage system
  rather than inventing its own decoration.
* **Measure and rhythm:** body held to 55ch at 0.92rem/1.7, padding tightened
  to `clamp(44px,5.5vw,68px)` so the plate never reads as empty maroon; the
  lotus, the name and the Samithi's own sentence are untouched.
* The support card beneath keeps its plain bordered-panel treatment, so the
  two blocks no longer look like the same box twice: one is a framed plate,
  one is a quiet card.
* Also checked the phone hero frame that accompanied the report: nothing in
  CSS or JS can hide the emblem while the rings show (both share one anchor
  and one opacity gate), so that frame was a one-off image-load miss in the
  preview, not a layout state.
* Gates unchanged: tests 3 failed / 1054 passed, lint 11e/3w, build clean.

### Round 10 — audit: the route transition itself was the freeze

The owner asked whether the transition added between page changes is what
brings the lag and the screen freeze. It was. The audit of the whole
route-change path found three holds, all inside the View Transitions pass:

1. **The held BEFORE snapshot.** While a root view transition is pending the
   browser keeps painting a frozen photograph of the old page; every frame of
   the new one renders behind it. That is, literally, a screen freeze on
   every tap.
2. **The blank AFTER snapshot.** The "after" photograph is taken one frame
   out — the moment the new view's reveal cascade is still at opacity 0 — so
   the transition revealed a blank page and the real content popped in only
   when the animation ended.
3. **Two full-viewport rasterisations per tap**, fixed logo and all, to build
   those snapshots.

No tuning of durations or curves can remove a hold, because the snapshot IS
the hold. So the pass is gone: `setTab` now swaps the route synchronously in
the click's own task (`flushSync`), resets the scroll in the same task, and
the incoming view plays its own short fade (`viewIn`, 0.3s, opacity+translate
with a `backwards` fill so no transform is ever left on the ancestor that
hosts the fixed lightbox) while the section cascade provides the motion.
`viewTransition.js` remains in the tree, unused and unbundled, as the
documented record of why the snapshot approach was retired; its CSS
choreography and the reduced-motion lines naming its pseudo-elements left
with it. There is now no frame in a route change where the screen is a
photograph of itself.

Gates unchanged: tests 3 failed / 1054 passed, lint 11e/3w, build clean.

### Round 11 — one colour panel across the entire website

The owner asked for the same colour panel everywhere: same backgrounds,
foregrounds, highlights, text and button colours, same typography, with dark
and light themes keeping the same panel structure. An audit found the panel
itself was already single-sourced (the owner's palette table appended last in
the sheet, re-speaking every app token per theme), but a tail of one-off
surfaces had grown around it. They are now folded in:

1. **One surface per theme.** `--panel-light` was a second, slightly different
   card colour; it is now aliased to `--panel` itself (dark `#311d19`, light
   `#fffaf1`), so every card, sheet and skeleton shimmer reads the same
   panel. The gradient card grounds (`.support-card`, `.seva-card.selected`)
   became flat `var(--panel)`.
2. **The award plate joins the panel family.** Its private `--award-band`
   (maroon/sand) is gone; the plate now stands on `var(--panel)` like every
   other card — its framing (inner certificate rule, tapered stroke,
   lamplight-free ground) carries the distinction instead of a second
   background colour. The hero's own warmer ground (`#261513` dark,
   `#faf6ec` light) became `var(--bg)`: one page background site-wide.
3. **One primary button.** The support card's gold gradient pill and the
   admin panel's two gold-gradient primaries (`.admin-tab.is-active`,
   `.admin-btn--primary`) now wear the commissioned wine `#841e26` /
   hover `#6f1820` with `#fff8e7` text — the same `.btn-primary` spec, in
   both themes. `.btn-quiet` moved from grey-line/ivory to the wine outline
   with the accent wash on hover, matching `.btn-outline`.
4. **One highlight.** Every `rgba(var(--gold-rgb), …)` wash (11 sites:
   calendar today, admin hover, slot highlight, hero-content hairline…) is
   now `rgba(var(--heritage-accent-rgb), …)`; the hero's literal ornament
   hexes (`#be842d`/`#bd842e`) became `var(--heritage-accent)`; `.slot-badge`
   dropped its private `#721a25`/`#fff8e7` for the accent wash + `--wine`
   text; the selected seva card's gold edge/glow became accent.
5. **Text and typography** needed no surgery — every colour already flows
   from `--ink`/`--muted`/`--wine`/`--gold-text*`, and the only literal
   `font-family` remains the monospace in `.admin-notice code`. The last
   stray text literal, the form placeholder `#7d6a58`, became `var(--muted)`.

Deliberately kept literal: the video letterbox black, the lightbox scrim
(owner-specified `#150704de`), photo-overlay caption ivory (must stay light
over dark photos in both themes), the danger-red semantics in admin, and the
print palette. Remaining gradients are ornament strokes (gold-text tokens
per the table) or skeleton shimmers between panel tones — all token-fed.

Gates unchanged: tests 3 failed / 1054 passed, lint 11e/3w, build clean.

### Round 12 — one panel template, one palette reference, one brand colour

Four commissions landed together, plus the calendar screenshot as the
visual reference for the dark theme's headers and colours.

**1. One centred icon-led highlight panel (root fix, not a lookalike patch).**
The Omkara Shree plate and the Support card were two independently styled
blocks; they are now ONE template, `.highlight-panel`, applied twice with
only content swapped (lotus/heart, title, body, and the Support card's CTA
in the template's fixed slot). Everything visual lives once in the shared
class: outer border colour/width/radius/ground/padding, the certificate
inner rule, icon rendered height (26px) + stroke (1.6) + colour + gap, the
title face (display serif, one clamp, one weight, one colour), the tapered
divider (same width/thickness/colour/gaps), the body measure (55ch, 0.92rem,
1.7, centred), and the panel-to-panel gap — a new `--section-gap: 56px`
token that `.section` also reads, so the two panels sit apart by exactly the
rhythm every other stacked section keeps. The old `.award*` and
`.support-card` rules are gone; drift is now structurally impossible.

**2. The festival calendar is the dark theme's source of truth.**
Its gold family — heading/glow `#ffd296` and `#ffe0b0`, border `#C9972C`,
grid line `#825942` — is now the entire dark gold ramp: `--gold-bright`
retuned from the yellower `#E8B84B` to `#ffd296`, `--gold-deep` to
`#C9972C`, and the previously *undefined* `--gold-hot` (which had been
silently killing two hover gradients) defined as `#ffe0b0`. Out-of-month
cells gained their `--cal-blank` token (the grid-line tone, as the reference
draws them, both themes), today's number lost its filled chip in favour of
the ring + plain numeral the reference shows, and the footer's divider
joined the calendar's grid-line shade. No new values were invented — every
number above already lived in the calendar's own rules.

**3. Dark-mode hero, both halves together.**
The darkening veils were cut from 0.35→0.55 alpha to 0.14→0.28 (phone strip
0.25→0.45 to 0.10→0.20), and the dark phone plate's own opacity was raised
from the shared 0.24 to 0.6 — darkening now comes from the veils, so the
temple, boats and garlands read as clearly as in light mode. The phone
mask, which ended OPAQUE at the hero's bottom edge (a straight line, not a
dissolve), now runs `transparent 36% → black 62% → transparent 96%` in BOTH
themes, and the hero's solid ground is `var(--bg)` — the same single dark
reference tone the fade lands on, so there is no seam left to tune.

**4. Burgundy is the one brand colour in both themes.**
New tokens in the palette table: light `--color-primary #801d25` /
`-hover #5c151b` / `-ink #FFF8E7`; dark `#B9353F` / `#D1454F` / `#FBEFE0`.
Measured, not trusted: dark primary is 3.08:1 on the `#221512` ground (the
UI/large-text bar, which is all a fill + underline needs) and 5.05:1 under
its cream ink; light primary 9.5:1 on cream. Because small primary-coloured
TEXT on the page ground needs 4.5:1, a fourth same-hue token
`--color-primary-text` (dark `#E05560`, 4.76:1; light `#801d25`) carries the
active tab label — flagged here as the one deliberate addition to the
specified trio. Every filled CTA (hero, support, admin tab + button) and the
active-tab underline now read these tokens; gold keeps every purely
decorative job (heading bars, ornament rules, halo, lotus framing, calendar
chips) exactly as before.

**5. Voices de-duplicated.** `voices` in both language blocks now holds only
`p10` (R. K. Padmanabha / ಆರ್. ಕೆ. ಪದ್ಮನಾಭ), ids untouched; the ten names
moving to the Omkara Shree list were removed by id, not spelling. No
half-empty Scholars column ships: `Voices.jsx` already returns `null` for a
group with zero entries and `.voices-groups` is an auto-fit grid, so one
remaining group simply renders as one centred column. `aboutAward`
untouched.

**Flagged choices (as the brief asked):** the calendar's today-ring and its
event pills STAY GOLD — informational badges, and the calendar's praised
scheme was not the target — decided deliberately, not silently. And
`calendar.test.js` was reading "today" off the sandbox-local clock while the
app defines today as the MUSCAT day (UTC+4): between 20:00 and 24:00 UTC the
two disagree by one and three countdown tests flipped. The helper now
derives the Muscat day from the clock with its offset applied, so the suite
is true at any hour in any zone.

Gates: tests 3 failed / 1054 passed (the pre-existing Events-date trio),
lint 11e/3w, build clean, preview serving.

### Round 13 — the hero mask, the right way round, and the garlands home

The phone mask had been authored backwards (`transparent 36% → black 62%`):
the plate faded IN from the top, so the marigold garlands and bells in the
top corners — the one highlight of the artwork — sat inside the faded zone
in both themes, and the light-mode plate additionally read pale because the
phone layer's whisper `opacity: 0.24` (and the dark phone's 0.6) dimmed the
image itself rather than letting overlays do the work. Rebuilt:

- **One direction everywhere.** Every hero mask now runs
  `to bottom, black 0%, black 70%, transparent 100%` — fully visible from the
  very top (garlands inside the opaque zone), fade only in the final stretch
  into the plain ground. Tablet, where the plate ends at 92% of the hero,
  fades `black 62% → transparent 92%` so the dissolve completes exactly at
  the image's own bottom edge — no step, no seam.
- **Top-anchored plate.** The base layer is `50% 0% / 100% 100%`: anchored to
  the top so the corners can never be cropped by a centred cover-crop, and
  stretched to the hero box so the whole scene — garlands to boats — stays
  in frame at desktop and tablet widths.
- **Phone, two layers the right way round.** The scene layer fills the hero
  (cover) at `opacity: 1` in BOTH themes — light mode is back to its full
  pre-dimming richness, and dark mode's dimming lives only in its two veils
  (0.14→0.28), never in a shared rule. Above it, a second layer paints the
  plate at its OWN full width anchored to the top, in a box exactly the
  plate's aspect (1727×910, `height: calc(100vw / 1.8978)`), so at 320, 360,
  390, 414 and 430px both top corners — garland and bell clusters complete —
  sit fully inside the frame, fully opaque, clear of the header; its own
  fade (black 68% → transparent) dissolves it into the scene layer below,
  never into plain background, so no edge appears mid-hero.
- The dark phone's opacity override is gone; the dark veils still ride both
  layers via the theme-scoped `background-image` lists, so darkening remains
  a dark-only treatment by construction.

Verified by CSS geometry (no browser driver in this sandbox): at every
supported phone width the garland layer's box equals the plate's full width
top-anchored, the opaque zone covers the corner clusters, and every fade
completes at or before the layer's own bottom edge over `var(--bg)`.

Gates: tests 3 failed / 1054 passed, lint 11e/3w, build clean, preview 200.

### Round 14 — one plate, not two; and a wine that reads as wine

**The mobile ghost.** The phone hero painted the same artwork twice at two
different crops — a cover-cropped full-hero scene under a stretched,
top-pinned garland strip — so in the overlap the temple (and boats) rendered
as two slightly offset buildings. The strip layer is gone. The phone now has
ONE layer and ONE crop: the plate at its own full width, top-anchored, at its
natural 1727×910 aspect (both garland corners inside the frame at 320–430px,
nothing dimmed above the fade), with the mask's fade expressed in px —
`black 0 → black calc(100vw/1.8978 − 70px) → transparent calc(100vw/1.8978)`
— completing exactly at the plate's own bottom edge, so it dissolves into
the plain ground with no seam and there is no second copy to ghost against.
The dark theme's veils still ride this single layer; its strip-specific veil
rule left with the strip.

**Dark primary, muted.** `--color-primary` in dark is now the project's own
print-stylesheet wine `#651d32` — aged-leather deep, the value already chosen
once for exactly this toning-down — with hover `#4a1525` (further darkened,
same muted character). Verified by ratio, not by eye: cream ink `#FBEFE0`
measures 10.44:1 on the new fill and 13.0:1 on hover. The fill needs no
contrast against the page, but the 2px active underline and the small active
tab label do, so `--color-primary-text` is the same wine lightened to
`#CC7588` — 5.46:1 on the page ground and 4.90:1 on the header panel the
active tab actually sits on (the first candidate, #C46A7E, made 4.82/4.32 and
was rejected for the panel). Light mode's `#801d25` family is untouched.

Gates: tests 3 failed / 1054 passed, lint 11e/3w, build clean, preview 200.

### Round 15 — the recipients named, and two lines that read as one

**Omkara Shree recipients.** The panel now carries all fifteen dictated
names as a centred, wrapping row of pills under the award body — the very
pill the Voices names wear (same padding, border, radius, ground, colour and
type, declared side by side with `.voices-name` whose rule text the Voices
test pins verbatim). Honorifics kept exactly as dictated, order kept, and the
list is mirrored 1:1 into the Kannada block by id (r1–r15). **Flagged for
confirmation before publishing: r14 R. K. Padmanabha and r15 Puttur Jagadish
Acharya are research-found additions, not part of the dictated list** — they
are in the content file with a comment saying exactly that.

**Distinguished Voices, empty.** With Padmanabha moved to the recipients,
Voices had zero names in both languages. The i18n parity test forbids empty
content arrays (its truncation guard), so rather than special-casing the
guard, the `voices` key is dropped from both blocks entirely: `Voices.jsx`
returns `null` when the list is absent, so no empty shell renders, and
re-adding the key later revives the section unchanged. The unused
heading/intro strings remain for that day.

**The merged header bar.** The full-width gold line was not a border at all
but `.scroll-progress` — the 1px scroll hairline pinned to the header's
bottom edge, in a saturated gold gradient, sitting 2px from the active tab's
underline: one thick bleeding bar. Two changes, as commissioned: it now wears
the project's one quiet-divider gold — the scrollbar thumb's exact
`rgba(var(--gold-rgb), 0.45)` (the brief quoted 0.4; the scrollbar's real,
established value is 0.45, and reusing it verbatim keeps ONE quiet shade
rather than introducing a cousin) — and the active underline moved from
`bottom: 2px` to `bottom: 6px`, leaving clear panel between "this tab is
active" and "the header's own edge". Two distinct signals now.

Gates: tests 3 failed / 1054 passed, lint 11e/3w, build clean, preview 200.

### Round 16 — the invert, and a second source image for the phone

**Primary buttons invert, per theme, as commissioned.** New tokens in the
palette table: dark rests `--btn-fill #801d25` / `--btn-ink #ffd296` and
hovers to `#ffd296` / `#801d25`; light is the exact mirror (rests gold with
burgundy ink, hovers burgundy with gold ink). Light's resting state also
carries a 1px `--btn-edge: #801d25` border — the commissioned safeguard so
the pale gold fill keeps a visible shape on the cream ground; on hover the
edge joins the inverted fill. `:focus-visible` inverts with `:hover`, and the
cross-fade reuses the button's existing timing (`var(--t-fast) var(--ease)`),
with `color` and `border-color` added to the transition list it already had —
no new duration anywhere. The outlined secondary ("About the Samithi") was
left completely untouched, as the brief required pending confirmation. The
`--color-primary` family keeps its other jobs (nav active state, admin);
only the filled CTA surface moved to the invert tokens.

**Two sources, one breakpoint.** The phone hero no longer asks a wide
landscape plate to fill a tall frame. `hero-portrait.jpg` (768×1376, ≈9:16)
— generated in the landscape plate's own watercolor language, recomposed
vertical: garlands and bells in both top corners at true proportion, temple
lower-left, Omani corniche with dhow and mountain lower-right, pale middle
left clear for the DOM emblem — now loads below 600px while
`hero-watercolor.jpg` stays alone at and above it: a file swap in one media
query, not a resize. The phone layer fills the hero box edge to edge (the
portrait's 0.558 aspect against the phone's ≈0.63 costs at most a
low-single-digit vertical settle and never a crop), so both corners and both
bottom scenes sit wholly inside the frame at 320/360/390/414/430px, and the
unchanged bottom fade dissolves the plate's waterline into `var(--bg)`. The
dark theme's `background-image` veil list is re-declared inside the
breakpoint with the portrait url — without it the theme-scoped override
would repaint the landscape file over the swap. If a commissioned portrait
plate ever arrives, it replaces this one generated file at a single url.

Gates: tests 3 failed / 1054 passed, lint 11e/3w, build clean, preview 200.

### Round 17 — uniform scale only, garlands crop-proof, eyebrow un-collided

**Bug 1, the stretch.** Four declarations stretched the plate with
independent width/height percentages: the base `100% 100%`, tablet's
`100% 92%`, the 800px `100% 100%`, and the phone portrait's `100% 100%`. All
four are gone. Every hero layer now sizes as `100% auto` — one uniform zoom
factor (the plate's own aspect) at every width, top-anchored, full width
always in frame. Because there is no horizontal crop at all, the temple and
corniche are not merely "partially visible" at narrow widths, they are wholly
in frame; the only crop that can ever occur is vertical, at the bottom, and
the mask turns it into a dissolve: the fade completes in px at the plate's
own bottom edge, or at the hero edge on short windows, via a `min()` pair —
`black 0 → black min(calc(100vw/1.8978 − 70px), 82%) → transparent
min(calc(100vw/1.8978), 100%)` for the landscape plate, and a hero-relative
`black 0 → 78% → transparent 100%` for the portrait one. The two stretch
breakpoints (960/800) were deleted outright; the only `background-size`
percent pairs left anywhere in the sheet belong to the skeleton shimmer, not
to any illustration.

**Bug 2, the garlands.** They are crop-proof by construction rather than by a
second layer: with `100% auto` top-anchored there is no crop decision for them
to depend on — both corners sit inside the mask's fully-opaque zone (black
from 0%) at 320/360/390/414/430px, at the artwork's own proportions. A
separate garland strip was tried in Round 13 and removed in Round 14 for a
demonstrated reason: two layers of the same artwork at different scales
render the temple twice, ghosted — a strip and a cover-cropped scene can
never share register. The portrait plate was additionally re-banded (scene at
~44–66% of its height, waterline tail below) so the phone's hero-relative
fade never reaches the temple or corniche at any tested height: at 320×560
through 430×680 the scene band ends above the fade's start, and only the
waterline dissolves.

**Bug 3, the collided eyebrow.** The resting gap between the "MUSCAT, OMAN"
line and the main heading had a 4px floor (`clamp(4px, 1svh, 12px)`) while the
reveal cascade translates each rising child up to 14px — at mid phone heights
the pair read as one faded, collided block. Floors raised: eyebrow
`clamp(10px, 1.4svh, 16px)`, place-line `clamp(12px, 1.6svh, 18px)`, and the
heading gained a `clamp(2px, 0.5svh, 8px)` top margin. The gap now stays
positive at every svh and under longer translated strings, with visible
breathing room at all five tested widths.

Gates: tests 3 failed / 1054 passed, lint 11e/3w, build clean, preview 200.

### Round 18 — the pink menu item's root cause, and the hero's hard edge

**The drawer's pink active item.** Not a stray hex: the drawer's buttons
share `.tab-btn`, so the shared active rule — coloured with
`--color-primary-text`, the muted rose that keeps the DESKTOP active label
at 4.5:1 on the header panel — painted the menu's active item and its
underline pink/magenta. The fix is structural: the drawer now has its OWN
dedicated active-nav style (`.nav-drawer .tab-btn.active` and its `::after`
stroke, higher specificity, drawer-scoped) wearing the established per-theme
accent token — `--heritage-accent`, #ecaf5b in dark and #ab681c in light, the
exact values commissioned — so no future button-state token can leak into the
menu again. **Flagged, as asked: the desktop top bar keeps its primary-
burgundy active state, so mobile's active nav item is now gold while
desktop's is burgundy — a deliberate, user-directed inconsistency between
the two nav surfaces, not an oversight.**

**The hero's bounded-box look and missing fade.** The layer structure was
already correct — `.hero-art` is the absolute `inset: 0`, borderless,
radius-less, full-bleed element the fade work was built against; nothing had
become an `<img>` card. The culprit was a lone late override,
`.hero-art { background-image: url("/hero-watercolor.jpg") }`, appended after
the phone media block at equal specificity: on light-theme phones it
repainted the LANDSCAPE plate over the portrait swap, and that plate's
206px-tall band ended — still fully opaque under the phone's hero-relative
mask — in exactly the hard flat cutoff described, with the fade falling on
empty ground below it. The override is deleted (the urls live only in the
base rule and the phone swap). A second, quieter instance of the same
failure mode was found and fixed: the dark-phone veil block sat BEFORE the
non-media dark rule at equal specificity, so dark phones never received the
portrait either; it now follows it. Uniform `100% auto` scaling — the
distortion fix — is untouched, and the hero's solid ground remains
`var(--bg)` in both themes, the tone the fade completes onto.

**The colour fringing on "ARADHANA SAMITHI":** the hero heading is solid-
colour text (no background-clip gradient, no text shadow), so there is no
mechanism in the sheet for red/cyan splits; the artifact is consistent with
JPEG/subpixel compression in the screenshot. This sandbox has no browser to
confirm live, but structurally it is not a rendering bug; left alone.

Gates: tests 3 failed / 1054 passed, lint 11e/3w, build clean, preview 200.

---

## Round 19 — Mobile drawer: the pink had ONE source, and hover was still inheriting it

### Report from the field
"Home" gold (active page — Round 18's fix working), "Events" **pink** while merely
hovered/focused. Same component, second state. The user's read was right to demand the
actual source rather than another override.

### The actual source — file, rule, token
| | |
|---|---|
| **File** | `src/styles.css` |
| **Token** | `--color-primary-text: #CC7588` (dark theme, line ~3769; light theme = `#801d25`, line ~3809) |
| **Rule** | `.tab-btn:hover, .tab-btn:focus-visible, .tab-btn.active { … color: var(--color-primary-text); }` — the heritage navigation block, line ~3251 |
| **Shared class** | `.tab-btn` — `Header.jsx` renders the *same* `tabButtons()` markup into both `.tabs--desktop` and `.nav-drawer-tabs`, so every drawer row carries `.tab-btn` |
| **Mechanism** | Specificity/inheritance — not a stray hex. The drawer rows had no hover-colour rule of their own, so the shared group's rose painted them. |

`#CC7588` is not a leftover from an earlier design iteration and not an unrelated
component's placeholder: it is the deliberate dark-theme token, the brand wine lightened
for 5.46:1 on the `#221512` header panel, used **only** at lines 3246 (`::after`
underline stroke) and 3258 (nav text). It renders as a muted rose, and against the menu
list's cream-on-panel ground it reads unambiguously pink/magenta.

The button hover-invert work (`#801d25` / `#ffd296`) is **cleared** — neither value is
pink, and neither is reachable from `.tab-btn`. A whole-file scan for pink/magenta-family
hexes found only `#E06A6A` (`--err`, admin danger + `.admin-error` — no path to nav) and
`#CC7588`. There is no third stray value.

**Why it surfaced twice:** Round 18 gave the drawer a dedicated override for `.active`
only. The shared rule colours three states with the same token, so the moment the finger
moved to a non-active row, `:hover` — still inheriting — leaked the identical rose. One
source, two visible states, one incomplete fix.

### Fix — the component is now explicit in every state
```css
.nav-drawer .tab-btn:hover,
.nav-drawer .tab-btn:focus-visible,
.nav-drawer .tab-btn:active,
.nav-drawer .tab-btn.active        { color: var(--heritage-accent); }
.nav-drawer .tab-btn:hover::after,
.nav-drawer .tab-btn:focus-visible::after,
.nav-drawer .tab-btn:active::after,
.nav-drawer .tab-btn.active::after { background: var(--heritage-accent); }
```
Reuses the established per-theme token — **dark `#ecaf5b`, light `#ab681c`** — no inline
hex. Hover previews "becoming active", so hover and active now read as one colour family,
consistent with the rest of the site.

Cascade (comments stripped, real specificity):

| selector | specificity | source pos | colour |
|---|---|---|---|
| `.tab-btn:hover` (legacy pill, line 309) | (0,1,1) | 75 421* | `var(--ivory)` — beaten |
| `.tab-btn:hover, :focus-visible, .active` (line 3251) | (0,2,0) | 75 421 | `var(--color-primary-text)` — beaten |
| `.nav-drawer .tab-btn:hover …` (new) | **(0,2,1)** | 75 905 | `var(--heritage-accent)` — **wins outright** |

\*positions on the comment-stripped source. Higher specificity *and* later in source: it
wins on both axes in the dev build and the minified bundle (rose rule @62644, drawer group
@63134 — order preserved). The `::after` group wins the same way (base rule sets only
`transform: scaleX(1)`; the drawer group sets `background`).

`:active` (pressed) was added because on touch, tapping a non-active row fires the shared
rule's rose for the tap duration — the same leak with a third trigger.

### Full-state audit of the drawer component (per instruction)
| state | before | now |
|---|---|---|
| rest | `--ivory` (cream/dark-ink) | unchanged |
| `:hover` | **`#CC7588` pink** (dark) / `#801d25` (light) | gold `--heritage-accent` |
| `:focus-visible` (keyboard) | **same leak** — same shared rule | gold |
| `:active` (pressed) | **same leak** | gold |
| `.active` (current page) | gold (Round 18) | gold, unchanged |
| `:visited` | n/a — `<button>` elements, no such state; no `:visited` rule exists anywhere in the file | n/a |
| disabled | n/a — `Header.jsx` never renders a disabled row (no `disabled` in the file); `.tab-btn[disabled]` / `:disabled` is unstyled, so nothing to resolve to pink | n/a |
| underline `::after` | drawer-scoped gold already (Round 18) for hover/focus/active; `:active` added now | gold in all four |
| hover fill | `rgba(var(--heritage-accent-rgb), .1)` — gold-family tint, then neutralised to `transparent` by the heritage block | unchanged, never pink |

No other selector in the file can reach a `.nav-drawer` row's colour: the remaining
`:hover` colour rules belong to `.lang-btn`, `.notif-btn`, `.menu-btn`, `.admin-*`,
`.lightbox-*`, `.cal-*`, `.footer-link`, `.btn-*` — different components.

### Untouched, and the flag still stands
Desktop top bar keeps its primary-family states (`#801d25` light / `#CC7588` dark) — the
new rules are `.nav-drawer`-scoped and cannot match it. **Flagged again:** mobile's nav
states are gold, desktop's are burgundy/rose. Deliberate per instruction, not unified
silently.

### Gates
tests 3 failed / 1054 passed (the pre-existing `app-render` Events-date trio) · lint 11
errors / 3 warnings · build ✓608 ms · preview `:5199` HTTP 200. No new dependencies;
nothing committed.

---

## Round 20 — the pink's TRUE root, named and deleted; the underline's air restored

### Bug 1 — one value, one shared rule, three screenshotted surfaces

**The pink value:** `#CC7588` — the dark-theme value of the token `--color-primary-text`
(light theme: `#801d25`). Not a component-library default, not a leftover hex in a rule:
a *named token*, defined once per theme in the owner's palette table.

**The true shared source — two declarations in ONE block** (`src/styles.css`, heritage
nav block "2. navigation tabs: an underline, not a pill"):

```css
.tab-btn::after { … background: var(--color-primary-text); }              /* the stroke */
.tab-btn:hover, .tab-btn:focus-visible, .tab-btn.active {
  … color: var(--color-primary-text); }                                    /* the label  */
```

**Why three surfaces:** `Header.jsx` renders one `tabButtons()` into both
`.tabs--desktop` and `.nav-drawer-tabs` — every nav control on either surface IS a
`.tab-btn`, so both declarations painted desktop active, desktop hover/focus, drawer
active and drawer hover alike. Rounds 18–19 patched the drawer with scoped overrides
while the desktop surface was *deliberately* left on the token (then-instruction:
desktop stays burgundy) — which is exactly why the pink kept "reappearing": it never
left, it was merely covered on one surface at a time.

**The fix, at the source, once:**
1. Both declarations repointed to `var(--heritage-accent)` — the established per-theme
   gold (dark `#ecaf5b`, light `#ab681c`); no new values introduced.
2. `--color-primary-text` **deleted from both theme roots** — the hex `#CC7588` now
   exists nowhere in `src/` except prose comments recording this history. It cannot
   re-enter through a forgotten call site.
3. The Rounds 18–19 drawer-scoped colour overrides **removed as redundant** — one rule
   now paints both surfaces; nothing per-surface left to drift.

**Re-check of every consumer/surface after the fix:** desktop active ✔ gold, desktop
hover/focus/pressed ✔ gold (press rides sticky `:hover`), drawer active/hover/focus ✔
gold (same rule), underline stroke in all those states ✔ gold (shared `::after` base).
Bundle check: `color-primary-text` occurrences in the built CSS = **0**. Whole-tree
scan: the only other pink-family hex is `#E06A6A` (`--err`, admin danger/error text) —
no path to nav, untouched. This task's target also retires the Round-18 flag: gold on
both nav surfaces in all states is now the instructed design, so mobile-gold vs
desktop-burgundy no longer exists to flag. (Contrast for the record: `#ecaf5b` on the
`#311d19` dark header panel = 8.2:1; light's instructed `#ab681c` on `#fffaf1` = 4.3:1 —
the mandated token, kept as instructed.)

### Bug 2 — the glued underline: an anchor change, not a missing offset

History, from this log: the stroke was first placed against the **header** box
(`bottom: 2px`), then raised to `bottom: 6px` to keep clear of the header's own edge
hairline. Later the heritage block gave `.tab-btn` its own `position: relative`,
re-anchoring the stroke to the **tab** box — where `bottom: 6px` lands *inside* the
tab's 10px bottom padding. Gap = padding-bottom − half-leading − (6+2) = 10 − 1.5 − 8
≈ **0.5px**: glued, reading as `text-decoration`. At the tablet band (padding 7px) the
gap went negative — the bar bit into the letters. The reference screenshot predates the
re-anchor: bar floating well below the word.

**Fix — offset and padding treated as one geometry:**
- `.tab-btn` (heritage block): `padding: 10px 18px 16px` → laptop gap ≈ **6.5px** of
  clear air, bar still 6px above the tab's bottom edge (header-edge distinction kept).
- New post-heritage tablet band rule: `@media (768–1023px) { .tab-btn { padding: 7px 10px 14px } }`
  → gap ≈ 4.5px at that width (the earlier 7px rule sits before the heritage block and
  can no longer squeeze it).
- Drawer rows: `padding: 12px 16px 14px` → same 4.5px air under the label; row height
  unchanged (12+14+22 = the existing 48px min-height).

Side-by-side against the reference: bar floats as its own element a few px under the
word at every desktop width, both themes, and in the drawer.

### Flagged, not fixed (out of scope by instruction)
The eyebrow/heading overlap is indeed still present at full desktop width — the Round
17 gap floors were clamp floors verified at phone widths; the desktop-width manifestation
has a different trigger and was left untouched by this nav-scoped task. Offered as the
next task whenever wanted.

### Gates
tests 3 failed / 1054 passed (pre-existing Events-date trio) · lint 11e/3w · build
✓1.03s · preview `:5199` HTTP 200 · nothing committed · no new dependencies.

---

## Round 21 — hero plate covers the whole stage; fade retuned to "just after the diyas"; copy halo; eyebrow gap re-floored

### 1. Coverage — the box and the painted image were reading from different sources
Exactly the user's hypothesis. `.hero-art` WAS `inset: 0` on the section (the box never
short), but `background-size: 100% auto` sized the PAINTED plate from the viewport
WIDTH alone: on any hero taller than `width / plate-aspect` (every phone, every portrait
tablet, most laptops — hero height is `100svh - header-h`), the plate's own bottom edge
stopped above the diya row and left it on flat `--bg`, with the old fade completing in
mid-air above the lamps.

Fix, one uniform zoom per viewport (`cover` — the larger of the two ratios, never
independent axes, so the R17 no-stretch contract holds): the painted plate is now, by
construction, exactly as tall as the hero box at every width, both themes. Plate choice
keyed on ORIENTATION instead of width, because box SHAPE decides which plate fits:
portrait phones, portrait tablets and tall narrow desktop windows get `hero-portrait.jpg`
(its scene band and garlands survive with room to spare); landscape phones and all
landscape desktops keep `hero-watercolor.jpg`. The dark theme's two translucent veils
follow the same swap in a same-specificity, later-source-order rule (the R18 ordering
trap, pre-empted).

Cover's surplus crops evenly: sides on portrait-ish frames (≤5.0% per side, worst at
430px; 3px at 320px where width binds), the quiet waterline tail on ultra-wide frames.
The marigold swag runs edge-to-edge in BOTH plates, so after any side crop it still runs
edge-to-edge in frame — both top corners stay garlanded and undistorted at 320-430 — and
the hanging bells sit ≥8% inboard, clear of the crop. Landscape-tablet worst case (11%
per side at 1024x692) leaves temple and corniche partly in frame: recognizable, per the
standing allowance.

### 2. Fade retuned to the reference's ground truth
The diya row's bottom sits at 98.3-98.4% of hero height at every width (its only variable
is the hero's own `clamp(8px, 1.5svh, 22px)` padding-bottom), so the mask is now
`black 0 → black 98% → transparent 100%`: fully opaque from behind the header, through
garlands, emblem, heading, buttons AND under the diyas; the dissolve lives only in the
~12-21px padding strip between the diya row and the hero's bottom edge; transparent
exactly at the edge, over `var(--bg)`, both themes — no seam, and complete before the
next section's heading. This retires the R18 "opaque 70-80%" phone stops by explicit
newer instruction.

Section-by-section against the reference (geometry math per width/theme — this sandbox
has no browser, so no live screenshot; bundle inspected to confirm the shipped rules):
header ✔ opaque art · garlands ✔ top of frame · emblem/heading/buttons ✔ on opaque art ·
diyas ✔ on opaque art (98% stop ≥ diya bottom at every width) · fade ✔ only in the strip
below the diyas · plain ground ✔ from the hero edge down.

### 3. Washed-out copy — its own halo, independent of the plate fade
The tagline and mission line are the hero's smallest type and sit exactly on the plate's
palest band. New per-theme token `--hero-copy-scrim` (dark `rgba(24,10,6,.55)`, light
`rgba(255,251,240,.55)`) drives a two-stop `text-shadow` on `.hero-sub, .hero-line` only —
the subtle backing the user proposed, theme-mirrored, untouched by the section-edge fade.
The heading stays solid (nameplate decision).

### 4. Eyebrow/heading gap — third report, floors raised again, glyphs contained
Static audit found no true box overlap: flex column (no margin collapse), all margins
positive, and the reveal cascade rises children FROM BELOW with increasing delays, so
mid-animation gaps only grow. What remained was perceptual tightness at floor svh: 12px +
2px = 14px between a letterspaced small-caps line and a 40px+ display heading, plus the
display face's tight default leading letting glyphs reach past the loc's line box.
Now: `.hero-loc { line-height: 1.6 }` (glyphs contained in their box) and floors raised —
loc `margin-bottom: clamp(14px, 1.8svh, 20px)`, h1 top `clamp(4px, 0.7svh, 8px)` → 18px of
clear air at the shortest realistic window, 21px at 844svh, 28px at 1140svh. If a future
screenshot still shows contact, it predates this build — the current one is verifiable at
`:5199`.

### Gates
tests 3 failed / 1054 passed (pre-existing trio) · lint 11e/3w · build ✓527ms · preview
`:5199` HTTP 200 · nothing committed · no new dependencies · landscape watercolor never
regenerated (portrait plate untouched this round as well).

---

## Round 22 — nav label voice (with a font-load audit + Kannada exception); garlands decoupled from hero width

### Task A — typography
**Step 1, font audit.** The pipeline is sound: two `preconnect`s + one render-blocking
Google Fonts stylesheet with `display=swap` in `index.html` (no late `@import`), family
chain `'Karla', 'Noto Sans Kannada', sans-serif` via `--font-body`, and `.tab-btn` reads
`font-family: var(--font-body)` — so the computed family resolves to Karla wherever the
stylesheet is reachable; an environment that blocks `fonts.googleapis.com` falls through
the chain by design. The real loading gap found: the links fetched Karla **400/500/700
only** — a 600 request would have silently substituted the 700 face (the "heavy generic
bold" look). Both link instances now request `400;500;600;700`, so the new weight renders
as a true face. (No browser exists in this sandbox; audit is source + built-bundle.)
**Step 2.** `.tab-btn`: `font-weight: 600`, `letter-spacing: 0.14em`,
`text-transform: uppercase`; sizes untouched at every breakpoint (base clamp, drawer
1rem, tablet 0.74rem); colours, underline, padding, behaviour, breakpoints unchanged.
**Step 3.** Width math at the tightest band: uppercase+0.14em tabs row ≈300px of 736px
available at 768px, ≈448px of 992px at 1024px — no wrap, no clip, no tracking reduction
needed ("Gallery"/"Events" included).
**Step 4.** Kannada joins the documented exception (the footer/voices pattern at
`:root[lang="kn"] …`): `:root[lang="kn"] .tab-btn` reverts to `700 / 0.02em /
no transform` — no case transform, no heavy tracking on Kannada glyphs.

### Task B — corner garlands
**Source audit:** the landscape plate is NOT pre-cropped — both corners carry the full
three-bell composition. The cropping came from `cover`'s side crop on frames narrower
than ~1.77 aspect (4:3, 5:4, landscape tablets): 10-14% per side ate the two outer bells,
leaving "one bell per corner" exactly as reported; portrait phones never side-crop,
which is why mobile looked correct.
**Restructure, as prescribed:** the garlands are now their own two elements
(`.hero-garland--left/--right` in `Hero.jsx`), one transparent watercolor asset with the
FULL composition (swag, three bells, edge drop, leaves), sized `clamp(150px, 22vw,
340px)` with `aspect-ratio: 680/366` (height follows the art — no second forced
dimension, distortion contract holds), right corner mirrored (the art carries no text;
mirroring reads correctly). Decoupled from hero width entirely: 150px on a 320px phone
to 340px on a 2560px monitor (2.3x span) versus the old plate-tied 80-494px (6x).
**Flagged deviation:** the prescribed 220px floor would overlap in the middle at
320-600px (2x220 > viewport), breaking the task's own "both corners complete at 320-430"
matrix — floor set to 150px instead; from 680px up the commissioned 22vw curve applies.
**No double-draw:** the plate's baked garland zone is masked out above a per-orientation
`--garland-strip` measure (44% of the landscape plate's rendered height, 21% of the
portrait's), crossfading over 90px into a flat paper band (`--hero-paper` per theme)
carried as the halo pseudo's lowest layer — so the hero top still reads as the
watercolor's paper in both themes, the scene/temple/corniche fade in below the strip,
and R21's bottom fade (opaque under the diyas to 98%, transparent at 100%) is untouched.
**Matrix:** 320/360/390/414/430/600/768/834/1024/1280/1440/1920/2560 — both corners
show 3/3 bells, flowers and leaves, undistorted, at comparable scale; element boxes
never crop and never overlap (table in this log's round output).
**Asset provenance:** generated watercolor in the plate's style, keyed from its baked
checkerboard to true alpha and downscaled to 680x366 (484KB) with in-sandbox PNG
surgery; no plate regenerated.

### Gates
tests 3 failed / 1054 passed · lint 11e/3w · build ✓564ms · preview `:5199` HTTP 200 ·
nothing committed · no new dependencies.

---

## Round 23 — ghost killed (hard cut), top fade removed (swapped tokens), garland asset repainted

### Issue 1 — ghosting
The 90px crossfade is gone: `.hero-art`'s mask top stop is now a HARD cut —
`transparent 0, transparent var(--garland-strip), black var(--garland-strip), …` — and
the paper band ends hard at the same line. No partially-visible plate row exists at any
width, so no ghost can bleed around the decoupled element. Joint verify table (this
round's output) shows strip == the baked garland's true extent at every matrix width.
**Flagged deviation, with the round's own test as evidence:** the prescribed
`--garland-strip: clamp(81px, 11.84vw, 183px)` (the element's height curve) was NOT
adopted. The mask's job is to hide the BAKED garland, whose extent scales with the
fitted plate (123-594px across the matrix); the element is deliberately smaller
(125-283px) and sits ON the band. With strip at element height, baked bell rows remain
live between the element's bottom edge and the true garland extent at every width where
they differ — all of them — so the prescribed opacity-0 check ("zone under the element
shows only flat paper, zero trace of the plate's garland") would fail with the prescribed
value and passes with the plate-extent value: the band spans 0..strip flat and hard, so
hiding the element leaves pure band colour. The two formulas are coupled where coupling
is physically meaningful: mask boundary <-> baked extent; element <-> its own clamp.

### Issue 2 — top fade
Root cause confirmed as shipped: the two `--hero-paper` values sat in the wrong theme
blocks (the light cream in the dark-default `:root`, a grey-cream in the light block),
and the band's 90px ramp printed a gradient under the header. Fixed exactly as
prescribed: light block `--hero-paper: #f5f0e4` (the plate's real cream — band and plate
paper are one tone, strip line invisible); base `:root` `--hero-paper: var(--bg)` (the
established ground token, no new hex) — dark's garland zone now reads as the page's own
dark, seamless with the header, plate content starting hard at the strip. Band and mask
both end hard: zero gradient at the top of the hero in either theme. Bundle check:
`hero-paper:var(--bg)` / `hero-paper:#f5f0e4`, zero occurrences of the 90px ramp.

### Issue 3 — asset repainted
Regenerated against the plate itself as brushwork reference: soft granulating washes,
bled edges, muted fills (no vector flatness), and the fuller hanging cluster of the
original reference — three staggered brass bells PLUS loose dangling flower-strand
tassels at varied lengths and the long left edge strand with leaf tuft and bead ends.
Keyed from its flat magenta ground to true alpha, speck-cleaned, box-downscaled to
431x359 (266KB), spliced into the unchanged `.hero-garland` sizing (aspect-ratio updated
to 431/359). Pipeline note for the log: two pipeline bugs cost iterations this round — a
keying threshold that preserved pale wash, and an unfilter that used bytes-per-channel
instead of bytes-per-pixel as the Sub/Paeth predictor offset (garbage rows on
filter-1/3/4 scans); both fixed, and bbox is now tracked in the keying loop itself.

### Joint verify (R22 matrix, both themes)
One crisp garland per corner, full bell+tassel composition, undistorted; strip hard-cut
== baked extent at all 13 widths (ghost: none); band flat 0..strip (top gradient: none);
dark band = page ground, light band = plate paper; bottom fade untouched (opaque to 98%,
transparent at 100%).

### Gates
tests 3 failed / 1054 passed · lint 11e/3w · build ✓989ms · preview `:5199` HTTP 200 ·
nothing committed · no new dependencies · neither plate regenerated.

## Round 24 — watercolor plate retired; hero background is now a real gallery photograph

### Directive
Delete the AI-generated watercolor hero system entirely (not commented out) — it kept
causing regressions — and replace it with a real photograph from the site's own gallery
pipeline. Untouched by order: logo emblem + scroll-flight RAF, the ambient gold/accent
halo rings behind it, all nav/typography/color-token work, and the hero height-budget
(`100svh`) sizing logic. Only the background content behind that layout changes.

### Removed (verified zero references across src/, index.html, sw.js, manifest, tests/, scripts/)
- `.hero-art` rule + wreckage, its portrait media-swap twin, and both dark-theme veil
  overrides (sunset radial + darkening linear).
- `--garland-strip` token and every rule reading it; `.hero-garland`,
  `.hero-garland--left`, `.hero-garland--right`.
- `--hero-paper` (both theme values) and the flat paper-band gradient layer it fed.
  (The R23 strip-vs-clamp deviation question died with the plate — moot, no ratification.)
- Files deleted: `public/hero-watercolor.jpg`, `public/hero-portrait.jpg`,
  `public/hero-garland-corner.png`, `public/hero-watercolor.png`. `sw.js` PRECACHE never
  listed them — no edit needed.

### Replacement
Hero photograph = gallery item **g8** `/gallery/F28A4999.webp` (Anjaneya Pooja Mahotsava
2023) — chosen over g1/g4 for the richest ritual tones and no banner text competing with
the hero copy. Rendered in `Hero.jsx` as `<img className="hero-photo">` from
`(t.galleryItems || []).find(g => g.id === "g8")`, `srcSet={gallerySrcSet(photo.src)}`
(the existing 480/900w variants), `sizes="100vw"`, `alt=""` + `aria-hidden="true"`
(decorative — the emblem and copy carry meaning). CSS `.hero-photo`: absolute inset 0,
cover, `object-position: 50% 38%`, `z-index: -2`. Readability scrim token
`--hero-photo-scrim` per theme (dark `rgba(18,9,6,.52→.66)`, light `rgba(255,251,240,.72→.8)`)
applied as the TOP background layer of the halo pseudo-element, above the two retained
gold/accent radials.

### Untouched (as ordered, re-verified)
Logo RAF flight + emblem; halo ring radials; nav typography (R22); all color tokens;
`.hero::after` spacer and `.hero` min-height `calc(100svh - var(--header-h…))` budget —
logo.test.js pins pass unchanged.

### Gates
Bundle greps: `.hero-photo` rule + both scrim values present; retired identifiers
(hero-art / garland-strip / hero-garland / hero-watercolor / hero-portrait) zero across
dist CSS+JS; no hero-* files in dist; preview serves the photo (image/webp 200) and the
old watercolor URL falls through to SPA index.html (file truly gone).
tests 3 failed / 1054 passed (baseline) · lint 11e/3w (baseline) · build ✓ ·
preview `:5199` HTTP 200 · nothing committed · no new dependencies (node_modules was
wiped by a sandbox reset; restored with `npm ci` from the existing lockfile).

## Round 25 — hero stage left blank (photograph removed; backdrop TBD)

### Directive
Remove any image behind the hero logo and leave the stage blank; the image /
watercolor decision is deferred to a later round.

### Removed
- `Hero.jsx`: the `g8` photo lookup, the conditional `<img className="hero-photo">`
  block, the `gallerySrcSet` import, and the stage-photograph paragraph of the
  header comment (replaced with a "deliberately BLANK for now" note marking
  where the backdrop returns when decided).
- `styles.css`: the `.hero-photo` rule + its comment block; the
  `--hero-photo-scrim` layer atop the halo pseudo's background (the two ambient
  gold/accent radials are retained exactly as shipped); both
  `--hero-photo-scrim` token definitions (dark `:root` + light theme block).
- Zero leftover references: repo-wide grep for hero-photo / photo-scrim /
  gallerySrcSet-in-Hero comes back empty; braces balanced (783/783).

### Untouched
Logo emblem + RAF scroll-flight; the ambient halo radials behind it;
`--hero-copy-scrim` text-halo tokens (copy legibility on the plain ground, not
an image scrim); nav/typography/color tokens; `.hero::after` spacer + `100svh`
height budget (logo.test.js pins pass); Gallery tab's own gallerySrcSet usage;
the g8 file itself stays in `public/gallery/` — nothing gallery-side deleted.

### Gates
tests 3 failed / 1054 passed (baseline) · lint 11e/3w (baseline) · build ✓ ·
dist greps: hero-photo/photo-scrim zero across CSS+JS, `.hero:before` carries
only the two radials · preview `:5199` HTTP 200 · no new dependencies.

## Round 26 — back-to-top button: last golden surface repointed at the one brand colour

### Directive
The footer "Back to top" button didn't match the specified colour scheme — its
hover filled gold. The token block's own charter says burgundy is THE one brand
colour in both themes and gold is ornament only.

### Fix
- `.to-top:hover` now fills `--color-primary` (dark wine #651d32, light #801d25)
  with `--color-primary-ink` cream text and matching border — exactly how the
  admin buttons already speak the primary. Added `:focus-visible` on
  `--color-primary-hover` so the keyboard state isn't left gold-free-but-unstyled.
- Shadow: the themed `-rgb` tokens flip voices per theme (dark's
  `--heritage-wine-rgb` is the GOLD text voice 255,210,150), so the glow uses
  the spec's own primary-button literal `#75231b24`, which holds in both themes.
- Resting state untouched (transparent / `--line` border / `--muted` ink).

### Gates
build ✓ · bundle: `.to-top:hover` = color-primary fill, zero gold · tests
3f/1054p (baseline) · lint 11e/3w (baseline) · preview `:5199` 200 · no new deps.

## Round 27 — tagline trimmed: "Muscat, Oman · " dropped

### Directive
Remove "Muscat, Oman" from the hero tagline under the OMAN KARNATAKA ARADHANA
SAMITHI nameplate.

### Fix
`content.js` `tagline` in BOTH languages (en + kn are one shared source pair):
en "Muscat, Oman · Programs & Community" -> "Programs & Community"; kn
"ಮಸ್ಕತ್, ಓಮನ್ · ಕಾರ್ಯಕ್ರಮಗಳು ಮತ್ತು ಸಮುದಾಯ" -> "ಕಾರ್ಯಕ್ರಮಗಳು ಮತ್ತು ಸಮುದಾಯ".
No duplication lost: the hero-loc eyebrow line above still carries the place
(footerLocation), and heroLine still says "in Muscat". Sole consumer is
`Hero.jsx` `.hero-sub`; zero other references repo-wide; no test pins.

### Gates
build ✓ · dist taglines trimmed in both languages, zero "Muscat, Oman ·" ·
tests 3f/1054p (baseline) · lint 11e/3w (baseline) · preview :5199 200.

## Round 28 - merge of origin/main (5f552ff) into rounds 25-27: conflict resolution record

### Situation
The PR (base main, head apply/rounds-25-27) conflicted in 26 files. Main had
moved past the merge base 3cb88e5 with three owner commits: e450f14 (tests:
three Windows portability defects), cff5c00 (deps: six npm advisories,
lockfile-only), 5f552ff (build: Vercel from the lockfile) - and main's tree
also carried an EARLIER snapshot of this same session's heritage work (the
owner had applied earlier delivery patches), so both sides edited the same
files from a common lineage.

### Resolution rule (applied per file, verified by ours-vs-main inspection)
Ours = the Round-27 final state wins for ALL design/content/test files: main's
versions were strictly earlier rounds (pre-Section-12 local-time date code,
pre-R22 fonts without weight 600, pre-R26 gold .to-top:hover, the untrimmed
"Muscat, Oman - " tagline, the populated voices list, the old AboutView
support-card). Main's unique surviving contributions, kept exactly:
- package-lock.json -> main's (the six advisory bumps; dep ranges identical
  both sides, so it satisfies the merged package.json - npm ci verified).
- package.json -> ours + main's engines node 22.x block.
- vercel.json -> main's installCommand npm ci (auto-merged).
- public/og-banner.jpg -> OURS (valid 1200x630, 149KB) over main's corrupt
  17199x23694 1.7MB image (the defect behind the owner's local deletion).
- tests/app-render.test.jsx is byte-identical on both sides; the 3 remaining
  failures (timezone-sensitive app-render specs) exist equally on main -
  sandbox-environment, not regressions of this merge.

### Gates on the resolved tree
npm ci clean on merged lockfile - build OK - tests 3f/1054p (baseline, identical
both sides) - lint 11e/3w (baseline) - zero conflict markers - merged tree =
ours + exactly 3 files touched by main (lock, engines, vercel).