# NEXT-STEPS — the four open items, in the order they should be done

> **STATUS 2026-12-05 late evening: ITEM 1 IS CLOSED.** `cff5c00` (lockfile bump) and `5f552ff`
> (`installCommand: npm ci` + `engines.node: 22.x`) are both on `origin/main`, and production is
> verified on the bumped toolchain: `/assets/dist-BksVCYse.js` -> 200, `/assets/dist-DvjAMUvs.js` -> 404,
> and the live bundle carries both env-derived literals and all three B4 markers. `npm audit` reports
> 0 vulnerabilities. Items 2, 3 and 4 are unchanged and are decisions, not defects.
>
> The live entry chunk is `index-CWfxxHjq.js` and will **never** equal a local build's `index-*.js`,
> because Vite inlines `import.meta.env.VITE_*` as string literals and production has seven of them.
> See §1c for the permanent parity recipe.

## 1b. Finishing item 1 — the second commit

Run this. It uses npm's own writer for `package.json`, so there is no hand-editing and no encoding risk:

```powershell
$repo = "C:\Users\Dell\Omkar-App-repo"
cd $repo

$v = Join-Path $repo "vercel.json"
$t = [IO.File]::ReadAllText($v)
$t = $t.Replace('"installCommand": "npm install",', '"installCommand": "npm ci",')
[IO.File]::WriteAllText($v, $t, (New-Object System.Text.UTF8Encoding $false))

npm pkg set engines.node=22.x
npm install --package-lock-only --no-audit --no-fund

git hash-object package.json package-lock.json vercel.json
```

Want, in this order:

```
3c5773aa1b00b079f8046a39a2fa606670cdc060   package.json
8ede062887e0d186251c815bfee33ab1e9c0613c   package-lock.json
98114230f4eabd6590334f0fd12168be079c812f   vercel.json
```

If `package.json` differs (npm 10.9.9 may format differently from the 10.9.8 I tested on), check the
content instead — these two are the functional requirement:

```powershell
node -p "JSON.stringify(require('./package.json').engines)"   # want {"node":"22.x"}
node -p "require('./vercel.json').installCommand"             # want npm ci
```

`npm install --package-lock-only` is not optional: `engines` in `package.json` must be mirrored into the
lockfile's root entry, or the next `npm install` rewrites it and leaves a dirty tree. Then the gates,
commit all three files, and push.

---


State: production verified (see `FLAW-REGISTER.md` §E). Four items remain, and only one of them is
urgent by calendar.

**Order matters.** Item 1 first, because production is not currently built from your lockfile — until
that is fixed, no build-level comparison between your machine and the live site means anything.

---

## 1. Dependency bump + reproducible production build

### What was measured

`npm audit` against your lockfile reports **6** vulnerabilities (1 critical, 3 high, 2 moderate).
Your machine reported 5 a few hours earlier; the advisory database moved. Neither count was wrong.

**None of the six ships to a visitor.** This was checked, not assumed:

| Package | Severity | Where it comes from | In `dist/`? |
|---|---|---|---|
| `cross-spawn` | **critical** | `eslint` | no |
| `vite` | high | devDependency | no |
| `source-map-js` | high | `vite` → `postcss` (build time) | no |
| `zod` | high | `eslint-plugin-react-hooks` (a lint plugin) | no |
| `@vitest/mocker` | moderate | `vitest` | no |
| `vitest` | moderate | devDependency | no |

Your production dependency set is four packages — `@supabase/supabase-js`, `lucide-react`, `react`,
`react-dom` — and `supabase-js` pulls nothing. Grepping `dist/assets/*.js` for `zod`, `cross-spawn`,
`source-map` and `launch-editor` returns zero hits for all four.

**So this is not a production-security fix.** It is a local-toolchain fix, and it still matters:
**three of the six advisories are Windows-specific** and you develop on Windows — `cross-spawn`
command injection when spawning batch files (the critical one), `launch-editor` omitting `%` escaping
on Windows (inside `vite`, so inside `npm run dev`), and a Windows backslash traversal of the
`@vitest/mocker` allowlist. You run eslint, the dev server and vitest on that machine constantly.

### The second half, which is the more important one

Production was **not** being built from your lockfile:

```
vercel.json           "installCommand": "npm install"     <- not npm ci
package.json          4 of 4 dependencies, 14 of 14 devDependencies are ^/~ ranges
package.json          no "engines" field  -> Vercel chose its own Node
ci.yml                npm ci, actions/setup-node node-version: 22
deploy-vercel.yml     npm ci, node-version: 22
```

The evidence: `omkarsamithi.com` serves `assets/index-kuGI8iUY.js`, while a local build of the same
commit produces `index-C8KZrKTM.js` on vite 8.3.1 and `index-DUmwB2aN.js` on vite 8.4.1. Production
matches **neither**. That is what unpinned resolution looks like — CI was verifying a locked
dependency set while production was built from whatever `npm install` resolved that day, on a Node
version nobody had pinned.

Source parity was confirmed independently before concluding anything was wrong: the live bundle
contains Charter B's `alertsEnableFail`, `alertsDisableFail`, `alertsRemoveFail` and
`would not start notifications`. Production is running your source. Only its toolchain differed.

### Do it yourself — three commands and two one-line edits

This is the recommended route. Your own npm generates the lockfile, so there is nothing to transfer
and nothing to go stale:

```powershell
cd C:\Users\Dell\Omkar-App-repo
npm audit fix
```

**Do not use `--force`.** Without it, every bump lands inside your existing `^`/`~` ranges, so
`package.json` is untouched and only `package-lock.json` changes. Measured result: 0 vulnerabilities.

Then two manual edits. **Make them in an editor, not with PowerShell** — `Set-Content -Encoding utf8`
in PowerShell 5.1 writes a BOM, and `JSON.parse` on a BOM-prefixed file throws, which would break both
`vercel.json` consumers and the tests that parse it.

`vercel.json` line 4:

```diff
-  "installCommand": "npm install",
+  "installCommand": "npm ci",
```

`package.json`, immediately after `"private": true,` (line 5):

```diff
   "private": true,
+  "engines": {
+    "node": "22.x"
+  },
```

`22.x` matches the `node-version: 22` both workflows already pin, and your local Node is v22.23.5 —
so all three environments finally agree.

Then verify before committing:

```powershell
npm audit
npx vitest run
npx vitest run --config tests/dom/vitest.config.js
npx eslint .
node --check public/sw.js
npx vite build
```

| Check | Want |
|---|---|
| `npm audit` | **found 0 vulnerabilities** |
| node tier | 69 files / 1056 tests |
| DOM tier | 12 files / 123 tests |
| eslint | 0 problems |
| `node --check` | no output |
| build | **new** names: `index-DUmwB2aN.js` 334.12 kB, `dist-BksVCYse.js` 214.03, `AdminApp-CQbLNRVY.js` 24.12, `index-D0z-mgbS.css` 60.48 unchanged |

The tests are your safety net on the JSON edits: `tests/csp-coverage.test.js` parses `vercel.json` and
`tests/repo-hygiene.test.js` asserts its `outputDirectory`, so a BOM or a stray comma fails loudly.

```powershell
git add package.json package-lock.json vercel.json
git commit -m "build: pin Vercel to the lockfile and Node 22; clear six npm advisories"
git push origin main
```

### Alternative: apply the tested patch instead

If you would rather have byte-identical results to what I measured, the patch is
`omkar-deps-and-reproducible-build.patch` — **33,227 bytes**, sha256
`e27411f33cbbd7ad7e1613d476eaf878c80a03c55dc87ce03c2c58647e468409`, **2 commits**:

1. `15c57df` deps: clear six npm advisories with a lockfile-only bump
2. `ab3676a` build: make Vercel build from the lockfile, on the Node CI uses

```powershell
git am <path>\omkar-deps-and-reproducible-build.patch
npm ci
npx vitest run
```

Replay-verified from your content: `git am` clean, tree `bf1f98fdca751e6cba9a5565e21bac1dff71d1db`,
`npm ci` exit 0 with 0 vulnerabilities, 69 files / 1056 tests, DOM 12 / 123, eslint 0, build producing
the new chunk names above.

Key version deltas: vite 8.3.1→**8.4.1**, vitest 5.0.2→**5.1.2**, rolldown 1.2.11→**1.3.4**,
cross-spawn 7.0.6→**7.1.2**, source-map-js 1.2.1→**1.3.0**, zod 4.6.5→**4.6.7**,
postcss 8.5.28→**8.5.34**, plus two new transitive packages.

### What changes as a result — read this before you push

- **Shipped bytes change.** rolldown 1.2.11→1.3.4 changes codegen, so all three JS chunk names
  change. Returning visitors re-download ~350 kB once. The CSS hash does not change.
- **The CSP is unaffected — verified, not assumed.** All five inline scripts in the built
  `index.html` are byte-identical between the two builds, all four classic-script hashes remain in
  the allow-list, and the fifth (`application/ld+json`) remains correctly unhashed. The only
  difference in the built HTML is the one asset filename.
- **`verify-latest.ps1` will report DRIFT on exactly three files** — `package.json`,
  `package-lock.json`, `vercel.json`. That is expected. Their new blobs:

  ```
  ba4dad18ec4b58a6150219b39f7778c322718c60  package.json
  e629547b2504f4909ae4f25e9632f2320b8c1567  package-lock.json
  98114230f4eabd6590334f0fd12168be079c812f  vercel.json
  ```

  Ask me to regenerate the checker and `EXPECTED-BLOBS.txt` once you have applied it, or edit those
  three lines yourself — they are the only three that move.
- **The parity check becomes meaningful.** After this, a local `npx vite build` and production should
  produce the *same* asset names. Your earlier CRLF-checkout build produced `index-C8KZrKTM.js`,
  identical to my LF build, so line endings do not affect the bundle — which is why the names, once
  the toolchain is pinned, should agree exactly.
- **One thing that will never match:** `dist/index.html` byte size. Your build reports 9.31 kB, an LF
  build reports 9.11 kB, and both are correct — your `index.html` has 195 lines and a
  `core.autocrlf=true` checkout adds a `\r` to each. Compare **asset names**, never `dist/` bytes.

### Rollback

```powershell
git revert --no-edit HEAD          # if you committed both changes in one commit
```
or, before pushing: `git reset --hard e450f14`.

## 1c. The permanent parity recipe

Measured on one commit with one toolchain, varying only the environment:

| env | `index-*.js` | `AdminApp-*.js` | CSS | `dist-*.js` |
|---|---|---|---|---|
| none (local) | `DUmwB2aN` 334,125 B | `CQbLNRVY` | `D0z-mgbS` 60.48 kB | `BksVCYse` 214.03 kB |
| +2 `VITE_` vars | `CCd-9Lak` 337,020 B | `CkoBzlev` | `D0z-mgbS` | `BksVCYse` |
| production (+7 vars) | `CWfxxHjq` | — | `D0z-mgbS` | `BksVCYse` |

- **Never** compare `index-*.js` or `AdminApp-*.js` hashes between local and production.
- **Do** compare `assets/index-D0z-mgbS.css` — env-independent, already byte-identical both sides.
- **Do** probe `assets/dist-BksVCYse.js` — env-independent *and* toolchain-specific, so it doubles as a
  deploy check. It is lazy-loaded and absent from `index.html`, so fetch it by URL.
- **Do** use source markers for content parity; they survive minification.
- **Never** compare `$response.Content.Length` to a byte figure — `.Content` is a decoded string, and this
  bundle holds 6,378 Kannada code points, so chars run 13,043 below bytes. Use `.RawContentLength`.
- JS-hash equality needs `config/.env.local` to carry the same `VITE_` values as the Vercel project
  settings. Without it, a local build is credential-less and `getSupabase()` returns `null`.

---

## 2. Deferred item 12 — deployed, but still unobserved

`push-text.js` was uploaded as a deploy asset and `feedErrors` proves the new function is live, but
every cron row shows `enqueued: 0, queued: 0, delivered: 0`, so no notification text has been
produced since the deploy. `New post:` versus `New video:` cannot be confirmed from the data.

Two ways to close it:

- **Wait** for the next genuine Blogger post or YouTube video, then read the notification on a phone.
  Zero risk, unknown delay.
- **Force one send.** This notifies all **7 real subscriptions**, so it is your decision, not mine.
  Say the word and I will write the exact `INSERT` against migration `0004`'s `push_outbox` schema —
  `kind` and `dedupe` are `NOT NULL` and I will not guess at columns for something that sends real
  notifications to real phones.

---

## 3. Kannada review packet

Four strings I authored need a native Kannada reader. Hand them exactly this:

| Where | Kannada | English it must match |
|---|---|---|
| `push-text.js:79` | `ಹೊಸ ಲೇಖನ: ${title}` | `New post: ${title}` |
| `push-text.js:79` | `ಹೊಸ ವಿಡಿಯೋ: ${title}` | `New video: ${title}` |
| `content.js:316` | `ಬ್ರೌಸರ್ ಸೂಚನೆಗಳನ್ನು ಪ್ರಾರಂಭಿಸಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.` | `The browser would not start notifications — try once more.` |
| `content.js:317` | `ಬ್ರೌಸರ್ ಸೂಚನೆಗಳನ್ನು ನಿಲ್ಲಿಸಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.` | `The browser would not switch notifications off — try once more.` |
| `content.js:318` | `ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಸೂಚನೆಗಳು ನಿಂತಿವೆ, ಆದರೆ ಸಾಧನವನ್ನು ಪಟ್ಟಿಯಿಂದ ತೆಗೆಯಲಾಗಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.` | `Notifications are off in this browser, but the device could not be removed from the list — try once more.` |

What to ask: is each sentence natural Kannada, is the register right for a temple notice, and do
`ಪ್ರಾರಂಭಿಸಲಿಲ್ಲ` / `ನಿಲ್ಲಿಸಲಿಲ್ಲ` / `ನಿಂತಿವೆ` correctly distinguish *would not start*, *would not
switch off*, and *are off*? Those three states are deliberately different in English and the two
disable cases were worded apart on purpose. `tests/i18n-parity.test.js` enforces that en and kn have
the same key set (147 keys), so a rewording is safe as long as the key stays.

---

## 4. The one calendar-urgent item

Your production database timestamps its rows **2026-12-05**, and this sandbox's git clock agrees,
while my session context asserts 2026-09-29. Two observed sources against one asserted one — trust
your database.

That makes declined item 7 urgent. The curated fallback list ends at `content.js:185`:

```
{ id: "e3", date: "2026-12-18", title: "Sri Anjaneya Pooje",
  venue: "Sri Krishna Temple, Darsait, Muscat" }
```

On **2026-12-18** — 13 days away on your database's clock — the curated fallback is empty of future
items. Item 7 was declined and nothing has been touched, but the decision was made when the date
looked far off. Re-make it with the calendar in front of you.

---

## What needs no action

Charter B (B1–B7) and Charter A Phase 2 are verified live on `omkarsamithi.com`: `sw.js` and
`manifest.webmanifest` byte-identical, CSS content-hash identical, CSP header byte-identical to
`vercel.json`, and B4's markers present in the live JS bundle. Deferred item 2 is live and
timestamped. `verify_jwt` is confirmed OFF. Your local tree equals `origin/main` at `e450f14`, and
`omkar-app-e450f14.bundle` holds your complete history with credentials excluded.
