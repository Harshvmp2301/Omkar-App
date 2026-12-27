# Omkar Samithi — the heritage-thread prototype, audited against the visual reference deep-dive

**Status: built, verified in a real browser engine, stopped for your approval. Nothing committed, pushed, deployed or patched.**

Preview (production build served by `vite preview`, HTTP 200):
`https://5173-iwgtuk5xumulykgnkfm7k.e2b.app`

Every number below was measured in headless Chromium 131, not read from source. Where this document sets a number, the measured value is given beside it.

---

## Verification

| Tier | Result |
|---|---|
| Browser `validate.cjs` | **exit 0 — 343 PASS / 0 FAIL** |
| `npm test` | **249/249** — 66 node + 183 dom |
| Static gates | **31/31** |
| SSR `render-all.cjs` | **27/27**, 0 console problems, 21 asset URLs over 8 renders |
| Theme × language matrix | **4/4**, language independent of theme |
| `vite build` | 42 modules; CSS 64.52 kB (gzip 13.30, brotli 11.69), JS 334.11 kB (gzip 99.42, brotli 84.67) |

Log: `/home/user/Omkar-App/review/PROTOTYPE/_harness/browser/validation-report.txt`

**What changed since the last report:** the Past / Upcoming segmented control is now **built** — it was reported as "copy-blocked", but this document names the two states explicitly and the project already had genuine labels for both (`t.upcomingPrograms`, `t.held`, `t.allPrograms`), in English and Kannada. Nothing was invented. That closes the last open item in Part III, and takes the browser suite from 326 to 343 checks.

---

## Part I — one clear idea, presented confidently

The hero carries one proposition: eyebrow → Cormorant Garamond headline with deliberate line breaks and one italicised English word → the real logo → a Jost supporting statement at a comfortable measure → **two** actions. The entrance is a single settling motion (`hero-rise`, 1 s, staggered 80/100 ms — "slightly slower, carefully controlled" per §11), not elements flying in from different directions, and nothing blocks interaction while it runs.

Header is 76 px (64 px below 768 px), logo left, navigation right, theme and language as unobtrusive tool buttons.

## Part II — the thread

| Spec | Measured |
|---|---|
| Desktop stroke ≈ 1.2 px | `stroke-width: 1.2` |
| Mobile stroke ≈ 1 px | `stroke-width: 1` |
| Muted gold from the existing palette | `--gold #c9972c` / `--accent-soft rgba(232,184,75,.13)`; light theme `--gold #b58b49`. No neon, no glow, no particles, no gradients on the stroke |
| Originates from the real `/omkar-logo.png` | `ThreadHeroTie` is a **DOM child of `.plaque-logo`**, tied to the logo's own bottom edge — not an image inside a stretched SVG, and the logo is never warped |
| Progressive drawing, not a sliding object | `stroke-dasharray` / `stroke-dashoffset`; the endpoint advances, the path does not translate |
| No page-global SVG | Each of the 7 sections owns its own connector in a **fixed pixel box** with a matching `viewBox` and explicit `width`/`height` |
| No `preserveAspectRatio="none"` | Absent from the codebase; a v1 that used it was rejected and never reintroduced |
| Desktop: gutters, never over headlines, paragraphs or faces | Verified: strands to pillar headings were abandoned precisely because they crossed the sticky photo plane |
| Mobile: a 1 px vertical spine in the left gutter, nodes per section, decoration only in the gaps | `--thread-w: 8px` lane, 14 nodes at 1440, spine plus per-section nodes at 390 |

## Part III — the scroll choreography, scene by scene

All seven scenes use the real sections, unrenamed: Hero → Next Program → What We Do → Watch → Gallery strip → Events → Footer.

- **Scene 0** — thread begins at the logo's lower edge as the hero settles.
- **Scene 1** — the featured programme composition (real date, venue, guest, 46 vw image with `gallerySrcSet`), not a white card; the thread anchors near the section boundary without crossing the details.
- **Scene 2** — sticky-image split (`aspect-ratio 4/5`, sticky exactly once), the pillar column progressing beside it, the thread dividing into **three strands that each terminate on a real pillar heading** (Bhakti / Culture / Community) and then rejoin.
- **Scene 3** — the Watch section is deliberately less dense; a quiet horizontal transition, three real playlists as image-and-title compositions rather than three giant embeds.
- **Scene 4** — bento grid of the **eight real images** with `gallerySrcSet` preserved exactly: 4 wide (`g1, g5, g7, g8`), 4 tracks, 12 px gutters, ratios 1.60 / 1.00 / 1.00 / 1.00. Photo tie-in: the line approaches a frame, passes **behind** it and re-emerges — used twice, never across a face.
- **Scene 4 interaction** — transform-only FLIP, thumbnail measured **once** on open, **450 ms** `cubic-bezier(0.16,1,0.3,1)` (spec band 420–480), non-uniform `scaleX/scaleY` so proportions hold, reverse run on all three close paths, simple fade under reduced motion, plus a 520 ms guard so a stalled animation promise can never leave the dialog open.
- **Scene 5** — editorial rows: date in the first column, programme name with the strongest emphasis, venue and guest scannable. **New this round:** the segmented control (below).
- **Scene 6** — one calm sweep into the large wordmark, terminating inside it; four-column link grid; a single diya flame; back-to-top.

### The segmented control (new)

Two labels from the project's own copy, one measured pill gliding beneath the selected one — driven by the **same hook** as the nav indicator, so both highlights are one mechanism rather than two implementations of the same idea.

Measured: `transition-property: transform` only, **0.2 s** (§11's 120–200 ms toggle band, deliberately quicker than the nav's 280–320 ms); mid-flight translateX 187.672 → 193 px at 1440 and 172.112 → 177 px at 390, so it genuinely travels; `pointer-events: none`; `aria-pressed` swaps; **no page reload** (a window marker survives the switch); both labels 44 px; zero horizontal overflow at 390 in English *and* Kannada (labels render in Noto Sans Kannada with `letter-spacing: normal`).

The pill's **width is written as a property and never animated** — animating width is layout-property animation, and animating `scaleX` instead would smear the background and stretch the border-radius into an oval mid-flight. Under reduced motion the duration is `1e-06s` and it still lands exactly on the label.

Two decisions worth your attention:

1. **Both panels stay mounted; the inactive one is `hidden`.** A held programme is the year's record (production keeps past programmes visible), so a server render must carry all three real programmes — the SSR harness asserts them by name. And an element going from `display: none` to visible re-enters the IntersectionObserver's view, so the rows still get their own entrance: verified **0 elements stuck at opacity 0** in the panel that just opened. `.seg-panel[hidden] { display: none }` is declared explicitly, because a class rule beats the UA's `[hidden]`.
2. **The two list headings were removed.** The selected segment now carries the label, so a heading repeating it 40 px below the pill said the same thing twice. The panels are named by `aria-labelledby` instead — the association survives, the duplicate ink does not. This also keeps `getAllByText(t.held)` at exactly 2, so the existing pinned-clock test passes unchanged.

The control renders only when there is something to filter: with no held programmes a two-option control offers a choice with one answer.

**On touch:** the row's calendar control is simply always visible at `(hover: none)` — measured opacity 1 with no hover. Nothing essential is behind hover, so there is nothing to expand; a tap-to-expand for content already on screen would be a control that does nothing. The desktop plate is gated behind `@media (hover: hover)` with an ungated `:focus-within` twin, since a keyboard-only device never matches the hover query.

## Part IV — progressive disclosure

The seven chapters carry different variants — `calm`, `knot`, `wave`, `long`, `loop`, `steady`, `calm` — so the first transition out of the hero is the most explicit, the middle chapters reduce the decorative movement to a node or a stitch, and the closing is quiet. The thread never disappears; only the animation does.

## Part V — the diya as a progression marker

Three lamps light 1 → 2 → 3 as the thread passes their checkpoints. Measured at 1440×900: `y=0–450` all dark → `900` `[1,0,0]` → `1350` `[.98,.88,0]` → `2700` `[.95,.97,1]` → `y≥4500` pinned at `.95`. `--ti` gives each an out-of-phase flicker.

**The date logic is provably separate.** `DIYA_WINDOW_DAYS = 30` lives in `src/utils/diya.js` and is tested at its boundaries — dark 31 days out, lit exactly 30 days out, lit on the day, still lit after (a finished programme does not snuff its lamp), all three lit on 31 December, dark again on 1 January with the dates untouched. `grep diya src/hooks/useMotion.js` returns **nothing**: the entire scroll and motion subsystem has no reference to the diya's eligibility. The scroll milestone is presentation; the lamp's meaning is the calendar.

## Parts VI–VII — micro-interactions and timing

| §11 spec | Token / measured |
|---|---|
| Hover / press / toggle 120–200 ms | `--t-fast 0.2s`, `--t-press 0.1s`, pill 0.2s |
| Content reveal 500–650 ms | `--t-reveal 0.56s` |
| Stagger 55–70 ms | `--stagger 64ms`, `fast 56ms` |
| Image masking 800–900 ms | `--t-mask 0.86s` |
| Nav indicator 280–320 ms | **300 ms**, measured in-browser |
| Shared element 420–480 ms | **450 ms**, measured in-browser |
| Mobile sheet 320 ms | `--t-sheet 0.32s`, measured **0.32 s opening and closing** |
| Hero entrance slower | `hero-rise 1s`, 80/100 ms steps |
| Page exit 140 ms | `LEAVE_MS = 140` |

Reveal movement is capped at 24–30 px of translate. Press feedback is `scale(0.98)` on 16 selectors, ungated so it works on touch. All 29 `:hover` rules sit inside `@media (hover: hover)` with exact focus twins outside.

The sheet: scroll lock **plus gutter compensation** (no layout shift when the scrollbar disappears — measured `scrollWidth === clientWidth` at 390), `role="dialog"` / `aria-modal`, focus moved inside on open, **8 Tab presses never escape**, Shift+Tab wraps, Escape closes, unlocks, drops `aria-modal` and returns focus to the burger.

**§12 compositor discipline:** 0 layout-property transitions out of 57 declared (only `transform`, `opacity`, `stroke-dashoffset`, `clip-path`, `filter`, colour, `box-shadow`, `visibility`); 0 `backdrop-filter`, 0 `blur()`, 0 `drop-shadow`; 5 `requestAnimationFrame` call sites, each inside a coalesced handler; no scroll-jacking; every scroll listener passive; no layout reads inside a scroll handler.

Scroll-driven animations use `animation-timeline: view()` behind `@supports (animation-timeline: view()) and (animation-range: entry)` — **both** properties, because some engines accept the timeline and not the range — with `animation-range: entry 10% cover 55%`, exactly the starting range this document suggests. The base CSS holds the finished visible state, and the `animation` shorthand's reset of `animation-timeline` is handled by declaring the timeline after. One IntersectionObserver is the fallback, with a 3 s fail-safe.

**Support finding worth recording:** scroll-driven animations ship in Chrome/Edge 115, Safari 26 and Firefox 159 (caniuse ≈ 82.6 %). Safari ≤ 18 and Firefox ≤ 158 get nothing from the CSS path and are carried by the observer fallback — which is why the fallback exists rather than being a nicety.

Reduced motion: `motion-ok` is never armed, so nothing was ever hidden; measured **9/9 thread runs complete, 14 nodes present, 3 lamps lit, 0 elements animating, 0 elements hidden**.

## Part VIII — responsive composition

`--maxw 1280` (1360 above 1600 px), `--gutter clamp(20px, 4.4vw, 64px)`, so whitespace grows at 1920 and 3840 rather than everything expanding. Horizontal overflow is **0 px at all seven viewports** (360/390/430/768/1024/1440/1920) in both languages. Mobile is a re-composition, not a scaled desktop: the thread becomes the left-gutter spine, sticky is used once, breakpoints at 1240/1024/900/768/520/380 plus a landscape-short case.

Page heights: en@390 **8236 px** (9.76 screens), en@1440 **7048 px** (7.83), kn@390 8401 px, kn@1440 7080 px — identical under reduced motion.

## Part IX — fail-safe delivery

The white screen is solved and the root cause is documented: the Vite dep-optimizer's `browserHash` split, with the SSR harness sharing `node_modules/.vite`, produced a stale `index.html` pointing at dead `?v=` URLs; the second cause was serving `vite dev` behind the sandbox proxy. Fixes: a pinned include-list, a private harness `cacheDir`, and **the preview serves the production build from `dist/`** — the served asset hash is verified to match the built one on every run (`index-DkTTfUps.css`).

Reveals only hide after `motion-ok` is armed by JavaScript, with a 2–3 s sweep that force-reveals anything near the viewport and re-arms while something is still pending, a MutationObserver rescan (120 ms debounce) for dynamically mounted content, a dark fallback background and a `<noscript>` message in `index.html` (in both languages — `/skip/i` misses Kannada `ವಿಷಯಕ್ಕೆ ಹೋಗಿ`). All four logo placements and all eight gallery assets are confirmed to exist.

---

## §16 visual proof — all 16 requested captures

`/home/user/Omkar-App/review/PROTOTYPE/_harness/shots/v2/` — **93 frames**: 63 narrative (the thread's whole journey at 1440 and 390, in English and Kannada) plus 30 interaction and detail frames.

| # | Requested | Frames |
|---|---|---|
| 1 | Hero before scrolling | `desktop-1440-en-01-hero-logo-and-thread-start` (+ kn, 390) |
| 2 | Logo and thread starting point | `desktop-1440-en-00-hero-tie-detail` |
| 3 | Thread progressively drawing | `-02-thread-enters-next-program`, `-04`, `-05` |
| 4 | Transition into Next Program | `-02`, `-03-transition-devotion-to-heritage` |
| 5 | What We Do | `-04-community-split-three-strands` |
| 6 | Sticky image and scrolling copy | `-04` and `-05-split-rejoins-and-crosses-back` (same plane, two offsets) |
| 7 | Three-strand split and rejoin | `-04` + `-05` — three real pillars, so it is supported |
| 8 | Watch composition | `-06`, `-07-photo-tie-in-devotion` |
| 9 | Gallery bento grid | **`e7-01-gallery-bento-grid-1440`, `e7-02-…-390`** |
| 10 | Photograph expanding into the lightbox | `e3-01`…`e3-05`, incl. mid-run at 180 ms and the reverse at 150 ms |
| 11 | Segmented control changing state | **`e6-01`…`e6-03`**, incl. the pill mid-flight at 90 ms |
| 12 | Thread entering the footer wordmark | `-11-thread-resolves-into-footer-wordmark` |
| 13 | The completed footer | `e5-01`…`e5-05` |
| 14 | Mobile thread and section nodes | `mobile-390-en-*`, `mobile-390-kn-*` |
| 15 | Reduced-motion version | **`e8-01`…`e8-03`** — hero, mid-page, footer |
| 16 | Kannada version | `desktop-1440-kn-*`, `mobile-390-kn-*` |

Initial **and** final positions are captured for every animation: indicator at rest / mid-glide at 120 ms / settled; sheet closed / mid-open at 150 ms / open / trapped / Escape-closed; FLIP at rest / 180 ms in / open / 150 ms into the reverse / closed; pill on Upcoming / 90 ms in flight / on Held.

### Your biggest recommendation, answered directly

> make the golden thread a visual identity, not an animation gimmick. Even in a reduced-motion screenshot, someone should be able to recognise that the page belongs to Omkar Samithi.

`e8-02` and `e8-03` are that test, and they pass on measurement rather than intention: with `prefers-reduced-motion: reduce`, `motion-ok` is **never armed** so nothing is hidden at all, and the thread renders **complete** — 9 of 9 runs drawn, 14 nodes, all 3 lamps lit, 0 elements animating. The stylesheet's default state *is* the finished thread; the animations only ever draw it in. A reduced-motion visitor sees the whole identity, statically, and loses nothing but movement.

---

## The one item that needs your decision

**§6's 70 vh footer cap cannot hold on a phone alongside its own 44 px touch-target floor.** The footer is rebuilt to four columns (Explore / Programmes / Contact / Follow, 17 real links) with the brand as a band above them and a wordmark of 228 px of type clipped inside a 92 px box by the bottom edge:

| Viewport | Footer | 70 vh | Result |
|---|---|---|---|
| 1920×1080 | 659 px = 61.0 vh | 756 px | pass, 97 px slack |
| 1440×900 (en and kn) | 618 px = 68.7 vh | 630 px | pass, 12 px slack |
| 1240×800 | 536 px = 67.0 vh | 560 px | pass, 24 px slack |
| 1024×768 | 528 px = 68.8 vh | 538 px | pass, 10 px slack |
| 900×900 | 779 px = 86.6 vh | 630 px | **2 columns — over** |
| 768×1024 | 791 px = 77.2 vh | 717 px | **over** |
| 430×932 | 909 px = 97.5 vh | 652 px | **over** |
| 390×844 | 906 px = 107.3 vh | 591 px | **over** |
| 360×740 | 980 px = 132.4 vh | 518 px | **over** |

Below 901 px the columns stack, and the floor is arithmetic: 17 links in 4 lists → 2 stacked rows of ~5 × 44 px targets ≈ **480 px of grid alone**, before the brand band, the venue line, the wordmark and the base band. Three ways out, each of which costs something:

1. **accept ~107 vh on a phone** — what is built: no link lost, no target shrunk, 0 undersized targets at every width;
2. drop links on narrow screens — loses real destinations;
3. go below 44 px — fails the accessibility floor the same document requires.

I chose 1 and did not decide it silently: the harness prints the arithmetic instead of asserting an invented bound, so the number is visible in every run rather than buried in a passing line.

---

## Known gaps — read these with the frames

- **WebKit is unavailable in this sandbox, so iOS Safari is untested.** Every measurement is Chromium. The `@supports` baseline and observer fallback exist for Safari ≤ 18, but they are verified in Chromium, not in a real WebKit.
- **The Google Fonts CDN is not reachable here**, so all frames and every pixel figure use **fallback font metrics**. Letterforms are not the shipped ones; geometry, timing and spacing are real. This is why the footer keeps 10–97 px of slack under its cap rather than being tuned to the last pixel — a label that wraps in the real face would add a 44 px row.
- Re-clicking the **active** tab does not scroll to top: the reset is keyed on the page actually changing. Nothing in the document asks for it, so I did not invent the behaviour.
- The festival-calendar Jyeshtha Purnima quirk is disclosed, not silently fixed.

## Repository safety

- Branch `arena/01a0ec2c-omkar-app`, HEAD `3cb88e5`.
- **Tracked diffs: exactly 42 — the pre-existing baseline — and 0 staged.** No tracked production file was modified by this work.
- Everything lives under `review/PROTOTYPE/`, which is untracked. Production `src/`, `public/`, `index.html`, `package.json` and `vite.config.js` were read and copied from, never written to. The 10 shared utils are byte-identical to production's, verified by SHA-256.
- **No new dependency.** `@sparticuz/chromium` and `playwright-core` were installed `--no-save`, are dev-only, and are not imported by anything under `src/`. `lucide-react` was not added; icons are inline SVG.
- **Nothing committed, pushed or deployed. No patch generated. No production service called** — no `fetch`, no XHR, no service worker registration, no `import.meta.env`, verified by gate.

## Stopped for approval

The build is complete against this document and green across every tier. I am holding here for:

1. **design approval** — including your call on the phone-footer conflict above; and
2. **separate explicit authorisation** before any of it is patched into production.

For that patch stage, the risks already identified stand: the CSP needs a `font-src` addition and the inline scripts at `index.html:14, 37, 100, 131` need re-hashing (this work added another); there is a known Round-83 collision in production `App.jsx`; and the service-worker cache is `omkar-cache-v5`.
