import { defineConfig } from "vitest/config";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root, from this file's own location — never from the cwd. */
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Round 81 — the DOM tier, and ONLY the DOM tier.
 *
 * The suite at the repository root (vitest.config.js) stays exactly as it was:
 * `environment: "node"`, 720 tests, no setup file, no plugins. Nothing there is
 * migrated, and this config never widens.
 *
 * Why a second config instead of a global environment change or per-file
 * `@vitest-environment` docblocks: a directory with its own config is
 * self-enforcing. A docblock can be forgotten on the twelfth file, and a
 * forgotten docblock silently demotes an interaction test to a string test.
 * Here the location of the file IS the declaration — anything under
 * tests/dom/ gets a DOM, anything outside it does not.
 *
 * `root` is pinned to the repository root so the include pattern and the
 * module graph (`../../src/...`) read the same way whichever directory the
 * command is launched from. It is derived from this file's own URL, not from
 * the cwd: a relative `root` is resolved against the process working
 * directory, which made `npm run test:dom` search /home for test files.
 *
 * No React plugin is needed: vitest's esbuild transform already handles the
 * automatic JSX runtime (verified before this round was approved). Keeping it
 * out means vite.config.js — which carries the dev-only patch chip and the
 * feeds diagnostics — is never loaded by a test run.
 */
export default defineConfig({
  root: REPO_ROOT,
  test: {
    environment: "happy-dom",
    include: ["tests/dom/**/*.test.jsx"],
    setupFiles: ["tests/dom/setup.js"],
    /* happy-dom ships `enableCSSFileLoading: false`, so appending a <link rel=
       stylesheet> is refused — correctly, and no request is made. But its
       companion default `handleDisabledFileLoadingAsSuccess: false` makes it
       console.error(DOMException "CSS file loading is disabled") and fire an
       `error` event on the link instead of a `load` event. App.jsx appends
       exactly such a link when Kannada is chosen, so the language tests
       printed six stack traces per run: noise that reads like a failure, on a
       suite that was passing.

       Turning this on is the supported remedy and the honest model of
       production — the font link IS added to the document, the browser just
       has nothing to fetch here. It is not a suppression of a real problem:
       the tier's network blocker in setup.js still fails any test that
       attempts a request, and this setting only covers the loading happy-dom
       has already disabled. Verified: 6 occurrences before, 0 after, 63/63
       either way.

       The key is `happyDOM` (camelCase) — vitest forwards
       `environmentOptions.happyDOM` into `new Window({ settings: {...} })`,
       and `happy-dom` would be silently ignored. */
    environmentOptions: {
      happyDOM: {
        settings: { handleDisabledFileLoadingAsSuccess: true },
      },
    },
  },
});
