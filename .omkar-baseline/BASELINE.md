# Pre-implementation baseline — production repo @ 3cb88e5e (branch arena/01a0ec2c-omkar-app)

Recorded BEFORE any heritage-redesign edit, so "no regressions" is measurable.

## Gates (red before I started — NOT caused by this work)
- `npx eslint .` → 14 problems: 11 errors (e.g. `'klang' is assigned a value but never used`, 29:9) + 3 warnings.
- `npm test` → 1056 tests: **4 failed / 1052 passed**, all in `tests/app-render.test.jsx`:
  1. "gives every section that has a heading an id'd heading or a label"
  2. "never shows a past date on the Events tab — the whole point of the fix"
  3. "shows the same next programme on the homepage and on the Events tab"
  4. "starts the homepage list of programmes with the one that is next"
  Cause: those tests compare against the REAL clock (no fake timers), so they are
  date-fragile by construction — they fail on any date where the year's festival
  list has already partly passed.
- `npm run build` → OK (`dist/assets/index-C8KZrKTM.js` 334.26 kB, gzip 104.46).

## Files snapshotted here (pre-edit copies, for `diff -ruN` patch generation)
src/App.jsx, src/styles.css, src/components/{Header,AboutView,Voices,Diya,FestivalCalendar,ReminderStrip,Hero}.jsx,
src/lib/{supabase,calendar,events,gallery,content}.js

## Deviations found while verifying the brief's "current state"
- `Omkar-Heritage-Preview/` does NOT exist in this checkout ⇒ "port verbatim"
  (brief points 3/4/11) is impossible; implemented from the written spec instead.
- `src/utils/muscat.js` did not exist; created.
- `listPublishedPhotos` is NOT uncapped: `selectRows` defaults `limit = 200`
  (supabase.js:145/153).
