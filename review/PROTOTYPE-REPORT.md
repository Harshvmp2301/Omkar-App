> **⚠ SUPERSEDED — 2026-12-15.** This is the Task-13 report. It describes the
> first prototype, which was a single long scrolling page with eight stacked
> sections. That prototype has since been rewritten in Task 14 into four separate
> destinations (Home, Events, Gallery, About), and the components, stylesheets and
> validation harness it describes no longer exist in that form.
>
> **Read `review/REDESIGN-REPORT.md` for the current state.** This file is kept
> only as the historical record of the first round. Its numbers — build sizes,
> section counts, SSR character counts — refer to the old code and must not be
> quoted as current.

# Omkar Samithi — Website Redesign Prototype
## Implementation summary, validation report and repository-safety confirmation

**Status: delivered for review. STOPPED at the approval gate. No patch exists.**

| | |
|---|---|
| Prototype location | `review/PROTOTYPE/` (isolated copy, untracked by git) |
| Live preview | `https://5173-iwgtuk5xumulykgnkfm7k.e2b.app` |
| Authoritative repo HEAD | `3cb88e5e93b667525ab99bbdf9f38cf546ab9bd1` — unchanged |
| Commits created | none |
| Patches / diffs / bundles produced | **none — zero files matching `*.patch`, `*.diff`, `*.bundle`** |
| Production services touched | none |
| Reference studied | `potlakai.github.io/nus` — `site.css` + `assets/tokens.css`, branch `gh-pages` |

---

## 1. What was studied in the reference, and what was taken from it

The reference site's CSS was read directly (`assets/tokens.css` in full; `site.css`
in four of five chunks). It self-describes as **"atmospheric"**, codename
*"Midnight Library"*. **No animation library and no framework is used** — this was
verified, not assumed: the motion is pure CSS transitions and keyframes plus a
class toggle, and the product UI is built in HTML/CSS rather than screenshots.

Taken from it — the *grammar*, not the look:

| Technique observed in the reference | How it is used here |
|---|---|
| Every colour/face/space resolves to a token; `~230` named alpha tokens | `src/styles/tokens.css` — 100% of values are tokens; two full themes |
| Display serif at **weight 400**, never synthesised bold | `Fraunces` at 400; emphasis from size, tracking and one italic word |
| **One italic accent word per heading** (declared brand signature) | `.accent-word` — exactly one per heading, never two |
| **Tracked-caps mono eyebrow above every section** (declared signature) | `.eyebrow` on all seven sections; Kannada drops tracking and case |
| Space scale `4/8/12/16/24/32/48/72/112px` | `--s-1…--s-9`, identical values |
| Reveal: `opacity:0 → 1`, `translateY(22px) → none`, `blur(5px) → none` | `.hi → .hi.is-in`, 22px rise, 4px blur, one IntersectionObserver |
| Fixed `body::before` radial washes + `.grain` at **opacity .035** | `body::before` (3 washes) + `body::after` grain at `.035` / `.03` |
| Section rhythm `clamp(100px,14vh,160px)` | `--section-y: clamp(84px,11vh,148px)` |
| `prefers-reduced-motion` forces `.rv,.hi` to their end state | Same, plus a global `*` neutraliser and `scroll-behavior:auto` |

**Deliberately NOT copied.** The reference's `backdrop-filter: blur(16px)` nav and
`blur(12px)` glass cards. A continuously blurred fixed layer is recomposited on
every scroll frame — precisely the cost that makes iOS Safari drop frames, and the
brief names Safari/iOS performance explicitly. The nav here uses a 92%-opaque
ground plus a hairline, which reads the same for nothing. Verified: the only
`backdrop-filter` string in the stylesheet is inside a comment saying so.

Its ink-blue/parchment palette was also not copied. The dark theme keeps the
Samithi's existing `#170B10` maroon ground and `#C9972C` gold family; the light
theme is the new ivory/forest/gold/charcoal/terracotta direction.

---

## 2. Visual system

**Two themes, because production has two and the redesign must not take one away.**

Dark (existing identity, refined): `--bg #150A10`, `--surface #1E1016`,
`--text #F3E9D6`, gold `#C9972C` / `#E8B84B` / `#8A6416`.

Light (new direction): `--bg #F7F4EC` warm ivory · `--ink-display #203A32` deep
forest green · `--accent #B58B49` muted gold · `--text #302B29` warm charcoal ·
`--terracotta #A64F3E`.

**Decoration gold and text gold are separate tokens in both themes.** This is not
an invention — production `styles.css` already reasons about it, because bright
gold on cream is ~1.8:1 and fails WCAG AA while the same gold on the dark ground
is 10.43:1. Muted gold `#B58B49` on ivory is ~2.9:1, *under* the 3:1 AA floor for
large text, so the light theme's `--accent-text` deepens to `#8A6416` while
borders, rules and fills keep the brighter metal.

**Type.** `Fraunces` (display serif, real italic, optical sizing) ·
`Manrope` (body/nav) · `IBM Plex Mono` (eyebrows, micro-labels) ·
`Noto Serif Kannada` + `Noto Sans Kannada`.

**Kannada is engineered for, not fallen back to.** Three rules, each with its
reason in the stylesheet:
1. `line-height: 1.9` — Kannada carries tall vowel signs above and below the
   baseline (ೃ ೂ ೄ); a Latin 1.65 clips them.
2. `letter-spacing: normal` **everywhere**, including in eyebrows where Latin gets
   `+0.19em` — tracking pulls conjunct consonants apart from their subjoined forms.
3. `text-transform: none` — never applied to Kannada, so a mixed label cannot come
   out half-tracked. Kannada display text uses its own serif at weight 500.

**Avoided, per the brief:** no SaaS template shapes, no gradient washes beyond the
three ~7% ambient radials, no glassmorphism, shadow used for elevation only (two
tokens), `--r-lg 22px` used sparingly, nav at 68px not oversized.

---

## 3. Page composition

Single page with anchor sections — the reference's composition, and the right one
for a single-screen organisation.

1. **Hero** — editorial two-column. Headline *"A home for Karnataka's **culture** in
   Muscat"* (the accent word underlines itself 0.5s after the headline lands),
   supporting text is the **brand line verbatim**, CTAs *Explore Events* +
   *Discover Our Community*. Right column is a layered composition: a real
   photograph cropped by a 4:5 frame, with **the real `omkar-logo.png` mounted on a
   plaque** over it. Meta strip carries only real facts (Muscat · next program ·
   Sri Krishna Temple, Darsait).
2. **Culture** — three full-width editorial bands alternating image/copy, separated
   by rules rather than boxed into cards. Real pillar headings and bodies from
   `content.js`, each with a real gallery photograph and its real caption.
3. **Events** — featured panel for the next program + rows for the rest + a
   visually quieted **Held** group. Real data only (3 programs).
4. **Gallery** — editorial grid, lightbox with arrow-key and Escape support.
5. **Festivals** — the real 28-entry calendar behind progressive disclosure (9 shown).
6. **Community** — real About copy, the real Omkara Shree note, and the real roll of
   11 invited scholars and artists.
7. **Contact** — real email addresses; form validates locally and sends nothing.
8. **Footer** — brand, explore, connect, where. No newsletter capture, no repeated CTAs.

### A decision worth flagging

`content.js` has **three** pillars (Bhakti, Culture, Community); the brief asks for
four themes (Devotion, Music, Arts & traditions, Community). Those four map onto
the real three without inventing a fourth programme area, because the real Culture
pillar already reads *"Music, literature, discourse and Karnataka's traditions."*
**Nothing was added that `content.js` does not say.**

Similarly, the 11 `voices` entries are names with no attributed statements, so they
are rendered as a **name roll, not testimonials**. Turning them into quotes would
have meant inventing endorsements.

---

## 4. Motion

One reveal primitive (`.hi → .is-in`), driven by **one** IntersectionObserver for
the whole page, which unobserves each element after it fires. No scroll listener
drives animation, no `requestAnimationFrame` loop, no animation library.

Hero entrance is a single staggered CSS `animation` that runs once on load — the
hero is above the fold, so an observer would only delay it.

**Audit result: zero layout properties are animated anywhere.**

```
transform ×14 · opacity ×7 · border-color ×6 · color ×5 ·
background-color ×4 · visibility ×3 · filter ×1 · box-shadow ×1
```

Two defects were found by this audit and fixed:
- `.skip-link` transitioned `top` → now `transform: translateY(-160%)` + opacity.
- `.name-group li:hover` transitioned `padding-left` → now `translateX(6px)`.

The only `blur()` in the stylesheet is the reveal's 4px, which resolves to `none`
in under a second. No scroll-jacking anywhere. `visibility` is transitioned (not
`display`) so the drawer and lightbox remain animatable but leave the a11y tree.

**Touch is not an afterthought.** `@media (hover: none)` pins gallery captions and
their scrim permanently visible, because a hover-only caption is information a
phone user never gets.

`prefers-reduced-motion: reduce` forces `.hi`, `.hero-frame`, `.hero-title
.accent-word::after` and `.lightbox` to their end states with `!important`, adds a
global `*` neutraliser (`animation-duration`/`transition-duration` → `0.001ms`),
and sets `scroll-behavior: auto` on both `html` and `*`. The JS observer also
checks the media query and reveals everything immediately without observing.

---

## 5. Responsive

Seven breakpoints, each chosen from what actually breaks and annotated in-file:
`1180 · 1024 · 768 · 520 · 380`, plus `min-width:1600` and a short-landscape query.

Resolved layout matrix (computed by parsing the media queries, not eyeballed):

| decision | 360 | 390 | 430 | 768 | 1024 | 1440 | 1920 |
|---|---|---|---|---|---|---|---|
| hero columns | 1 | 1 | 1 | 1 | 1 | 2 | 2 |
| nav links | drawer | drawer | drawer | drawer | drawer | inline | inline |
| culture bands | 1 | 1 | 1 | 1 | 1 | 2 | 2 |
| gallery columns | 2 | 2 | 2 | 2 | 2 | 4 | 4 |
| festival columns | 2 | 2 | 2 | 2 | 3 | 3 | 3 |
| footer columns | 1 | 1 | 1 | 2 | 2 | 4 | 4 |
| about columns | 1 | 1 | 1 | 1 | 1 | 2 | 2 |
| CTAs | stacked | stacked | stacked | row | row | row | row |
| event row | 1 col | 1 col | 1 col | 76px+1fr | 92px+1fr+auto | same | same |
| hero title | `clamp(33px,9.4vw,42px)` | `clamp(38px,10.5vw,56px)` | ← | ← | `clamp(40px,6.2vw,86px)` | ← | ← |
| logo plaque | static, below | static | static | static | absolute, overlapping | ← | ← |
| nav height | 60px | 60px | 60px | 60px | 68px | 68px | 68px |
| gutter | 18px | `clamp(20px,4vw,56px)` | ← | ← | ← | ← | 64px |

Mobile composition is designed, not shrunk: the hero becomes eyebrow → headline →
brand line → CTAs → image, the plaque stops overlapping (it would collide with the
caption) and becomes a standalone mark, event rows put the action on its own
full-width line so its touch target stays honest, and at 380px the nav tagline is
dropped because it would wrap and push the bar height.

**Gallery tiling was a real defect and was fixed.** The first arrangement
(`g1,g4,g7,g8` wide plus a `tall` cell) left holes under CSS auto-placement. The
spans were recomputed so eight items tile a four-column grid exactly:

```
row 1  g1 g1 g2 g3        4 columns → 3 rows, 0 empty cells
row 2  g4 g5 g5 g6        2 columns → 4 rows, 0 empty cells
row 3  g7 g7 g8 g8
```

The `tall` variant was deleted: a row-spanning cell in an auto-placed grid pushes
everything after it and reliably leaves a hole.

**Overflow protection:** `overflow-x: hidden` on `body`, no `100vw` anywhere, no
negative margins, `overflow-wrap: anywhere` on the elements that can hold a long
unbroken token (emails, venue strings), and the one `white-space: nowrap` in the
hero title is explicitly reset to `normal` at 768px.

---

## 6. What was preserved

| Production behaviour | Status in the prototype |
|---|---|
| EN ⇄ KN translation | Working. 53/53 new keys at parity, all 147 existing keys reused from the real `content.js` |
| Light ⇄ dark theme | Working. `data-theme` on `<html>`, persists to localStorage, updates `meta[name=theme-color]` |
| Section navigation | Working — 24 in-page anchors, `scroll-padding-top` so the fixed nav never hides a target |
| Events data | Working — real `eventsList`, past/upcoming computed from real dates |
| Gallery + lightbox | Working — real `galleryItems`, Escape/arrows/focus-return, focus trapped while open |
| Festival calendar | Working — real `festivalList`, real panchang caveat line |
| Contact | **Mocked.** Validates locally, sends nothing (see §7) |
| Skip link | Working, `#main` target present |
| Responsive images | Working — production's `gallerySrcSet()` reused verbatim |
| PWA / service worker | **Deliberately absent.** No SW is registered, so this preview cannot touch the installed PWA or its `omkar-cache-v5` cache |
| SEO metadata | Prototype-level only (title/description/theme-color). Production's CSP hashes, `ld+json` and manifest were not replicated — see §8 |
| Auth-dependent areas | Not reproduced. No admin surface exists in the prototype |

`src/gallery-srcset.js` copies `GALLERY_SOURCES`, `galleryVariantHref` and
`gallerySrcSet` **verbatim** from production `src/utils/gallery.js:190-231`
(42/42 lines verified identical), so the existing `-480`/`-900` tile pipeline is
reused rather than duplicated. The network half of that module (`fetchPhotoRows`,
`loadGalleryPhotos`, …) was **not** copied: it imports the Supabase client, and
this prototype has no credentials and must not acquire any.

`REDESIGN_SIZES` is new, because the redesigned grid's column widths differ from
the production gallery tab's; production's `GALLERY_SIZES` values would make the
browser pick the wrong candidate.

---

## 7. What is mocked, and why

**The contact form.** It validates in the browser, then reports that the prototype
is not connected to any service. It issues **no** network request. The sandbox has
no `VITE_` credentials (production `config/.env.local` carries no values either),
so `getSupabase()` returns null — reimplementing the insert would have required
inventing credentials, which is forbidden. Production behaviour is untouched.

Verified network surface:

```
fetch( occurrences in src/ ……… 0      supabase references …… 1 (a comment)
XMLHttpRequest ……………………… 0      serviceWorker refs ……… 0
import.meta.env ………………………… 0      VITE_ names in src/ …… 0
```

The only external hosts the app references are `fonts.googleapis.com`,
`fonts.gstatic.com`, `omkarsamithi.com` (the real blog link), and
`www.google.com` (the maps directions link, built from the real venue string).

**Festivals** show real titles and snippets but no computed dates: production
derives those at runtime from panchang data, and the prototype does not
reimplement that. The real caveat line is shown.

---

## 8. Validation report

### What was actually executed

| Check | Result |
|---|---|
| `npm install` | Completed. deps `react`, `react-dom`; devDeps `vite`, `@vitejs/plugin-react` |
| `npx vite build` | **PASS** — 32 modules, 159 ms. `index.html` 1.38 kB · CSS 32.50 kB (7.25 kB gzip) · JS 289.28 kB (86.59 kB gzip) |
| Dev server | Running on `0.0.0.0:5173`, `allowedHosts: true` |
| Preview-proxy compatibility | **PASS** — returns 200 for an arbitrary `Host:` and `Origin:` header |
| Every asset requested by the page | **21/21 → HTTP 200, 0 failures** (all gallery files, all tiles, the logo, icons) |
| Homepage renders | **PASS** — full component tree server-rendered, 20,199 chars of markup, 8 sections, 13 of 16 images carrying a `srcSet` |
| Kannada render | **PASS** — separate KN render, 20,890 chars, 125 `lang="kn"` attributes, Kannada numerals (೧೮) for dates |
| EN/KN structural parity | **PASS** — sections 8/8, images 16/16, buttons 15/15, aria-* 42/42, anchors 24/24, gallery cells 8/8, festival cells 9/9, event rows 2/2 |
| English leaking into the KN render | **PASS** — 0 of 6 probe strings |
| Console output | **ZERO warnings, ZERO errors** across both renders |
| Render purity | Two consecutive EN renders byte-identical — no render-side effects |
| Images missing `alt` | **0** of 16 |
| Keyboard model | 48 interactive elements in tab order; **0** `<a>` without `href`; 0 disabled controls; `tabindex="-1"` on exactly 8 elements (7 closed-drawer controls + the closed lightbox's close button) |
| Focus visibility | `:focus-visible` ring from a per-theme token; `:focus{outline:none}` only removes the ring for pointer users |
| Layout-property animation audit | **0 violations** after two fixes |
| `backdrop-filter` | **0 declarations** (1 occurrence, inside a comment) |
| Animation libraries installed | **0** · icon libraries **0** |
| Reduced-motion coverage | Present at CSS and JS level |
| Gallery grid tiling | **0 empty cells** at both 4-column and 2-column configurations |
| Event date classification | Correct against the clock: sandbox UTC is **2026-12-15**, so e1 (2026-04-01) and e2 (2026-10-02) are Held and e3 (2026-12-18) is the featured next program |
| Repository safety | See §9 |

### What could NOT be tested — stated plainly

**There is no browser in this sandbox.** No Playwright, no Chromium, no Chrome, no
WebKit binary, and `bash` has network access to `registry.npmjs.org` only. So:

- **No real screenshots exist.** §12(B) of the brief cannot be satisfied here. Any
  image presented as a screenshot would be fabricated, so none is.
- **No visual rendering was observed.** Layout, cascade, font loading and painting
  were verified by reading and computing the CSS — not by looking at pixels. The
  responsive matrix above was produced by parsing the media queries and resolving
  them per width, which proves *which rules apply*, not *what the result looks like*.
- **No Safari/WebKit testing.** iOS-specific behaviour is reasoned about from the
  CSS (compositor-only properties, no `backdrop-filter`, no scroll-jacking), not measured.
- **No real browser console.** The zero-warning result comes from a
  `react-dom/server` render with `console.warn`/`console.error` intercepted. It
  catches React-level problems (keys, invalid DOM properties, hook misuse) but not
  runtime-only ones (effects, observers, layout thrash). It did catch one genuine
  defect this way: `fetchpriority` → `fetchPriority` under React 19.
- **Fonts were not verified to load.** `Fraunces`, `Manrope`, `IBM Plex Mono` and
  the two Noto Kannada faces are requested from Google Fonts; your browser will
  fetch them. Fallback stacks are declared for every face.
- **Horizontal overflow was not measured in a browser.** It was audited statically
  (§5). This is the check most worth your own eyes at 360px.
- **Touch interactions were not exercised.** `@media (hover: none)` rules are
  written and verified present, never run on a device.

### Three defects found by this validation, and fixed

1. **`fetchpriority` → `fetchPriority`.** React 19 rejects the lowercase form and
   warns. Caught by intercepting `console.error` during a server render — a check
   that would not have caught it any other way available here.
2. **Two layout properties were being animated.** `.skip-link` transitioned `top`
   and `.name-group li:hover` transitioned `padding-left`. Both reflow. Converted
   to `transform`. The audit that found them now reports zero violations.
3. **The gallery grid left holes.** The original `wide`/`tall` span arrangement did
   not tile under CSS auto-placement. Spans recomputed, `tall` deleted, and the
   tiling now verified at 0 empty cells in both configurations (§5).

Two further anomalies appeared during validation and were traced to **the harness,
not the app** — recorded so they are not mistaken for app behaviour later:
- A render reported as non-deterministic. Cause: both stubs assign to
  `globalThis.window`, so loading the Kannada stub clobbered the English one
  between two calls. Re-running the English render twice before the Kannada stub is
  ever loaded gives byte-identical output.
- An asset count of 20 against 21 distinct URLs. Cause: `urls.txt` had no trailing
  newline, so `while read` silently skipped the last line (`/omkar-logo.png`).
  Re-run: **21 requested, 21 → HTTP 200, 0 failures.**
- A separate incident worth noting: after the harness was moved to `_harness/`,
  `esbuild` failed to resolve `./App.jsx` but the render still "passed", because a
  stale bundle from the previous path was reused. The import was corrected, the
  stale bundle deleted, and every result in this section was regenerated from a
  bundle whose build exit code was checked (`0`) rather than assumed.

### Known issues

1. **Contact form is inert by design** (§7).
2. **Festival dates absent** — real titles and snippets only (§7).
3. **No router.** Single-page anchors. Production has real routes (`src/utils/route.js`);
   converting these sections to routes is part of the eventual patch, not the prototype.
4. **SEO/CSP not replicated.** Production `index.html` carries four inline-script
   `sha256` CSP hashes, `ld+json`, GA host-gating and a manifest link. The prototype
   has none of that, so its `<head>` must not be copied over wholesale.
5. **The prototype uses its own inline localStorage logic.** Production already has
   `src/hooks/useLocalStorage.js` (JSON-encoded, with the same fallbacks) — the real
   implementation should use that hook, not this.
6. **`review/PROTOTYPE/` contains validation scaffolding** (`ssr-check.jsx`,
   `ssr-bundle.cjs`, `ssr-stub*.cjs`, `ssr-output*.html`, `dist/`, `node_modules/`).
   These are harness files, not app files, and are excluded by the prototype's own
   `.gitignore`. They must never enter a patch.

---

## 9. Repository-safety confirmation

```
branch                   arena/01a0ec2c-omkar-app
HEAD                     3cb88e5e93b667525ab99bbdf9f38cf546ab9bd1   [matches base]
commits beyond base      none
tracked files            46
differing from HEAD      42   (38 ' M' + 4 ' D')
staged                   0
```

Those 42 are the pre-existing owner changes that were already in the working tree
before this task. **Nothing in this task modified, overwrote, renamed or deleted a
single one of them.** Every prototype file was written under `review/PROTOTYPE/`,
and every asset was *copied* out of `public/` and `src/data/`, never moved.

```
review/ tracked entries             0
git status under review/            ?? review/        (one untracked directory)
review/PROTOTYPE/node_modules       git-ignored       yes
review/PROTOTYPE/dist               git-ignored       yes
*.patch / *.diff / *.bundle in the prototype   0
*.patch created by this task, anywhere         0
```

**On that last line.** A first sweep reported 48 `.patch` files "created during this
task". That was a bad filter, not a real finding, and it was checked rather than
published. All 48 are pre-existing: 12 in the repository root (the owner's own
`omkar-roundNN.patch` files including `omkar-ux-redesign.patch`), 19 in
`patches/archive/`, 6 in `review/CONSOLIDATED/`, 5+5 in `review/PHASES*/`, 1 in
`review/charter-a-phase2/`. Every one carries mtime `2026-12-15 16:53:26` — the
sandbox snapshot-restore time, identical across all of them, which is not a write
pattern. The Task-11 finals were re-hashed and still match their recorded values
exactly:

```
699afd423f952f4034b34d2f916df4007a75a3016841defa3d4cfcefa6455887  phase1.patch
48ec4db6c987213e60b0cc230ec8ef7a564d57d361d2bf5a4056f04b322ed456  phase2.patch
2a22fbc2dd12b60d2275a668a5426aafb059596ad4a26588fb625f29cb870d13  phase3.patch
e57e1c18e8bb7c88336b600c3313d3625661dedd8992cdf3c597561217020821  phase4.patch
919fe14da9b1a0be983cdd9b483962b8ca5259dee40a1dbd30d353ba0eba3f8f  omkar-fixes.patch
```

Nothing was created, modified or moved. **The redesign patch does not exist.**

Not touched: production Supabase data, auth settings, environment variables, DNS,
Vercel configuration, `vercel.json`, `public/sw.js`, `public/manifest.webmanifest`,
`src/utils/supabase.js`. No migrations, no deployments, no pushes, no notifications
sent, no messages written.

> **Note on a counting error I made and corrected.** My first status check reported
> "38 modified" against a remembered baseline of 42. I stopped and investigated
> rather than reporting the lower number. The cause was my own `grep -c '^ M'`,
> which counted modifications but silently skipped the four ` D` deletions.
> `git diff --name-only` gives **42**, matching the baseline exactly. The
> discrepancy was in my measurement, not in the repository.

---

## 10. Approval gate — STOPPED

Per §13 of the brief, work stops here. **No `.patch`, no consolidated diff, no
implementation bundle has been produced. Nothing has been applied to the real
repository, committed, pushed or deployed.**

Expected next: several rounds of visual change requests, all made **only** inside
`review/PROTOTYPE/`. Silence, change requests and requests to look at the preview
are not approval.

Only after the explicit words *"I approve the final design and authorise patch
generation"* may the patch stage begin, which will then produce: an approved-vs-original
comparison, a clean reviewable patch of only approved changes, exclusion of all
sandbox artefacts, SHA-256 plus a file manifest and change summary, verification
that it applies cleanly to `3cb88e5e93b667525ab99bbdf9f38cf546ab9bd1`, and test and
build results. **Until then the patch must not exist.**

---

## Manual steps for you

1. Open `https://5173-iwgtuk5xumulykgnkfm7k.e2b.app` and review the design.
2. Check it on a real phone at 360px — horizontal overflow is the one thing I could
   not measure.
3. Toggle the theme and the language, and try the gallery lightbox with the keyboard
   (Tab to a photograph, Enter, then ← → and Escape).
4. Turn on your OS "reduce motion" setting and reload, to confirm nothing is left
   invisible.
5. Send visual change requests. I will make them in the prototype only.
6. When — and only when — you are satisfied, say the exact words: *"I approve the
   final design and authorise patch generation."*
