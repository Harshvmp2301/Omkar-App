import { afterEach, expect, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

/**
 * Round 81 — shared ground for every DOM interaction test.
 *
 * Three jobs, in order of importance:
 *
 *   1. THE NETWORK BLOCKER. No test in this tier may reach a real service —
 *      not Blogger, not YouTube, not Supabase, not a form webhook, not a
 *      mailto navigation. `fetch` is replaced with a function that REJECTS and
 *      records the attempt, and every test is failed in teardown if anything
 *      was recorded. Recording matters: most of this app's loaders catch their
 *      own failures and fall back to the curated lists (that is the production
 *      contract, and it is what keeps the site alive with no database), so a
 *      rejection alone would be swallowed and the attempt would be invisible.
 *      The teardown assertion makes a swallowed attempt fail the test anyway.
 *
 *      The blocker deliberately does NOT hand back fake successes. A stub that
 *      answers 200 to an unknown URL lets a test pass against a service that
 *      was never called the way production calls it. Tests that need a
 *      specific integration outcome mock that integration by name, with
 *      `vi.mock`, where the intent is legible in the test file.
 *
 *   2. ISOLATION. React Testing Library's own auto-cleanup is not relied on —
 *      it only registers when vitest exposes `afterEach` globally, and this
 *      project's config does not enable `globals`. Cleanup is registered
 *      explicitly, and the document is returned to a known state: the render
 *      container is gone, <body> is empty, and the classes and attributes the
 *      app writes on <html> during a test (`drawer-open`, `data-theme`, `lang`,
 *      `--header-h`) are removed. Those live OUTSIDE the render container, so
 *      RTL's cleanup does not touch them and one test would otherwise hand the
 *      next one a drawer that is already open.
 *
 *   3. TIMERS AND STUBS. Fake timers and global stubs are per-test decisions,
 *      so they are unwound here rather than configured here: a test that turns
 *      on fake timers cannot leave them on for the next one, and
 *      `vi.restoreAllMocks` puts back every `vi.spyOn` a test installed.
 *      `vi.resetAllMocks` is deliberately NOT called — it would strip the
 *      implementations that `vi.mock` factories installed at module level.
 *
 * What this file cannot give you, stated plainly: happy-dom has no layout
 * engine and no CSS cascade. getBoundingClientRect() returns zeros, computed
 * styles are not resolved, nothing is painted, and its IntersectionObserver
 * never fires. Anything about position, size, visibility or animation smoothness
 * is out of reach here and stays with the source-level guards and a real
 * browser. This tier proves behaviour: what a click, a key or a typed character
 * does to the DOM and to stored state.
 */

/* The real document head carries `<meta name="theme-color">`, and the theme
   toggle writes to it. Without the element the branch is skipped and the
   assertion would be vacuous, so every test starts from a head that has it —
   the same tag, with the same shipped value, as index.html. */
const THEME_META = '<meta name="theme-color" content="#170B10" />';

/** Every fetch attempted during the current test, as `${method} ${url}`. */
export const networkAttempts = [];

function installNetworkBlocker() {
  networkAttempts.length = 0;
  const blocked = (_input, init = {}) => {
    const url = typeof _input === "string" ? _input : _input?.url ?? String(_input);
    const method = init?.method || "GET";
    networkAttempts.push(`${method} ${url}`);
    return Promise.reject(
      new Error(`network blocked in DOM tests: ${method} ${url}`),
    );
  };
  // Both bindings, because a module may have captured either. `window` and
  // `globalThis` are the same object under happy-dom, so the second stub
  // overwrites the first with the same function — that is intended, and
  // unstubGlobals restores the original once.
  vi.stubGlobal("fetch", blocked);
  vi.stubGlobal("XMLHttpRequest", undefined);
}

installNetworkBlocker();

// The head fixture is installed once here and restored after every test below.
// It is not a `beforeEach`: the setup file runs before the test file's imports
// are evaluated, and no module in this app reads the head at import time.
document.head.innerHTML = THEME_META;

afterEach(() => {
  // Fail on any network attempt BEFORE the document is torn down, so the
  // reported test is the one that made the request.
  expect(
    networkAttempts,
    "a DOM test reached the network — mock the integration instead",
  ).toEqual([]);

  cleanup();

  document.body.innerHTML = "";
  document.head.innerHTML = THEME_META;
  const root = document.documentElement;
  root.className = "";
  root.removeAttribute("data-theme");
  root.removeAttribute("lang");
  root.style.removeProperty("--header-h");

  // Round 82: the app writes the active view into the location hash, and
  // `tabFromHash` reads it back on mount — so the hash outlives the render and
  // hands the NEXT test an app that opens on whatever tab the last one
  // navigated to. Found the hard way: a test that clicked through to Events
  // left `#/events` behind, and the two tests after it silently rendered the
  // Events view, with a fraction of the homepage's elements, and failed on
  // counts that were correct for the wrong page. An empty hash is the hub.
  if (window.location.hash) window.location.hash = "";

  try {
    window.localStorage.clear();
    window.sessionStorage.clear();
  } catch {
    /* a test replaced storage with a throwing stub — nothing to clear */
  }

  vi.restoreAllMocks();
  // ORDER MATTERS, and it is load-bearing: `unstubAllGlobals` puts back every
  // global a test stubbed, including this file's own fetch blocker. Restoring
  // spies FIRST and re-installing the blocker LAST is what keeps a storage
  // stub from one test being unstubbed into the next one's blocker slot — the
  // bug this ordering was written against. Never reorder these three lines.
  vi.unstubAllGlobals();
  vi.useRealTimers();
  installNetworkBlocker();
});
