# Omkar Samithi — Redesign Refinement (Task 14)

**Status: complete, awaiting your review. Nothing has been applied to your repository.**

**Live preview:** https://5173-iwgtuk5xumulykgnkfm7k.e2b.app

Routes to try: `/#/hub` · `/#/events` · `/#/gallery` · `/#/about`
Also try the legacy deep links `/#/contact` (→ About) and `/#/donate` (→ Home), and press Back.

Prototype location: `review/PROTOTYPE/` — a self-contained Vite + React app.
Dependencies: `react`, `react-dom`. Nothing else.

---

## 0. Read this first: I cannot give you screenshots

Your Stage 7 asks for screenshots of seven views. **I cannot produce them, and I
will not fake them.**

This sandbox has no browser and no route to one. Outbound network access is
limited to `registry.npmjs.org`, `pypi.org` and `files.pythonhosted.org`. I tried
hard to close this gap and every route failed:

| Attempt | Result |
|---|---|
| Playwright browser download | `cdn.playwright.dev`, `playwright.azureedge.net` unreachable |
| `@sparticuz/chromium` (npm) | Extracts, then fails: `libnss3.so`, `libnspr4.so`, `libnssutil3.so` missing |
| `apt-get install libnss3` | `deb.debian.org` — DNS resolves, TCP fails. No apt. |
| NSS from `PySide6-Addons` wheel | 179 `.so` files, zero NSS |
| NSS from `PyQt6-WebEngine` wheel | Grepped the zip central directory: zero NSS/NSPR |
| `PySide6-WebEngine-Qt6` | 404 — does not exist |

So: **no rendered pixels were ever produced.** Anything I showed you as a
"screenshot" would be a fabrication.

What I did instead is described in §6. It is real evidence — server-rendered HTML
from the actual component tree, asserted mechanically — but it is **not** visual
evidence. It proves structure, content, accessibility attributes, routing and the
absence of console errors. It does **not** prove layout, the CSS cascade, font
loading, painting, or how any animation actually feels.

**The preview URL is the visual evidence.** Please open it. It is the only way
either of us can see this design.

---

## 1. The headline defect, fixed

You identified it precisely: the Task-13 prototype was *one very long continuous
webpage*. That is now gone.

| | Task 13 | Task 14 |
|---|---|---|
| Destinations | 1 (eight sections stacked) | **4** (Home, Events, Gallery, About) |
| Festival calendar (28 entries) | On the homepage | On Events |
| Contact form | Its own homepage section | A section of About |
| Gallery | A homepage strip only | A strip **and** a full page with a lightbox |
| Nav | Anchor links scrolling one page | Real route links, `aria-current="page"` |

The homepage is now five movements — Hero → Next Program → What We Do → Watch →
Gallery strip — and it stops. Everything else has its own address.

---

## 2. Stage 1 — Audit: what I kept, what I changed, and why

### Kept, because it was genuinely good

- **The colour system.** Your existing brand tokens were right and I did not
  replace them. Dark ground `#14090E`, gold `#C9972C` / `#E8B84B` / `#8A6416`,
  ivory `#F4EAD8`. The governing principle from `src/styles.css` is carried
  forward verbatim in intent: *gold is the accent, not the ground; elevation comes
  from shadow rather than glow.*
- **The real logo.** Used as an image, never redrawn as text.
- **`srcSet` generation.** Copied **verbatim** from `src/utils/gallery.js:190-231`
  (42 of 42 lines verified identical) into `src/gallery-srcset.js`, so the
  responsive-image behaviour is production behaviour, not an approximation.
- **The content.** All 8 gallery photographs, 3 programs, 28 festivals, 11 invited
  names, 3 YouTube playlists — every one real. See §7.

### Changed, because it was weak

**Why the typography felt unpolished — the actual diagnosis.** Four causes, in
order of how much they mattered:

1. **Three Latin families plus a mono.** Fraunces + Manrope + IBM Plex Mono. Two
   sans voices competing is what reads as "assembled". The mono eyebrows were the
   loudest tell — monospaced capitals are a tech-product convention, and on a
   devotional site they signal the wrong thing entirely.
2. **Weight doing work that scale should do.** Fraunces was being pushed to heavy
   weights for emphasis. Soft-serif "wonk" at heavy weight reads contemporary-
   editorial, not institutional.
3. **Uniform letter-spacing.** One tracking value across sizes. Large display type
   needs *tighter* tracking as it grows; small capitals need looser. Without that,
   headlines look loose and labels look cramped simultaneously.
4. **Kannada was being treated as a fallback, not as a script.** It inherited
   Latin line-height, which clips the ೃ ೂ ೄ vowel signs above and below the
   baseline, and it inherited Latin letter-spacing, which tears conjunct consonants
   away from their subjoined forms.

**The replacement system** (`src/styles/tokens.css`, `src/styles/base.css`):

- **Cormorant Garamond** (display) + **Jost** (body, nav, labels). Two Latin
  families. The mono is gone; eyebrows are now Jost tracked capitals at
  11px / 0.24em.
- Cormorant is a Garamond revival — humanist, bookish, high-contrast, with a real
  italic. It reads as an institution that has existed for decades, which is true
  here, and its classical proportion sits naturally beside a devotional subject.
- **Weight stays at 300–400 at large sizes** and rises only below ~24px. Cormorant's
  hairlines vanish when a browser synthesises bold, so emphasis comes from **scale
  plus one italic accent word** — never from weight.
- **Tracking tightens as size grows:** `--ls-hero: -0.022em` → `--ls-eyebrow: 0.24em`.
- **Kannada gets four hard rules**, enforced in `base.css`:
  1. `line-height: 1.9` body / `1.5` display (Latin's 1.72 clips vowel signs).
  2. `letter-spacing: normal`, always — no exceptions.
  3. Never `text-transform`.
  4. Its own serif from the same Noto superfamily, **plus a size bump**
     (`h1 ×0.72`, `h2 ×0.78`, `h3 ×0.88`) because Noto Serif Kannada sits visually
     smaller than Cormorant at equal px. Without the bump the Kannada page reads a
     step quieter than the English one.
- The **drop capital is suppressed in Kannada** by CSS. An enlarged initial
  consonant is not a Kannada convention and would read as a typesetting error
  rather than an ornament.

I did not choose these faces because they are fashionable. Cormorant is chosen
because it is *institutional*; Jost because it disappears at 16px and turns into
clean tracked capitals at 11px.

### Also changed

- **Contrast in the light theme.** Muted gold on ivory measures ≈ **2.9:1**, which
  fails WCAG AA even for large text. So the light theme separates *decoration*
  gold from *text* gold: `--accent-text` becomes `#8A6416` (the deep gold) on
  ivory, while the bright gold stays for hairlines and fills. In dark,
  `--accent-text` is gold-bright at **10.43:1**.
- **The nav's `backdrop-filter`.** Removed deliberately. See §4.

---

## 3. Stage 2 — Information architecture

**Derived from your actual routes, not invented.** I read `src/utils/route.js` in
full and mirrored its contract exactly.

```
production  TABS = ["hub", "events", "gallery", "about"]     (route.js:20)
prototype   TABS = ["hub", "events", "gallery", "about"]     (router.js:30)
```

These match. Your nav labels are used unchanged (`Header.jsx:21-24`):
`contentHub` / `events` / `galleryTab` / `aboutTab`.

The full precedence chain from `route.js` is reproduced and **verified 12/12**:

| Input | Resolves to | Why |
|---|---|---|
| `#/events` | events | real tab |
| `#/gallery?x=1` | gallery | hash split on `[?#&]` |
| `#/contact` | **about** | legacy deep link — "Contact merged into About" |
| `#/donate` | **hub** | retired — the Samithi does not accept donations |
| `#/admin` | hub | no credentials in the prototype |
| `?admin=1` | hub | Supabase sign-in return |
| `#access_token=…` | hub | leftover auth marker |
| `#/nonsense` | hub | fallback |

**Contact is an in-page anchor, never a route** — because that is what your
`route.js` does with `#/contact`. The About page therefore carries an
`id="contact"` target and the real form, so a legacy Contact deep link lands on a
page that actually has contact on it.

**About mirrors production's composition.** `App.jsx:756-762` renders *three*
components for that tab — `AboutView` + `ContactView` + `Contact`. The prototype
renders the same three, in the same order.

Browser history works: `useRoute()` assigns `window.location.hash`, so **Back
walks real history** rather than being trapped.

### ⚠ One thing you asked for does not exist

Your brief lists "Blogs" among the destinations and asks for a screenshot of it.
**There is no Blogs route in your application.** Round 70 retired the blog as a
page; it survives only as footer links to `omkarsamithi.blogspot.com` and
`omkarfeedback.blogspot.com`, plus references in `GalleryStrip.jsx:14-16` and
`GalleryView.jsx:16,37,231`. There is no blog array in `src/data/content.js`.

You told me the listed destinations were *examples*, "not instructions to invent
routes that do not exist" — so I did not invent one. The two blogspot destinations
are in the footer, where your production footer puts them.

**If you want a Blogs page, that is new functionality, not a redesign.** Tell me
and I will scope it separately.

---

## 4. Stage 3–4 — Visual refinement and the motion system

### The governing rule I held myself to

Every transition in every stylesheet animates **only** `transform`, `opacity`,
`clip-path` or colour. Mechanically verified:

```
layout-property transitions .................. 0
backdrop-filter declarations ................. 0
blur() filters in executable CSS ............. 0
```

That last one took work. I had written a `filter: blur(5px)` into the page
transition and a `blur` reveal variant, then removed both: those run on `<main>`,
the largest layer on the page, and a filter on a layer that size is re-rasterised
for the whole animation. On a phone that is the difference between a transition
and a stutter. Opacity plus a 14px rise already reads as a page change.

### Nav: no glass

`backdrop-filter: blur(16px)` on a fixed bar is recomposited **every scroll
frame** — it is the single most common cause of iOS Safari scroll jank. The nav is
instead 94%-opaque with a hairline, which reads the same for nothing.

The nav also **never changes height**. Condensing a fixed bar on scroll means
animating `height`, which relayouts every child per frame and drags the drawer's
`top` with it. The bar stays at a constant 76px; only its ground, hairline and the
logo mark's *scale* change. Constant height is also what keeps cumulative layout
shift at zero.

### Motion hierarchy

- **One document-wide `IntersectionObserver`** for reveals (`rootMargin: 0px 0px -10% 0px`,
  threshold 0.06, unobserves after firing). Two more observers exist and both are
  justified: one gates the parallax scroll listener so it only runs near the
  viewport, one tracks which pillar is active in the sticky split.
- **No unconditional `requestAnimationFrame` loop.** Three rAF sites, all
  coalescing writes from passive scroll listeners, all cancellable.
- **No DOM measurement during scroll.** `getBoundingClientRect` appears once, in
  `measure()`, called on enable and on a 140ms-debounced resize — never per frame.
- **Page transitions: 140ms out, 420ms in.** The 420ms sits on an expo curve that
  front-loads nearly all travel into the first ~120ms, so it reads as immediate and
  then settles. A transition that makes navigation feel delayed is worse than none.
- **Headline reveals are line-mask, with authored breaks.** Not measured: splitting
  text into visual lines needs a layout read per resize *and* gets Kannada wrong,
  where a syllable can be longer than the Latin word it replaces. An authored break
  is cheaper and is better art direction — the break becomes a decision rather than
  an accident.
- **No character-by-character animation.** You warned it hurts readability. It is
  not used anywhere.
- **Stagger uses an inline `--i`**, not `:nth-child`, so a reordered list still
  staggers correctly.

### Parallax: two planes, restrained, and honest

Two planes at different rates — the photograph at 6%, the logo plaque at 11%. One
plane moving reads as a mistake; two planes moving apart reads as depth.

Both switch off for `prefers-reduced-motion` **and** on coarse pointers, where a
layer fighting the finger is felt as jank rather than depth.

I found and fixed a real defect here: the parallax was attached to `.hero-frame`,
the clipped container, while `.hero-frame-inner` was inset `-8%` vertically — an
oversize that exists *precisely* to let the image drift without revealing a gap.
Moving the frame slid the border and shadow with it and made the oversize
pointless. Parallax now drives the inner wrapper: the frame is a static window and
the photograph drifts inside it. Below 769px the plaque leaves absolute
positioning, so its transform is pinned to `none` there — otherwise it would drag
across the copy.

### Sticky: used exactly once

The What We Do section on the homepage. You said "do not use sticky sections
everywhere", so it appears once, in the one composition where a pinned image
genuinely earns its place. Below 1025px it is **switched off, not merely
narrowed**: on a phone-width column a sticky image occupies most of the viewport
and hides the very copy it is meant to illustrate.

### Visual rest

Not everything animates. The ground wash and grain are fixed and **never**
animate. Section bodies are prose at 60ch. The festival calendar is a hairline
grid rather than 28 cards — 28 boxes is noise; a grid of rules stays calm at any
count. Held programs are *quieted*, not hidden, matching production's ruling that
the year's record stays visible.

### `prefers-reduced-motion`

One block, and it forces **end states** — the single most important rule in the
file, because a reduced-motion visitor must never be shown a blank page. Every
reveal lands visible, every animation is neutralised, parallax is off, smooth
scrolling is off. The scroll-hint hairline is pinned to a static 0.55 opacity
rather than allowed to vanish (its 100% keyframe is `opacity: 0`, so the blanket
override would have erased it).

---

## 5. Stage 5 — Responsive

Breakpoints are chosen from what actually breaks, and each rule carries its reason:

| Width | Blocks applying | What changes and why |
|---|---|---|
| 360 | 5 | `--gutter: 18px`; brand tagline dropped (it wrapped and pushed the bar) |
| 390 / 430 | 4 | CTAs stack full-width; footer single column; `overflow-wrap: anywhere` on emails and venues |
| 768 | 3 | `--nav-h: 64px`; hero becomes a vertical sequence; plaque stops overlapping; event rows put the action on its own line |
| 1024 | 2 | Nav collapses to drawer; sticky switched off; gallery 4→2 columns |
| 1440 | 0 | Base layout |
| 1920 | 1 | `--maxw: 1360px`, `--gutter: 72px` — extra width becomes margin, not larger type |

Plus a short-viewport landscape block and `env(safe-area-inset-*)` handling for
notched phones.

### Grid holes: found by simulation, not by eye

I wrote a faithful CSS Grid sparse auto-placement simulator and ran every grid at
every column count. It found **five real holes** that reasoning alone had missed:

```
homepage strip, ≤1024px ......... 1 hole  (full-width lead + 5 singles = odd count)
festival calendar, 3 cols ....... 2 holes (28 divides by neither 3 nor 2)
festival calendar, 2 cols ....... 1 hole
watch stacks, ≤1024px ........... 1 hole  (3 playlists in 2 columns strands one)
```

All five fixed, then re-simulated to **zero**:

- The strip's closing tile now spans both columns — fills the row *and* gives the
  strip a proper ending instead of a ragged one.
- The festival hairlines moved **onto the items** (top + left) with the container
  closing right + bottom, instead of the usual "1px gap over a coloured container"
  trick. With that trick the trailing empty cells show through as solid coloured
  blocks. With per-item hairlines an unfinished last row is simply open space, at
  any column count, with no JS measuring anything.
- The three playlists stay in three columns down to 769px, then go straight to one.

The gallery grid tiles exactly at both widths — 8 items, four of them spanning two
columns, in 3 rows with no gaps:

```
| 1  1  2  3 |        | 1  2 |
| 4  5  5  6 |        | 3  4 |
| 7  7  8  8 |        | 5  6 |
                   | 7  8 |
```

There is deliberately **no row-spanning "tall" cell**. In an auto-placed grid a
tall cell pushes everything after it and reliably leaves a hole — which is what
most "ragged editorial grids" actually are. (This bit me in Task 13.)

### Mobile is designed, not compressed

- `100svh`, not `100vh` — on iOS the collapsed URL bar is part of `vh`, so a `100vh`
  body is taller than the visible viewport and leaves dead overscroll.
- Captions on gallery tiles are **permanently legible under `@media (hover: none)`**.
  Hover does not exist on a phone; hiding captions behind hover would make them
  information a touch user never receives.
- Buttons may wrap their labels below 520px. Kannada labels are consistently longer
  than English ones, and `white-space: nowrap` on a full-width button overflows the
  viewport.
- When sticky switches off below 1025px, each pillar carries **its own inline
  figure**. Hiding the sticky plane without a replacement would have deleted the
  photographs from the section entirely on tablets and phones. Same `src`, so it
  costs no extra download, and it is `aria-hidden` on desktop where the sticky
  plane carries the same alt text.

---

## 6. Stage 6 — Validation

### What I can prove

**Production build**
```
✓ 34 modules transformed
dist/index.html                 3.68 kB │ gzip:  1.68 kB
dist/assets/index-*.css        44.55 kB │ gzip:  9.60 kB
dist/assets/index-*.js        301.41 kB │ gzip: 89.27 kB
✓ built in 170ms
```

**Route renders — 4 routes × 2 languages, through the real component tree**
(server-rendered with `react-dom/server` via esbuild, `--jsx=automatic`)

```
route        chars  sec img noAlt btn aria reveal stag lines knAttr h1 h2 h3 cur
en/hub       17784    5  17     0  10   58     32    7     7      2  1  7  4   2
en/events    10120    2   3     0   5   34     23    4     3      2  1  6 12   2
en/gallery   10560    1  10     0  13   49     14    2     2      2  1  3  0   2
en/about     11002    3   3     0   5   33     21    4     4      2  1  8  4   2
kn/hub       18800    5  17     0  10   58     32    7     7     85  1  7  4   2
kn/events    11100    2   3     0   5   34     23    4     3     76  1  6 12   2
kn/gallery   10955    1  10     0  13   49     14    2     2     43  1  3  0   2
kn/about     11501    3   3     0   5   33     21    4     4     62  1  8  4   2

assertions: 27 passed, 0 failed
render/console problems: 0
```

The 27 assertions include: exactly one `<h1>` per route; no image missing `alt`;
**both** nav landmarks mark the current page and it is the *correct* tab
(`hub→hub events→events gallery→gallery about→about`); the closed drawer is
`aria-hidden` with its links unfocusable; all 3 real programs present; all 8 real
photographs present as 8 cells; the real contact form field ids present; a
`#contact` anchor target present; real invited names present with **no
`<blockquote>`** (no fabricated testimonials); all 3 real playlist IDs present;
all 5 social/blog URLs present; **no fabricated statistic or counter anywhere**;
Kannada route renders Kannada script (85 `lang="kn"` attributes); English route
renders no Kannada body copy.

**Theme × language matrix — 4/4 clean**

Your theme and language toggles are independent, so I tested all four
combinations rather than the two that would hide a wiring bug:

```
lang  theme   chars  console
en    dark    17784  clean
en    light   17683  clean
kn    dark    18895  clean
kn    light   18800  clean

theme toggle changes its announcement and icon: YES (correct)
en: everything else identical under both themes: YES
kn: everything else identical under both themes: YES
```

The 101-character difference is *exactly* the theme toggle — its `aria-label` and
`title` come from your real `t.themeToLight` / `t.themeToDark` keys
(`content.js:44-45`, `269-270`), and its icon is a sun or a moon. A control that
did not change its announcement would be an accessibility defect. Everything else
is byte-identical, which is what proves theme is CSS-only and language is
independent of it.

**Live server**
```
21/21 asset URLs referenced by any route → HTTP 200
8/8  routes (incl. #/contact, #/donate, #/admin) → HTTP 200
200 with the preview Host header and with a foreign Origin header
clean HMR log across the whole session — no errors, no stale-module warnings
```

**Static quality gates**
```
layout-property transitions ......... 0
backdrop-filter declarations ........ 0
blur() in executable CSS ............ 0
prefers-reduced-motion blocks ....... 1 (forces end states)
rAF sites ........................... 3, all gated and cancellable
unconditional rAF loops ............. 0
passive scroll listeners ............ 3 of 3
IntersectionObserver instances ...... 3 (reveal / parallax gate / sticky state)
DOM reads inside a scroll handler ... 0
runtime dependencies ................ react, react-dom
fetch / XHR / serviceWorker / env ... 0
CSS classes used but undefined ...... 0
CSS classes defined but unused ...... 0
data-reveal variants defined/unused . 5 / 0
```

**Content provenance**
```
t.* keys used in JSX, all present in production content.js ... 72/72
c.* prototype-copy keys ...................................... 26 used, 31 defined
EN/KN parity in prototype copy ............................... 31/31
```

Zero invented strings. Every `t.*` key the prototype touches was checked against
the real `en` block of `src/data/content.js`.

### Defects I found in my own work and fixed

Worth listing, because each was a real bug rather than a polish item:

1. **`.page.is-leaving` was dead CSS.** `is-leaving` is applied to `<main>`, not to
   `.page`, and `pages.css` carried a duplicate of the same animation. The
   reduced-motion block also referenced the dead selector. Consolidated to one
   owner.
2. **A comment claimed the plaque was "the second parallax plane"** when it had no
   parallax at all. Either the code or the comment had to change; I made the code
   match the intent.
3. **The nav animated `height`** and the brand mark animated `width`/`height` —
   both layout properties, both relayouting per scroll frame.
4. **A duplicate `h4` rule** made the first rule's `font-weight: 400` unreachable,
   under a comment promising a "below ~24px" size condition that did not exist.
5. **Five grid holes** across four breakpoints (§5).
6. **Hiding the sticky plane below 1025px deleted the pillar photographs** on
   tablets and phones.
7. **The festival grid's coloured-container trick** left solid coloured blocks in
   trailing empty cells.
8. **`body { min-height: 100vh }`** — the iOS URL-bar trap.
9. **The font request asked for 23 static instances** when the CSS uses five
   weights. Trimmed to 4 static Cormorant faces + 4 variable families — roughly a
   third of the payload for the same rendered result. Note that `.nav-link` uses
   `font-weight: 450`, which **only exists on a variable axis**; requesting static
   Jost 400 and 500 would have silently snapped it to 400.
10. **Three undefined CSS classes** (`event-main`, `footer-directions`, `is-held`)
    and two dead ones. `event-main` needed `min-width: 0` — a grid item defaults to
    `min-width: auto`, so a long venue string would refuse to shrink and push the
    row past its container. That is the classic mobile-overflow cause.

### What I cannot test

Stating this plainly, because it is the limit of the evidence above:

- **Screenshots / any rendered pixels.** Impossible (§0).
- **Layout, the CSS cascade, font loading, painting, visual effects.** The SSR
  harness proves structure and attributes, not appearance.
- **Safari / WebKit / real iOS behaviour.** No WebKit in the sandbox. The `svh`,
  safe-area and `backdrop-filter` decisions are reasoned from known platform
  behaviour, not measured here.
- **Real browser console.** Zero messages were captured under `react-dom/server`;
  a live browser may surface things SSR cannot.
- **Measured horizontal overflow.** I audited statically (fixed widths, `nowrap`
  sites, `overflow-wrap` guards, clipping containers) but never measured a
  `scrollWidth`.
- **Touch, gestures, real scroll feel, animation smoothness.** Not testable.
- **Lighthouse / Core Web Vitals.** No browser to run them in.

**Please treat the preview as the test.** Scroll it, resize it, open it on a
phone, switch language and theme, press Back, try the drawer with a keyboard.

---

## 7. Content: nothing invented

| Element | Source | Count |
|---|---|---|
| Gallery photographs | `content.js` `galleryItems` | 8 real |
| Programs | `content.js` `eventsList` | 3 real |
| Festivals | `content.js` `festivalList` | 28 real |
| Invited names | `content.js` `voices` | 11 real |
| YouTube playlists | `utils/youtube.js:132-136` | 3 real IDs |
| Social / blog URLs | `App.jsx:765-870` | 5, verified 5/5 |
| Responsive `srcSet` | `utils/gallery.js:190-231` | 42/42 lines verbatim |
| Kannada numerals | `toKnNum` — `18` → `೧೮` | verified |

The 11 `voices` entries are names with **nothing attributed to them**. They are
rendered as a name roll, not as testimonials. `content.js` records who has been
invited; it records nothing that any of them said. Inventing endorsements would be
exactly what your brief forbids, and the harness asserts there is no
`<blockquote>` on the page.

Past programs are computed from their real dates against today, not hardcoded, so
the page stays correct as the calendar moves. The venue shown is the **next**
program's venue, not the first list entry — production made this same fix at
`App.jsx:833-844`, because a program held elsewhere would otherwise send visitors
to the old address.

---

## 8. Your five references — what I took and what I refused

| Reference | Judgement |
|---|---|
| **NŪS** | Took: no animation library, everything tokenised, display serif at weight 400, one italic accent word per heading, tracked eyebrows, faint fixed ground washes. **Refused:** its `backdrop-filter` nav and glass cards — a continuously blurred fixed layer recomposites every scroll frame. |
| **60fps.design** | Took the *principle*: motion is authored per-interaction with a clear hierarchy, not applied globally by a scroll library. You warned against porting mobile-app patterns blindly, so the hero entrance runs on load (it is above the fold — waiting for an intersection would only delay the first impression) while everything below is observer-driven. |
| **ui.watermelon.sh** | Took: token-driven theming via CSS variables, and interruptible transitions. **Installed nothing.** |
| **footer.design** | Took: a footer is a *deliberate conclusion* — brand block, two nav columns, one venue column, then an oversized clipped wordmark as the closing gesture. Not a six-column sitemap. Both scripts appear in the wordmark, because the Kannada name is the one your members actually use. |
| **21st.dev** | **Refused most of it.** Its "Top today" heroes are overwhelmingly liquid-metal, WebGL shader, ASCII, vapour-text and wireframe-globe effects. That is the generic-AI tech-startup look you explicitly ruled out; it conflicts with Omkar's religious and cultural identity, and shader/WebGL would breach both the performance and the dependency constraints. I took only the direction — condensing nav, line-mask headline, gallery tiles. |

No component library and no animation framework was installed. The dependency list
is `react` and `react-dom`, exactly as before.

---

## 9. What is mocked, and what is absent

**Mocked, safely:**
- **The contact form performs no network request.** It has the real fields
  (`ct-name`, `ct-email`, `ct-subject`, `ct-message`), the real honeypot
  (`company`), the real labels, placeholders and validation message — but it
  validates and reports only. Nothing is sent, nothing is stored, and your
  production `messages` table is untouched. The form says so on screen in both
  languages. Production posts to an optional endpoint and falls back to a prepared
  `mailto` so a message is never lost; the prototype has no endpoint.
- **The Watch section links the 3 real playlists but shows no thumbnails.** There
  is no YouTube API key in the sandbox, and `content.js` has no `videos` array — so
  in production the fan would also be empty without a key. Rather than fake it, the
  section says so honestly, in both languages.

**Deliberately absent:**
- **No service worker is registered.** Stated in `index.html` with its reason: this
  preview must never touch the installed PWA or its `omkar-cache-v5` cache.
- No SEO metadata, no CSP, no `ld+json`, no manifest, no analytics.
- No Supabase, no auth, no admin dashboard (`#/admin` resolves to hub).
- Theme and language persist to `localStorage` **on the preview origin only**, under
  prototype-specific keys. A real implementation should use your existing
  `src/hooks/useLocalStorage.js` rather than the inline version here.

---

## 10. Repository safety — the approval gate is intact

```
HEAD                        3cb88e5e93b667525ab99bbdf9f38cf546ab9bd1   (unchanged)
commits beyond base         0
tracked files               46
files differing from HEAD   42   (all pre-existing owner work — same count as before)
staged                      0
patch/diff/bundle created   0    (82 exist on disk; all share one pre-existing
                                  mtime cluster, 2026-12-15 16:53 — none are mine)
```

`src/utils/route.js` unchanged. `src/App.jsx`, `Header.jsx`, `public/sw.js`,
`manifest.webmanifest`, `vercel.json`, `index.html`, `styles.css`,
`data/content.js` differ only by your own pre-existing work — I read them, I did
not write them.

Generated artefacts (`dist/`, `node_modules/`, `_harness/`) are git-ignored and
verified as ignored. Only the 55 genuine prototype source files would ever be
tracked.

**No patch exists. No consolidated diff exists. Nothing is staged for your repo.**
Per your instruction I stop here and wait for review. A patch will only be
produced if you explicitly approve the design **and** separately authorise patch
generation.

---

## 11. Risks to settle before any patch

1. **CSP would block the webfonts.** Your `index.html` CSP has
   `style-src … fonts.googleapis.com` but **no `font-src` directive**, so
   `default-src 'self'` would block `fonts.gstatic.com` and the fonts would not
   load in production. A patch shipping webfonts must add
   `font-src 'self' fonts.gstatic.com` **and** re-check the four inline-script
   sha256 hashes. *Derived by reading the CSP; not tested here, because there is no
   browser.*
2. **`src/App.jsx` collision.** Round 83 and this redesign both touch the animation
   code in `src/App.jsx`. Whichever lands second will conflict.
3. **Existing tests pin things.** `round66-client-cuts.test.jsx:112-120` pins
   `short_name`; `manifest-icons.test.js` pins icon geometry; `style-guards.test.js`
   and `csp-coverage.test.js` constrain the stylesheets and `index.html`. Any patch
   must be re-run against all of them.
4. **`font-weight: 600` is not requested for Cormorant.** It is used by
   `b, strong`, `.skip-link` and `.proto-flag` — all Jost — and the only `<b>` in
   the tree explicitly sets 500. If production content ever places a `<strong>`
   inside display text, the browser would synthesise. Say the word and I will add
   the weight.
5. **PWA and service-worker behaviour must be preserved.** The prototype registers
   no service worker on purpose; a real patch must leave `public/sw.js` and the
   `omkar-cache-v5` strategy intact.

---

## 12. What I would like you to check in the preview

In rough order of how much I would value your judgement over mine:

1. **Does it look like Omkar?** Not "does it look designed" — does it look like a
   Kannada devotional and cultural institution in Muscat. This is the criterion I
   can least verify from inside a sandbox with no browser.
2. **The Kannada.** Switch language and read a whole page. Line-height, conjuncts,
   the size bump against English, the eyebrows with tracking removed. Does it feel
   as carefully designed as the English?
3. **The homepage length.** Is five movements right, or does it still feel long?
4. **The hero.** Two parallax planes, the plaque overlapping the photograph, the
   line-mask headline with one italic accent word.
5. **The sticky What We Do section** — the one place I used sticky.
6. **The light theme.** Especially gold-on-ivory contrast, where I had to split
   decoration gold from text gold.
7. **Mobile.** Resize to 360px. The hero sequence, the drawer, the event rows, the
   gallery captions being permanently visible.
8. **The footer wordmark** as a closing gesture — too much, or right?
9. **Page transitions.** 140ms out / 420ms in. Too slow? Too fast?
10. **Reduced motion.** If you can enable it in your OS, check that nothing
    disappears.

---

## Appendix — file inventory

```
index.html                          58 lines   fonts, theme-color, no SW (by design)
src/main.jsx                        15         entry, stylesheet order
src/App.jsx                        153         shell: route/lang/theme + page switch
src/router.js                       81         mirrors production route.js, 12/12
src/copy.js                        138         31 EN / 31 KN prototype-only copy
src/content.js                     452         your real content.js, unmodified
src/gallery-srcset.js               81         utils/gallery.js:190-231 verbatim
src/hooks/useMotion.js             244         6 hooks, one shared observer

src/components/Nav.jsx             193         4 real tabs, drawer, progress hairline
src/components/Footer.jsx          142         5 URLs verified against App.jsx
src/components/ui/Reveal.jsx        37         Reveal + Stagger
src/components/ui/Lines.jsx         31         line-mask headline, authored breaks
src/components/ui/PageHeader.jsx    32         inner-page header
src/components/ui/SectionHead.jsx   24         eyebrow → headline → lede

src/pages/Home.jsx                 460         Hero, NextProgram, WhatWeDo, Watch, Strip
src/pages/Events.jsx               198         featured + lists + 28-festival calendar
src/pages/Gallery.jsx              145         8 photographs, tiling grid, lightbox
src/pages/About.jsx                241         AboutView + ContactView + Contact

src/styles/tokens.css              166         colour, type scale, space, easing
src/styles/base.css                304         reset, headings, 4 Kannada rules, a11y
src/styles/components.css          564         buttons, nav, footer, forms, grids
src/styles/motion.css              300         reveals, transitions, reduced motion
src/styles/pages.css               359         hero, sticky split, page compositions
src/styles/responsive.css          196         6 breakpoints + landscape + safe area

                            total 4,614 lines
```

Harness (git-ignored, `review/PROTOTYPE/_harness/`): `ssr-route.jsx`,
`render-all.cjs`, `matrix.cjs`, `urls-all.txt`, and the 12 rendered HTML outputs.
