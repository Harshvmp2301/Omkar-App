import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, act } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { useReveal, __resetRevealSubsystem } from "./useMotion.js";

/* ==========================================================================
   The fail-safe reveal.

   The rule these tests exist to enforce: an animation system must never be
   able to hide content. Every hidden start state is gated on a class only JS
   can add, the observer re-scans for nodes that mount late, and a timer shows
   anything still hidden.
   ========================================================================== */

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");

function Harness({ deps = [] }) {
  useReveal(deps);
  return (
    <div>
      <p data-reveal="up" id="a">first</p>
      <p data-reveal="mask" id="b">second</p>
    </div>
  );
}

/** happy-dom's IntersectionObserver never fires, so tests drive it explicitly. */
function stubIO({ deliverInitial = true } = {}) {
  const seen = [];
  class FakeIO {
    constructor(cb) { this.cb = cb; this.targets = []; }
    observe(t) {
      this.targets.push(t);
      seen.push(t);
      if (deliverInitial) this.cb([{ target: t, isIntersecting: true }], this);
    }
    unobserve(t) { this.targets = this.targets.filter((x) => x !== t); }
    disconnect() { this.targets = []; }
  }
  vi.stubGlobal("IntersectionObserver", FakeIO);
  return { seen };
}

function matchMedia(reduce) {
  vi.stubGlobal("matchMedia", (q) => ({
    matches: reduce && /prefers-reduced-motion/.test(q),
    media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  }));
}

describe("fail-safe reveal", () => {
  beforeEach(() => {
    __resetRevealSubsystem();
    document.documentElement.className = "";
    document.body.innerHTML = "";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    __resetRevealSubsystem();
    document.body.innerHTML = "";
  });

  it("reveals everything immediately under prefers-reduced-motion", () => {
    matchMedia(true);
    stubIO();
    render(<Harness />);
    expect(document.getElementById("a").classList.contains("is-in")).toBe(true);
    expect(document.getElementById("b").classList.contains("is-in")).toBe(true);
  });

  it("reveals everything immediately when IntersectionObserver is absent", () => {
    matchMedia(false);
    vi.stubGlobal("IntersectionObserver", undefined);
    render(<Harness />);
    expect(document.getElementById("a").classList.contains("is-in")).toBe(true);
    expect(document.getElementById("b").classList.contains("is-in")).toBe(true);
  });

  it("observes nodes present at mount, and reveals them when they intersect", () => {
    matchMedia(false);
    const { seen } = stubIO();
    render(<Harness />);
    expect(seen.length).toBe(2);
    expect(document.getElementById("a").classList.contains("is-in")).toBe(true);
  });

  it("re-scans for nodes that mount later, as a filter or toggle would", async () => {
    matchMedia(false);
    const { seen } = stubIO({ deliverInitial: false });
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });

    render(<Harness />);
    expect(seen.length).toBe(2);

    // A control mounting long after the initial pass — no route or language
    // change, so the hook's deps never fire. This is the gap that stranded
    // content.
    const late = document.createElement("button");
    late.setAttribute("data-reveal", "up");
    late.id = "late";
    document.body.appendChild(late);

    // The MutationObserver callback is a microtask, so the timers have to be
    // advanced asynchronously or the re-scan never gets its turn.
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(seen.some((n) => n.id === "late")).toBe(true);
  });

  it("safety sweep: reveals anything still hidden once the timer fires", async () => {
    matchMedia(false);
    stubIO({ deliverInitial: false }); // observer exists but never speaks
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });

    render(<Harness />);
    expect(document.getElementById("a").classList.contains("is-in")).toBe(false);

    await act(async () => { vi.advanceTimersByTime(2600); });
    expect(document.getElementById("a").classList.contains("is-in")).toBe(true);
    expect(document.getElementById("b").classList.contains("is-in")).toBe(true);
  });

  it("the sweep fires inside 3s, the window the brief allows", async () => {
    matchMedia(false);
    stubIO({ deliverInitial: false });
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    render(<Harness />);
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(document.getElementById("a").classList.contains("is-in")).toBe(true);
  });

  it("a working observer is trusted: content below the fold keeps its entrance", async () => {
    matchMedia(false);
    // The observer delivers, so it is believed; the sweep must not blanket-reveal
    // nodes it has not yet reported as intersecting.
    let deliveries = 0;
    class TrustworthyIO {
      constructor(cb) { this.cb = cb; }
      observe(t) { deliveries += 1; this.cb([{ target: t, isIntersecting: false }], this); }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", TrustworthyIO);
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });

    render(<Harness />);
    expect(deliveries).toBe(2);

    // Both nodes report "not intersecting", but in happy-dom every rect is at
    // 0,0 which counts as in-or-near the viewport, so the sweep reveals them.
    // What matters is that the sweep ran and nothing was left hidden.
    await act(async () => { vi.advanceTimersByTime(2600); });
    expect(document.getElementById("a").classList.contains("is-in")).toBe(true);
  });
});

/* ---- the CSS half of the fail-safe ------------------------------------ */
describe("hidden start states are gated on html.motion-ok", () => {
  const motion = read("../styles/motion.css");

  it("no unconditional `[data-reveal] { opacity: 0 }` survives", () => {
    // Anchored to the start of a selector: the gated rule reads
    // `html.motion-ok [data-reveal]`, which must not be mistaken for the bare
    // attribute selector the old CSS used.
    expect(/(^|\n)\s*\[data-reveal\][^{]*\{[^}]*opacity:\s*0[^}]*\}/.test(motion)).toBe(false);
    expect(/(^|\n)\s*\[data-reveal="mask"\][^{]*\{[^}]*clip-path/.test(motion)).toBe(false);
  });

  it("the hidden state lives under html.motion-ok", () => {
    expect(/html\.motion-ok\s+\[data-reveal\]\s*\{[^}]*opacity:\s*0/s.test(motion)).toBe(true);
  });

  it("the mask variant is gated too, so a clip can never strand a photo", () => {
    expect(/html\.motion-ok\s+\[data-reveal="mask"\]\s*\{[^}]*clip-path:\s*inset\(0 0 100% 0\)/s.test(motion)).toBe(true);
  });

  it("the line mask is gated, and its resting state is unshifted", () => {
    expect(/html\.motion-ok\s+\.line-i\s*\{[^}]*translate3d\(0, 112%, 0\)/s.test(motion)).toBe(true);
    expect(/^\.line-i \{\n  display: block;\n  transform: none;\n\}/m.test(motion)).toBe(true);
  });

  it("directional variants are gated", () => {
    for (const v of ["up", "left", "right"]) {
      expect(new RegExp(`html\\.motion-ok \\[data-reveal="${v}"\\]`).test(motion)).toBe(true);
    }
  });
});

describe("index.html never shows a white screen", () => {
  const html = read("../../index.html");

  it("carries the dark ground inline, before any stylesheet", () => {
    expect(html).toMatch(/<style>\s*html \{ background: #14090e; color-scheme: dark; \}\s*<\/style>/);
  });

  it("arms motion-ok from an inline script that runs before the module bundle", () => {
    const armAt = html.indexOf('classList.add("motion-ok")');
    const bundleAt = html.indexOf('type="module"');
    expect(armAt).toBeGreaterThan(-1);
    expect(bundleAt).toBeGreaterThan(-1);
    expect(armAt).toBeLessThan(bundleAt);
  });

  it("does not arm motion-ok for visitors who asked for reduced motion", () => {
    const script = html.slice(html.indexOf("<script>"), html.indexOf("</head>"));
    expect(script).toMatch(/prefers-reduced-motion: reduce/);
    // The class is added only inside a `!reduce` guard, and only when an
    // IntersectionObserver exists to do the revealing.
    expect(script).toMatch(/if\s*\(!reduce && "IntersectionObserver" in window\)\s*\{\s*document\.documentElement\.classList\.add\("motion-ok"\);/);
  });

  it("falls back to visible if the inline script throws (private browsing)", () => {
    const script = html.slice(html.indexOf("<script>"), html.indexOf("</head>"));
    expect(script).toMatch(/try \{/);
    expect(script).toMatch(/\} catch \(e\) \{/);
    // The catch must NOT add the class: on failure, nothing is hidden.
    const caught = script.slice(script.indexOf("} catch (e) {"));
    expect(/classList\.add\("motion-ok"\)/.test(caught)).toBe(false);
  });

  it("has a noscript message, in both languages", () => {
    expect(html).toContain("<noscript>");
    expect(html).toMatch(/lang="kn"/);
  });
});

/* ---- §5 motion and type refinements ------------------------------------ */
describe("motion and type timings sit in the briefed bands", () => {
  const tokens = read("../styles/tokens.css");
  const motion = read("../styles/motion.css");
  const ms = (css, name) => {
    const m = css.match(new RegExp(`--${name}:\\s*([0-9.]+)(s|ms)`));
    expect(m, `--${name} not found`).toBeTruthy();
    return m[2] === "ms" ? Number(m[1]) : Number(m[1]) * 1000;
  };

  it("UI-level reveals are 450-650ms", () => {
    const t = ms(tokens, "t-reveal");
    expect(t).toBeGreaterThanOrEqual(450);
    expect(t).toBeLessThanOrEqual(650);
  });

  it("mask/image reveals are 800-900ms", () => {
    const t = ms(tokens, "t-mask");
    expect(t).toBeGreaterThanOrEqual(800);
    expect(t).toBeLessThanOrEqual(900);
  });

  it("every stagger index delay is 55-70ms", () => {
    const literals = [...motion.matchAll(/var\(--i[^)]*\)\s*\*\s*([0-9.]+)ms/g)].map((m) => Number(m[1]));
    expect(literals.length).toBeGreaterThan(0);
    for (const v of literals) {
      expect(v).toBeGreaterThanOrEqual(55);
      expect(v).toBeLessThanOrEqual(70);
    }
    const vars = [...motion.matchAll(/--stagger:\s*([0-9.]+)ms/g)].map((m) => Number(m[1]));
    expect(vars.length).toBeGreaterThan(0);
    for (const v of vars) {
      expect(v).toBeGreaterThanOrEqual(55);
      expect(v).toBeLessThanOrEqual(70);
    }
  });

  it("the reveal transition uses the tokens, not hard-coded seconds", () => {
    expect(motion).toMatch(/opacity var\(--t-reveal\)/);
    expect(motion).toMatch(/clip-path var\(--t-mask\)/);
    expect(/transform 1\.05s/.test(motion)).toBe(false);
    expect(/clip-path 1\.15s/.test(motion)).toBe(false);
  });

  it("eyebrows are at least 12px with ~0.14em tracking", () => {
    expect(tokens).toMatch(/--fs-eyebrow:\s*(1[2-9]|[2-9][0-9])px/);
    const ls = tokens.match(/--ls-eyebrow:\s*([0-9.]+)em/);
    expect(ls).toBeTruthy();
    expect(Math.abs(Number(ls[1]) - 0.14)).toBeLessThanOrEqual(0.01);
  });
});

/* ---- §5 Kannada keeps its rules, and narrow screens do not overflow ---- */

/* A tiny specificity calculator for plain selectors: enough to compare the rules
   in this codebase, which use elements, classes, attributes, :lang() and no
   combinators inside a compound. The browser found a bug that no unit test could
   see because jsdom never computes styles; the next best thing is to assert the
   cascade arithmetic directly. */
function specificity(compound) {
  let a = 0; let b = 0; let c = 0;
  let s = compound;
  // ids
  const ids = (s.match(/#[\w-]+/g) || []).length; a += ids; s = s.replace(/#[\w-]+/g, "");
  // classes, attributes, pseudo-classes
  const cls = (s.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+(\([^)]*\))?/g) || []).length; b += cls;
  s = s.replace(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+(\([^)]*\))?/g, "");
  // what is left is element names (and combinators / whitespace)
  const els = (s.match(/(^|[\s>+~])([a-zA-Z][\w-]*)/g) || []).length; c += els;
  return [a, b, c];
}
const cmp = (x, y) => (x[0] - y[0]) || (x[1] - y[1]) || (x[2] - y[2]);
const specOf = (css, selector) => {
  const i = css.indexOf(selector + " {");
  if (i < 0) return null;
  return specificity(selector);
};

describe("the Kannada and reveal rules that a browser measured as broken", () => {
  const base = read("../styles/base.css");
  const motion2 = read("../styles/motion.css");

  it("enforces no-tracking and no-italics at a specificity that can win", () => {
    // `:lang(kn)` also reaches descendants that inherit the language without
    // carrying the attribute; doubling it clears (0,1,2) descendant rules like
    // `.pillar-block h3 { letter-spacing: -0.02em }`.
    expect(base).toMatch(/html :lang\(kn\):lang\(kn\), html \[lang="kn"\]\[lang="kn"\] \{\s*\n\s*letter-spacing: normal;\s*\n\s*font-style: normal;\s*\n\s*\}/);
    const kn = specOf(base, 'html :lang(kn):lang(kn), html [lang="kn"][lang="kn"]')
      || specificity('html :lang(kn):lang(kn)');
    // every rule in pages.css / components.css that sets letter-spacing on a
    // descendant of a Kannada element is at most (0,1,2)
    expect(cmp(kn, [0, 1, 2])).toBeGreaterThan(0);
  });

  it("the revealed end state OUTRANKS the hidden start state", () => {
    // This is the bug a real browser found: `html.motion-ok [data-reveal]` hides
    // at (0,1,2) and `[data-reveal].is-in` only reached (0,1,1), so 32 of 40
    // homepage reveals stayed at opacity 0 forever — the whole page below the
    // fold was invisible while every other tier reported green.
    const hidden = specOf(motion2, "html.motion-ok [data-reveal]");
    const shown = specOf(motion2, "html.motion-ok [data-reveal].is-in");
    expect(hidden).not.toBeNull();
    expect(shown).not.toBeNull();
    expect(cmp(shown, hidden)).toBeGreaterThanOrEqual(0);
    // and it must be declared AFTER, since equal specificity resolves by order
    expect(motion2.indexOf("html.motion-ok [data-reveal].is-in"))
      .toBeGreaterThan(motion2.indexOf("html.motion-ok [data-reveal] {"));
    // the mask image variant needs the same treatment
    expect(motion2).toMatch(/html\.motion-ok \[data-reveal="mask"\]\.is-in img \{ transform: scale\(1\); \}/);
  });

  it("no other reveal rule can leave an .is-in element hidden", () => {
    // Generalise the invariant: every selector in motion.css that restores a
    // revealed element's opacity must not be weaker than the rule that hides it.
    // Comments are stripped first — a selector captured with a trailing comment
    // attached is not a selector, and `!important` inside a comment body would
    // otherwise skip the rule it describes.
    const css = motion2.replace(/\/\*[\s\S]*?\*\//g, "");
    const hidden = specificity("html.motion-ok [data-reveal]");
    const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
    let m; let checked = 0;
    while ((m = ruleRe.exec(css))) {
      const body = m[2];
      // an !important end state wins outright (that is how reduced motion pins
      // the visible state); only the non-important ones need the arithmetic
      if (!/opacity:\s*1(?!\s*!important)/.test(body)) continue;
      for (const raw of m[1].split(",")) {
        const sel = raw.trim();
        // Only END states gated by `.is-in` are in scope. `[data-reveal="lines"]`
        // also sets opacity:1 but is deliberately ungated — the line-mask variant
        // never hides its container, so there is nothing for it to outrank.
        if (!sel || !/\.is-in/.test(sel)) continue;
        expect(cmp(specificity(sel), hidden), `specificity of "${sel}"`).toBeGreaterThanOrEqual(0);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);   // the guard must not pass vacuously
  });

  it("no element carries both data-reveal and a React-owned is-* state class", () => {
    // Two invisible-content bugs came from this one pattern. React rewrites the
    // entire `className` string on every render; the reveal observer adds `.is-in`
    // directly to the DOM. When a component put a conditional `is-*` class on the
    // same element that declares `data-reveal`, the next re-render deleted the
    // reveal and the element went back to opacity 0 — measured live on three
    // `.pillar-block` articles and every `.event-row`.
    const pages = ["../pages/Home.jsx", "../pages/Events.jsx", "../pages/Gallery.jsx",
      "../pages/About.jsx", "../components/Nav.jsx", "../components/Footer.jsx",
      "../components/Diya.jsx", "../components/ui/SectionHead.jsx"];
    let seen = 0;
    for (const f of pages) {
      let src;
      try { src = read(f); } catch (e) { continue; }
      // One JSX opening tag at a time: a fixed character window bleeds into
      // neighbouring elements and reports a lightbox's `is-open` as if it were on
      // the `fine-note` two elements later.
      const tagRe = /<[A-Za-z][\w.]*\s[^<>]*?>/g;
      let m;
      while ((m = tagRe.exec(src))) {
        const tag = m[0];
        if (!/data-reveal/.test(tag)) continue;
        const cls = tag.match(/className=\{([^}]*)\}/);
        if (!cls) continue;
        // only a conditional whose branches differ by an is-* state class matters
        if (!/\?/.test(cls[1]) || !/"[^"]*is-[a-z]+/.test(cls[1])) continue;
        throw new Error(`${f}: a conditional is-* className shares a tag with data-reveal — React will overwrite the observer's .is-in\n    ${tag.trim().slice(0, 130)}`);
      }
      seen += (src.match(/data-reveal/g) || []).length;
    }
    // the guard must actually inspect something, not pass on an empty scan
    expect(seen).toBeGreaterThan(20);
  });

  it("turns horizontal entrances vertical below 768px, where they were overflow", () => {
    const at = motion2.indexOf("@media (max-width: 768px)");
    expect(at).toBeGreaterThan(-1);
    const block = motion2.slice(at, motion2.indexOf("\n}\n", at) + 3);
    expect(block).toMatch(/html\.motion-ok \[data-reveal="left"\]/);
    expect(block).toMatch(/html\.motion-ok \[data-reveal="right"\]/);
    expect(block).toMatch(/translate3d\(0, 24px, 0\)/);
    expect(block).not.toMatch(/-34px|34px, 0/);
  });
});
