# TWA / Google Play publishing readiness — audit and fix pack

Audited against your working tree, which matches base
`5f552ff35f942282201edac2c529fc1d70229467` on **30 of 33** checked files
(verified by `git hash-object` against your own `review/CONSOLIDATED/EXPECTED-BLOBS.txt`).
`vercel.json` was separately confirmed as yours by matching **10/10** of the line
positions from your paste. The three that differ are `package.json`,
`package-lock.json` — which `EXPECTED-BLOBS.txt` itself documents as
npm-ordering-sensitive — and `vercel.json`, now resolved.

**Stack is Vite 8 + React 19, not Next.js.** Requirement mapping:

| asked for | real equivalent |
|---|---|
| `app/manifest.ts` | `public/manifest.webmanifest` |
| `next.config.*` | `vite.config.js` + `vercel.json` |
| `middleware.ts` | **does not exist** — no edge layer; `vercel.json` only |
| root `<head>` in `app/layout.tsx` | `index.html` (195 lines, `</head>` at 190) |
| `app/not-found.tsx` | **N/A** — routing is fragment-based (`#/hub`), pathname is always `/` |
| `app/error.tsx` | `src/components/ErrorBoundary.jsx`, mounted at `src/main.jsx:9` |

Nothing here has been applied to your repository.

---

## 1. Web app manifest

| item | verdict | evidence |
|---|---|---|
| manifest location | **PASS** | `public/manifest.webmanifest`, valid strict JSON |
| `<link rel="manifest">` in `<head>` | **PASS** | `index.html:116` — `<link rel="manifest" href="/manifest.webmanifest" />`; head closes at line 190 |
| served with a manifest MIME type | **PASS** | `vercel.json:38-39` sets `Content-Type: application/manifest+json`, `Cache-Control: public, max-age=3600` |
| CSP permits it | **PASS** | `manifest-src 'self'` in the `vercel.json:51` `/(.*) ` rule |
| `name` non-empty | **PASS** | `"Omkar Samithi"` |
| `short_name` ≤ 12 chars | **FAIL — by your own ruling** | 13 characters. See §6 below |
| `start_url` | **PASS** (value) | `"/"`; pinned by `round46-pwa.test.js:22` |
| `start_url` resolves to HTTP 200 | **PASS — verified live** | PWABuilder `ServesHtml` (Required) **Passed** against `https://omkarsamithi.com` |
| `scope` = `"/"` | **PASS** | pinned by `round46-pwa.test.js:23` |
| `display` | **PASS** | `"standalone"`; pinned by `manifest-icons.test.js:78` |
| `theme_color` | **PASS** | `#170B10`, valid 6-digit hex |
| `background_color` | **PASS** | `#170B10`, valid 6-digit hex |
| `id` explicitly defined | **PASS** | `"/"`; pinned by `round46-pwa.test.js:14` |
| 192×192 PNG `purpose: any` | **PASS** | `public/icon-192.png` is really 192×192, 66,149 B |
| 512×512 PNG `purpose: any` | **PASS** | `public/icon-512.png` is really 512×512, 334,161 B |
| 512×512 PNG `purpose: maskable` | **PASS** | `public/icon-maskable-512.png` is really 512×512, 189,883 B |
| 4th icon truthful | **PASS** | `omkar-logo.png` declares 220×220 and is 220×220, 87,200 B |
| all four, independently | **PASS** | PWABuilder `IconSizesAreValid`, `IconsAreFetchable`, `IconTypesAreValid`, `ImagesAreNotBase64Encoded` all **Passed** — it downloaded each icon and compared real pixels to the manifest, corroborating the IHDR measurement |
| maskable artwork inside the safe zone | **UNVERIFIED** | pixel dimensions cannot prove the subject sits inside the inner 80%. `manifest-icons.test.js:161-169` records that only `icon-maskable-512.png` may claim maskable, but nothing measures its padding. Needs the visual check in `PROBE-2.md` |

**Advisory, not a blocker.** `index.html:26` rewrites the `<meta name="theme-color">`
to `#FAF7F2` in light mode, but the manifest's `theme_color` stays `#170B10`.
Android takes the splash and status-bar colour from the manifest, so a
light-theme visitor gets a dark status bar. Cosmetic; flagging it because it is a
real inconsistency between two files.

## 2. Service worker and offline fallback

| item | verdict | evidence |
|---|---|---|
| worker file | **PASS** | `public/sw.js`, cache `omkar-cache-v5` at line 6 |
| registration | **PASS** | `src/App.jsx:242-243` registers `/sw.js` — root scope, correct for a TWA |
| `install` handler | **PASS** | `public/sw.js:26`, precaches `PRECACHE` at `:12-18` |
| `activate` handler | **PASS** | `public/sw.js:36`, purges every older cache |
| `fetch` handler | **PASS** | `public/sw.js:203` |
| navigation offline fallback | **PASS** | catch-all at `:308-325` ends in `caches.match("/index.html")`; `/index.html` is precached at `:14`. The intent is documented at `:259-261`. Behaviourally tested at `tests/round82-sw-caching.test.js:259` — *"still falls back to the cached document for a NAVIGATION that fails offline"* |
| registers without console errors | **PASS, with a caveat** | `src/App.jsx:243` is `.catch(() => {`. A failed registration is silently swallowed, so you would never see one. Advisory only |

## 3. Digital asset links

| item | verdict | evidence |
|---|---|---|
| `public/.well-known/assetlinks.json` | **MISSING** | absent, and `git ls-files` has no `well-known`/`assetlinks` match. **This is the hard Play blocker** |
| not intercepted by an auth guard | **PASS** | no middleware layer exists; the admin gate is client-side in `src/admin/useAdminSession.js` and cannot block a static file |
| not intercepted by a redirect | **PASS** | the only rule is `vercel.json:78` `/:path*` → `:85` `https://omkarsamithi.com/:path*`, `permanent: true`, host-gated at `:79-84` to **`omkar-app.vercel.app` only**. It cannot fire on the canonical host. `round46-pwa.test.js:53-66` pins that every catch-all carries a host condition |
| not intercepted by locale routing | **PASS** | no locale routing; language is React state |
| `Content-Type: application/json` | **UNVERIFIED** | Vercel derives it from the `.json` extension, and no header rule overrides it. Confirm live after deploy |
| valid JSON structure | **PASS once created** | the supplied file carries the exact `relation`, `namespace`, `package_name` and `sha256_cert_fingerprints` shape |

## 4. Routing, auth and Play policy

| item | verdict | evidence |
|---|---|---|
| public `/privacy` route | **MISSING** | zero `privacy` hits in `src/` and in `git ls-files`; the only `delete`/`account` match anywhere is `tests/round67-event-delete.test.js` |
| `/privacy` excluded from auth | **N/A — PASS** | no middleware exists to exclude it from |
| user registration | **absent** | no `signUp` anywhere |
| user login | **present, admin-only** | `src/admin/client.js:48 signInWithGoogle`, `:65 signInWithOAuth`, `:90 checkAdmin`; `src/admin/useAdminSession.js:14` |
| in-app account deletion | **MISSING** | no `deleteAccount` anywhere |
| public account-deletion route | **MISSING** | — |
| hardcoded `http://` mixed content | **PASS** | three hits, none fetchable: `public/sitemap.xml:2` XML namespace, `public/sw.js:451` a comment (`"http://"` with no host, so it cannot be a URL), `src/styles.css:2377` SVG namespace inside a `data:` URI |
| redirect loops | **PASS** | one rule, host-gated. `round46-pwa.test.js:34-51` exists precisely because a www→apex hop once closed a circle with an external apex→www hop and produced `ERR_TOO_MANY_REDIRECTS`; the test forbids that recurrence |
| canonical host | **RESOLVED — apex** | PWABuilder fetched `https://omkarsamithi.com` and reported `url`, `webManifest.url` and `serviceWorker.url` all on the **apex**, with no www anywhere. Your `README.md` is right; the `round46-pwa.test.js:36-37` comment describes an external apex→www hop that no longer exists. Its *assertion* — never add a second opposing hop — is still correct and still passes |

## 5. TWA mobile UX and viewport

| item | verdict | evidence |
|---|---|---|
| `viewport-fit=cover` | **PASS** | `index.html:9`; guarded by `tests/round50-ios.test.js:14` |
| `safe-area-inset-*` handling | **PASS** | `styles.css:191` sticky header top inset, `:1227` header at the narrow breakpoint, `:1205` footer bottom inset, `:1210` a bottom-anchored element, `:1035-1036` toast top and right. Fixed header **and** bottom bar are both covered |
| install banner suppressed in standalone | **PASS by absence** | no `beforeinstallprompt`, `installPrompt`, `isStandalone` or `android-app://` anywhere — there is no banner to suppress |
| standalone detection exists | **PASS** | `src/utils/push.js:56-58` checks `display-mode: standalone`, `display-mode: fullscreen` and `navigator.standalone` to gate the push opt-in. Correct behaviour for a TWA |
| `app/not-found.tsx` | **N/A** | no pathname routing exists; `#/unknown` falls through to the hub by `src/utils/route.js` design |
| `app/error.tsx` equivalent | **PARTIAL** | `src/components/ErrorBoundary.jsx` exists, is bilingual and themed, but its only control is `window.location.reload()` at `:37`. Because routing is fragment-based the pathname is always `/`, so a reload re-enters the view that just threw. In a TWA there is no toolbar to escape with. Fix in `OPTIONAL-decisions/ErrorBoundary.jsx` |

---

## 6. Two conflicts I will not resolve for you

### a) `short_name` — Play guidance vs an explicit round-66 ruling

Your `short_name` is `"Omkar Samithi"`, 13 characters. Play's launcher guidance
is ≤12. But `tests/round66-client-cuts.test.jsx:115` pins the exact string, and
lines 16-17 record why:

> 3. THE INSTALLED APP IS "OMKAR SAMITHI" — manifest short_name and the iOS
>    home-screen label, **not the bare "Omkar" the phone launcher showed.**

Round 66 *rejected* the short form deliberately. Changing it reverses a recorded
ruling, breaks that test, and changes the label on every installed user's home
screen. That is your call, so I did not make it. `index.html:120` pins
`apple-mobile-web-app-title` to the same string.

**PWABuilder does not flag it.** Its `ShortName` capability is Required-level and
**Passed** — the check is existence-only and never measures length. So ≤12 is
launcher ergonomics, not a store requirement, and it now sits against an
explicit ruling, a pinned test, and a visible relabel of every installed icon.

**Recommendation: leave it as `"Omkar Samithi"`** and record the 13-character
name as an accepted deviation. If you overrule me, the change is two edits and I
verified it breaks **exactly one** test:

1. `OPTIONAL-decisions/manifest.webmanifest` → `public/manifest.webmanifest`.
   Diff is one line; `id`, `start_url`, `scope`, `display`, all four icons and
   `name` are untouched, so every other manifest pin still passes.
2. `tests/round66-client-cuts.test.jsx:115` — change the expected string.

`"OmkarSamithi"` is exactly 12 and passes the letter of the guidance, but
launchers clip around 10-12 characters, so it would still render as
`OmkarSamit…`. My recommendation if you change it at all: `"Omkar"`.

### b) Canonical host — apex or www

`tests/round46-pwa.test.js:34-42`:

> Round 48 shipped a host-conditional 308 from www.omkarsamithi.com to the apex
> here. An external hop (registrar forwarding / the Vercel domain setup) already
> sends the apex to www, so the return hop closed a circle … The www/apex
> relationship is owned by that external layer alone.

That makes **`www.omkarsamithi.com`** the serving host. Your `README.md` says
the opposite. **This must be settled before generating the TWA**, because
Bubblewrap bakes one host into the APK and `assetlinks.json` must resolve on
exactly that host. `PROBE-2.md` section B settles it empirically in two lines.

---

## 7. What to apply

Copy these three files. Nothing else in the main pack is optional or
destructive, and no existing file is modified:

```
review/TWA/public/.well-known/assetlinks.json   -> public/.well-known/assetlinks.json   NEW
review/TWA/public/privacy/index.html            -> public/privacy/index.html            NEW
review/TWA/public/account-deletion/index.html   -> public/account-deletion/index.html   NEW
review/TWA/tests/twa-readiness.test.js          -> tests/twa-readiness.test.js          NEW
```

```powershell
cd C:\Users\Dell\Omkar-App-repo
New-Item -ItemType Directory -Force -Path 'public\.well-known','public\privacy','public\account-deletion' | Out-Null
```

Then, after copying, confirm git will actually track the dot-directory:

```powershell
git check-ignore -v public/.well-known/assetlinks.json
```

Expected: **no output**. If it prints a rule, `.gitignore` is swallowing it and
the file will never be committed — tell me which rule and I will add the
negation. Remember that in `.gitignore` the **last** matching rule wins, so a
negation placed above the rule it undoes is a silent no-op.

### Why the legal pages are directories

`public/privacy/index.html` is served at `/privacy` as a **filesystem hit** —
HTTP 200, no JavaScript, no dependency on an SPA fallback. Your `vercel.json`
has **no `rewrites` key at all**, so a bare `/privacy` route would otherwise rely
entirely on whatever Vercel's `vite` preset implies. Vercel's routing order is
headers → redirects → before-files rewrites → **filesystem** → after-files
rewrites, so a real file wins over any fallback and cannot be swallowed by one.
`cleanUrls: true` (`vercel.json:7`) makes `/privacy` resolve without a trailing
slash.

Both pages use inline `<style>` only — permitted by your `style-src 'self'
'unsafe-inline'` — and contain **no `<script>` element**, so the four `sha256-`
sources pinned in `vercel.json` are untouched. `tests/twa-readiness.test.js`
asserts that to keep it true.

### Placeholders the suite blocks on

| file | placeholder | source |
|---|---|---|
| `assetlinks.json` | `REPLACE_ME.com.omkarsamithi.twa` | the `applicationId` Bubblewrap puts in `build.gradle` — must match byte for byte |
| `assetlinks.json` | the 95-char fingerprint | Play Console → **Setup → App integrity → App signing key certificate → SHA-256** |
| both legal pages | `REPLACE_WITH_CONTACT_EMAIL` ×5 | a mailbox the Samithi reads |
| both legal pages | `REPLACE_WITH_DATE` ×4 | today |

Use the **App signing key**, not the upload key. Play re-signs every build with
its own key; assetlinks carrying the upload-key fingerprint verifies locally and
then fails in production. The value is 32 colon-separated uppercase hex pairs —
95 characters, which the test asserts exactly. Do not paste your keystore
password anywhere, including to me.

### Existing tests your new files must not break — checked

- `tests/repo-hygiene.test.js:124-147` sweeps all of `public/` for credentials.
  It looks only for `eyJ…` JWT shapes, `.env` filenames and `BEGIN … PRIVATE KEY`
  blocks. A hex fingerprint and an email address match none of them. **Safe.**
- `tests/repo-hygiene.test.js:66` forbids `.patch`/`.diff` under `public/`.
  These are `.json` and `.html`. **Safe.**
- `tests/csp-coverage.test.js` recomputes hashes from `index.html` only. These
  pages add no script. **Safe.**
- `tests/style-guards.test.js:40-53` and `tests/manifest-icons.test.js` read the
  manifest, which the main pack does not change. **Safe.**
- `tests/portability-guards.test.js:52` sweeps every test file for
  `import.meta.url).pathname`. The new file uses the house
  `fileURLToPath(new URL("..", import.meta.url))` and folds CRLF at line 53.
  **Safe.**
- `.github/workflows/ci.yml:36` carries a test count **in a comment**
  (`node 65 files / 988 tests`). No test pins it, so adding a file cannot fail
  CI — but the comment is already stale and will drift further. Worth updating
  whenever you next touch that file.

### Optional

`OPTIONAL-decisions/ErrorBoundary.jsx` → `src/components/ErrorBoundary.jsx`.
Purely additive: a comment block, a `static backToHub()` and a second
`btn-quiet` button (`btn-quiet` already exists in `styles.css` and is used three
times). No test references `ErrorBoundary` or `location.reload`, so nothing is
pinned. It closes the §5 PARTIAL.

---

## 8. Manual steps for you

1. Run `PROBE-2.md` section B and tell me whether `www` or the apex serves
   directly. **Do this first** — it decides the Bubblewrap host.
2. Copy the four files in §7.
3. Run `git check-ignore -v public/.well-known/assetlinks.json` and confirm no
   output.
4. Fill the nine placeholders.
5. `npm run test -- tests/twa-readiness.test.js` — expect green. Then the full
   `npm run test` and the DOM tier, to confirm nothing regressed.
6. `npm run build`, then confirm `dist/.well-known/assetlinks.json`,
   `dist/privacy/index.html` and `dist/account-deletion/index.html` all exist.
   Vite copies `public/` verbatim, but dot-directories are worth checking rather
   than assuming.
7. Deploy to a preview URL and run `PROBE-2.md` sections A and C against it.
8. Only then generate the TWA — `npx --yes @bubblewrap/cli init --manifest
   https://<canonical-host>/manifest.webmanifest`. That is an external CLI, not a
   project dependency; nothing is added to `package.json`.
9. Verify with Google's own endpoint:
   `https://digitalassetlinks.googleapis.com/v1/statements:list?source.webSite=https://<canonical-host>&relation=delegate_permission/common.handle_all_urls`
10. §6a (`short_name`) — my recommendation is now to **leave it**; confirm or
    overrule. §5 (ErrorBoundary) is still worth applying.
11. Play Console: paste the `/privacy` URL into **App content → Privacy policy**,
    and the `/account-deletion` URL into the **Data safety** form. Note that the
    form will ask about the IP hash your Phase 3 rate limiter stores in
    `public.message_rate` — the policy discloses it, so the two must agree.

## 9. What I could not verify

- **Any live HTTP response.** This sandbox reaches only `registry.npmjs.org`,
  `pypi.org` and `files.pythonhosted.org`. `start_url` → 200, the deployed
  `Content-Type` of `assetlinks.json`, and the www/apex behaviour are all
  untested. `PROBE-2.md` runs them from your machine.
- **The maskable icon's safe zone.** I confirmed 512×512 real pixels. I cannot
  confirm the artwork sits inside the inner 80% without rendering it.
- **The Play signing fingerprint.** Not derivable from anything in this repo.
- **Whether Vercel's `vite` preset adds an SPA fallback.** Irrelevant to the two
  legal pages, which are filesystem hits, but it decides what `/nonexistent`
  returns.
- **The Kannada legal copy.** I wrote it, and it needs a native reviewer. Both
  pages state that the English text governs in case of divergence.
- **Whether Play requires account deletion here.** Your only sign-in is an
  allow-listed admin Google OAuth with no public registration, so the rule
  arguably does not apply. I shipped the page as insurance because reviewers
  routinely flag any Google sign-in and the cost is one static file.

## 10. Corrections to my own earlier work this turn

- I first reported that this sandbox's checkout was stale and unusable, on the
  strength of `git rev-parse HEAD:<path>` disagreeing with your base for 8 of 8
  files. **That was the wrong command** — it reads the committed blob, not the
  file. Hashing the working tree with `git hash-object` gives 30 of 33
  identical. The audit above is against your real files.
- My first `short_name` fix silently reversed round 66. Withdrawn to
  `OPTIONAL-decisions/`.
- My first test suite asserted a literal `request.mode === "navigate"` branch in
  `sw.js`. The behaviour is correct and already tested behaviourally at
  `round82-sw-caching.test.js:259`; the assertion was both wrong and
  duplicative. Removed, along with icon and viewport assertions that duplicate
  `manifest-icons.test.js` and `round50-ios.test.js`.
- My mixed-content allowlist first used trailing slashes
  (`http://www.w3.org/`) against a regex that stops before the `/`, so it never
  matched and would have falsely flagged your sitemap and CSS. Now exact-host,
  which also blocks `http://www.w3.org.evil.com`. Validated both directions:
  clean on your three real hits, 4/4 caught on a negative control.
- My `<script>` assertion first failed on my own legal pages, because an
  explanatory comment mentioned the tag. The test now strips HTML comments
  before asserting.

---

## 11. PWABuilder live verdict, and what it does NOT cover

Run against `https://omkarsamithi.com` on 2026-12-14, status `Completed`,
`canPackage: true`. **53 capabilities: 24 Passed, 21 Failed, 8 Skipped — and 0 of
13 Required-level entries failed.**

| level | Passed | Failed | Skipped |
|---|---|---|---|
| Required | 12 | **0** | 1 (`ShortcutIconsAreFetchable`, skipped only because there are no shortcuts) |
| Recommended | 9 | 2 | 5 |
| Optional | 1 | 7 | 2 |
| Feature | 2 | 12 | 0 |

This closes three items I had marked UNVERIFIED, because PWABuilder reached the
live site and I could not: `start_url` → 200, all four icons fetchable with valid
types and real dimensions, and HTTPS. It also proves the **canonical host is the
apex** — every URL in the report is `omkarsamithi.com` with no `www`.

One useful log line: *"No service worker URL found via HTML parsing … Found
service worker URL https://omkarsamithi.com/sw.js via Puppeteer."* That is
expected — the worker is registered from JavaScript at `src/App.jsx:242-243`, not
declared with a `<link>`, so a parser that does not execute JS cannot see it.
PWABuilder fell back to a headless browser and found it. Not a defect.

### Triage of the 21 failures — most are noise for an Android TWA

**Do not add these two.** `prefer_related_applications` and `related_applications`
are Optional and Failed, and that is the correct state. Your TWA *is* the Play
app; declaring a related native application and asking browsers to prefer it is
circular, and it can make Chrome offer to install the store app from inside the
store app's own install flow. Leaving them absent is right.

**Windows/Edge-only, irrelevant here** (11): `Widgets`, `EdgeSidePanel`,
`WindowControlsOverlay`, `TabbedDisplay`, `NoteTaking`, `FileHandlers`,
`ProtocolHandlers`, `ShareTarget`, `LaunchHandler`, `ScopeExtensions`,
`DisplayOverride`. None affects an Android TWA. Note `DisplayOverride` failing
also fails `WindowControlsOverlay` and `TabbedDisplay`, which key off the same
field — three failures from one omission you should not make.

**Handled somewhere other than the web manifest** (2): `Orientation` is set by
Bubblewrap in the generated Android manifest, not here. `IarcRatingId` comes from
the Play Console rating questionnaire.

**Not worth it for this app** (3): `PeriodicSync`, `BackgroundSync`, `Direction`
(English and Kannada are both LTR, so `dir` adds nothing).

**Genuinely worth considering** (3):
- `Shortcuts` — maps directly onto routes you already have. Android long-press
  app shortcuts to `#/events`, `#/gallery`, `#/about` cost four manifest lines
  each. **Caution:** adding them activates `ShortcutIconsAreFetchable`, which is
  Required-level and currently Skipped, so each shortcut needs a real fetchable
  icon. Pointing them at the existing `icon-192.png` satisfies it.
- `Screenshots` — enriches the install dialog. Separate from the Play listing
  screenshots, which are mandatory there regardless.
- `Categories` — one line of store metadata.

None of the three breaks an existing test: `round46-pwa.test.js` pins `id`,
`start_url`, `scope` and `icons.length`; `manifest-icons.test.js` pins `display`
and `icons.length`; `style-guards.test.js` pins icon paths. Adding new top-level
members touches none of them. Say the word and I will write them.

### What PWABuilder does not check at all

`canPackage: true` means PWABuilder can generate an APK. **It does not mean the
app is Play-ready.** PWABuilder never looks at:

- `/.well-known/assetlinks.json` — still **MISSING**, still the hard blocker.
  Android verifies it at install time; without it the TWA shows a URL bar forever.
- a privacy policy URL — Play Console requires one in **App content**.
- account deletion — Play Console's **Data safety** form.
- mixed content, `safe-area-inset` handling, or the error-fallback escape hatch.

All four MISSING items from §3 and §4 stand exactly as reported.

### Use PWABuilder to generate assetlinks.json rather than hand-filling mine

In **Package for Stores → Android**, PWABuilder asks for the package id and the
signing-key fingerprint and emits both the bundle **and a ready-made
`assetlinks.json`**. That file is authoritative — drop it into
`public/.well-known/assetlinks.json` in place of my placeholder version.
`tests/twa-readiness.test.js` validates whatever you put there, so it will confirm
the generated one has the right shape, a real package id and a 95-character
fingerprint.
