import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

/* Round 81 — the two test tiers must stay two tiers.

   The DOM tier exists because interaction cannot be tested without a document,
   and the node tier exists because 720 tests depend on there NOT being one
   (round 80 executes index.html's head scripts in a vm against stubbed
   globals; a real document would change what those tests mean).

   Neither fact is visible from inside either suite, and the failure mode is
   silent: an `exclude` line dropped from the root config makes `npm test`
   collect tests/dom/ into the node environment, where every DOM test fails on
   its first render. These pins read both configs and the scripts that run
   them, so the separation cannot drift without a red build. */

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

/* Both configs carry long comments explaining WHY they are shaped this way,
   and those comments quote the very things the pins forbid ("setupFiles",
   "jsdom", a relative `root`). Judge the configuration, not the prose — the
   same rule tests/round51-ios-perf.test.js applies to the stylesheet.

   The opener is anchored to a line start, and that is not stylistic: the naïve
   /\/\*[\s\S]*?\*\//g finds a "comment" inside the include pattern itself,
   because "src/**\/*.test.{js,jsx}" contains the two-character sequence slash-
   star. Unanchored, it deleted the configuration along with the comments and
   every pin below failed against an empty string. A JS config holding globs
   cannot be comment-stripped the way a stylesheet can. */
const code = (text) =>
  text
    .replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, "") // block comments
    .replace(/^[ \t]*\/\/.*$/gm, ""); // whole-line comments

const rootConfig = code(read("../vitest.config.js"));
const domConfig = code(read("./dom/vitest.config.js"));
const setup = read("./dom/setup.js");
const scripts = JSON.parse(read("../package.json")).scripts;

describe("round 81 — the DOM tier cannot leak into the node suite", () => {
  it("the root config is still node-only, with no setup file and no plugins", () => {
    expect(rootConfig).toContain('environment: "node"');
    expect(rootConfig).toContain('include: ["src/**/*.test.{js,jsx}", "tests/**/*.test.{js,jsx}"]');
    // A setupFiles entry here would run DOM preparation for 720 node tests.
    expect(rootConfig).not.toContain("setupFiles");
    expect(rootConfig).not.toContain("happy-dom");
    expect(rootConfig).not.toContain("jsdom");
  });

  it("the root config excludes the DOM directory, and keeps vitest's own defaults", () => {
    expect(rootConfig).toContain('"tests/dom/**"');
    // `exclude` REPLACES vitest's defaults rather than extending them, so
    // dropping these would have the suite collect its own dependencies.
    expect(rootConfig).toContain('"**/node_modules/**"');
    expect(rootConfig).toContain('"**/dist/**"');
  });

  it("the DOM config is happy-dom, scoped to tests/dom, with the shared setup", () => {
    expect(domConfig).toContain('environment: "happy-dom"');
    expect(domConfig).toContain('include: ["tests/dom/**/*.test.jsx"]');
    expect(domConfig).toContain('setupFiles: ["tests/dom/setup.js"]');
    // jsdom was measured and rejected in round 81 phase A: `offsetParent` is
    // always null there, which empties useFocusTrap's candidate list and makes
    // the site's focus traps untestable. It must not creep in later.
    expect(domConfig).not.toContain("jsdom");
  });

  it("the DOM config resolves the repository root from its own file, not the cwd", () => {
    // A relative `root` is resolved against the process working directory,
    // which made the suite search /home for test files.
    expect(domConfig).toContain("fileURLToPath(import.meta.url)");
    expect(domConfig).toMatch(/root: REPO_ROOT/);
    expect(domConfig).not.toMatch(/root: "\.\./);
  });

  it("silences happy-dom's refused-stylesheet DOMException, and only that", () => {
    /* App.jsx appends the Kannada font <link>; happy-dom refuses external CSS
       by default and, without this setting, console.error()s a DOMException
       per attempt — six stack traces on a passing suite, which reads exactly
       like a failure. The setting is the supported remedy, and the camelCase
       key matters: vitest forwards `environmentOptions.happyDOM` into
       `new Window({ settings })`, and `happy-dom` would be silently ignored. */
    expect(domConfig).toMatch(/happyDOM:\s*\{/);
    expect(domConfig).toContain("handleDisabledFileLoadingAsSuccess: true");
    expect(domConfig).not.toContain('"happy-dom": {');
    // It must not become a general excuse: the stylesheet is still refused, so
    // nothing may turn external CSS or JS loading back on.
    expect(domConfig).not.toContain("enableCSSFileLoading");
    expect(domConfig).not.toContain("enableJavaScriptFileLoading");
    expect(domConfig).not.toContain("enableJavaScriptEvaluation");
    expect(domConfig).not.toContain("disableErrorCapturing: false");
  });

  it("npm test runs both suites, and each stays runnable on its own", () => {
    expect(scripts.test).toBe("npm run test:node && npm run test:dom");
    // test:node must remain the ORIGINAL command verbatim — CI's `npm test`
    // step and any local habit keep working, and the node suite can always be
    // run without the DOM tier.
    expect(scripts["test:node"]).toBe("vitest run");
    expect(scripts["test:dom"]).toBe("vitest run --config tests/dom/vitest.config.js");
    expect(scripts["test:watch"]).toBe("vitest");
  });
});

describe("round 81 — the DOM tier cannot reach a real service", () => {
  it("blocks fetch on both bindings, and rejects rather than faking success", () => {
    expect(setup).toContain('vi.stubGlobal("fetch", blocked)');
    expect(setup).toContain('vi.stubGlobal("XMLHttpRequest", undefined)');
    expect(setup).toContain("Promise.reject");
    // A stub that answers 200 to an unknown URL lets a test pass against a
    // service it never called the way production does.
    expect(setup).not.toMatch(/Promise\.resolve\(\s*\{\s*(ok|status)\s*:\s*(true|200)/);
  });

  it("fails any test that attempted a request, even one the app swallowed", () => {
    // Most loaders here catch their own failures and fall back to the curated
    // list — that is the production contract — so a rejection alone would be
    // invisible. The recorded attempts are asserted in teardown instead.
    expect(setup).toContain("networkAttempts.push");
    expect(setup).toMatch(/expect\(\s*networkAttempts,[\s\S]*?\)\.toEqual\(\[\]\)/);
  });

  it("tears the document down in the right order, and says why the order matters", () => {
    expect(setup).toContain("cleanup()");
    expect(setup).toContain('document.body.innerHTML = ""');
    expect(setup).toContain('root.removeAttribute("data-theme")');
    expect(setup).toContain('root.className = ""');
    expect(setup).toContain("window.localStorage.clear()");
    expect(setup).toContain("window.sessionStorage.clear()");
    expect(setup).toContain("vi.useRealTimers()");
    // unstubAllGlobals restores every global a test stubbed — including this
    // file's own fetch blocker — so it must run BEFORE the blocker is
    // reinstalled and AFTER the spies are restored. Reordering these three
    // lines once already let one test's storage stub unstub the next test's
    // network blocker.
    const restore = setup.indexOf("vi.restoreAllMocks()");
    const unstub = setup.indexOf("vi.unstubAllGlobals()");
    const reinstall = setup.lastIndexOf("installNetworkBlocker()");
    expect(restore).toBeGreaterThan(-1);
    expect(unstub).toBeGreaterThan(restore);
    expect(reinstall).toBeGreaterThan(unstub);
  });

  it("gives the DOM tests the head fixture the theme toggle writes to", () => {
    expect(setup).toContain('name="theme-color"');
    expect(setup).toContain("document.head.innerHTML = THEME_META");
  });
});
