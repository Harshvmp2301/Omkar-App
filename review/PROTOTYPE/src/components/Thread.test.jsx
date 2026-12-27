import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  ThreadRail, ThreadHeroTie, ThreadSpine, ThreadCross, ThreadStrand,
  ThreadStitch, ThreadFooter,
} from "./Thread.jsx";

/* ==========================================================================
   Thread v2.

   These tests exist to hold the four things v1 got wrong, and which are easy to
   regress silently because they are invisible in a unit test that only checks
   "did it render":

     · geometry that depends on the page's proportions (one stretched SVG);
     · marks positioned by percentage of page height, so they miss real sections;
     · a thread with no lane, wandering behind headlines and photographs;
     · a hidden start state that an animation which never ran leaves hidden.
   ========================================================================== */

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");

/* Prose lies to audits. This file's own comments necessarily name the things it
   forbids — "no preserveAspectRatio", "no backdrop-filter", "v1 ended in a
   spiral" — so every MUST-NOT assertion runs against comment-stripped source.
   Otherwise the test passes or fails on the documentation instead of the code,
   which is how an audit starts reporting false positives and gets ignored. */
const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const CSS = strip(read("../styles/thread.css"));
const JSX = strip(read("./Thread.jsx"));
const HOME = strip(read("../pages/Home.jsx"));
const COMPONENTS_CSS = strip(read("../styles/components.css"));

const CURL_BLOCK = JSX.slice(JSX.indexOf("const CURL_DESKTOP"), JSX.indexOf("/* Small screens"));
const CURLS = [...CURL_BLOCK.matchAll(/(\w+): "(M[^"]+)"/g)].map((m) => ({ name: m[1], d: m[2] }));

/** Extract a @keyframes body by counting braces. A lazy `[^}]*` or `[\s\S]*?\n\}`
 *  is wrong here: some of these keyframes are written on one line and some span
 *  several, and a regex that assumes one of the two silently reads past the end of
 *  the block and audits whatever comes next instead. */
function keyframeBody(css, name) {
  const at = css.indexOf(`@keyframes ${name}`);
  if (at < 0) return "";
  let i = css.indexOf("{", at);
  let depth = 0;
  for (; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") { depth -= 1; if (depth === 0) break; }
  }
  return css.slice(css.indexOf("{", at) + 1, i);
}

const nums = (d) => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
const startOf = (d) => { const n = nums(d); return { x: n[0], y: n[1] }; };
const endOf = (d) => { const n = nums(d); return { x: n[n.length - 2], y: n[n.length - 1] }; };
const lastControl = (d) => { const n = nums(d); return { x: n[n.length - 4], y: n[n.length - 3] }; };
const firstControl = (d) => { const n = nums(d); return { x: n[2], y: n[3] }; };

beforeEach(() => { document.body.innerHTML = ""; });
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ""; });

/* ---- the fault v1 was rejected for: one stretched page-global SVG -------- */
describe("no stretched SVG anywhere", () => {
  it("nothing carries preserveAspectRatio=\"none\"", () => {
    expect(JSX).not.toMatch(/preserveAspectRatio/);
    expect(CSS).not.toMatch(/preserveAspectRatio/);
    const { container } = render(<ThreadRail chapter="x" />);
    expect(container.querySelectorAll('[preserveAspectRatio]').length).toBe(0);
  });

  it("there is no page-level thread wrapper or single page-height viewBox", () => {
    expect(JSX).not.toMatch(/thread-layer/);
    expect(JSX).not.toMatch(/viewBox="0 0 100 1000"/);
    expect(HOME).not.toMatch(/<Thread\s*\/>/);
    expect(HOME).not.toMatch(/useThreadProgress/);
  });

  it("every SVG has a real viewBox AND a matching fixed pixel box", () => {
    const svgs = [...JSX.matchAll(/viewBox="0 0 (\d+) (\d+)" width="(\d+)" height="(\d+)"/g)];
    expect(svgs.length).toBeGreaterThanOrEqual(8);
    for (const [, vx, vy, w, h] of svgs) {
      // If the box and the viewBox disagree, the drawing scales — which is the
      // distortion this whole file exists to prevent.
      expect(Number(w)).toBe(Number(vx));
      expect(Number(h)).toBe(Number(vy));
    }
  });

  it("no SVG is sized in percentages or viewport units", () => {
    expect(CSS).not.toMatch(/\.tr-[\w-]*(curl|corner|sweep|tail|tie)[\s\S]{0,120}?(width|height):\s*[\d.]+(%|vw|vh)/);
  });
});

/* ---- the lane ----------------------------------------------------------- */
describe("the thread keeps one lane", () => {
  it("one custom property holds the horizontal position, derived from real space", () => {
    expect(CSS).toMatch(/--space-left:\s*calc\(max\(0px, \(100vw - var\(--maxw\)\) \/ 2\) \+ var\(--gutter\)\)/);
    expect(CSS).toMatch(/--thread-x:\s*clamp\(8px, calc\(var\(--space-left\) \* 0\.5 - 22px\), 96px\)/);
  });

  it("every lane element is positioned by that property, never by a percentage", () => {
    for (const sel of [".tr {", ".tr-cross {", ".tr-spine {", ".tr-foot {"]) {
      const block = CSS.slice(CSS.indexOf(sel), CSS.indexOf("}", CSS.indexOf(sel)));
      expect(block, sel).toMatch(/left: var\(--thread-x\)|left: var\(--spine-x\)/);
      expect(block, sel).not.toMatch(/left:\s*[\d.]+%/);
    }
  });

  it("no mark is positioned by a fraction of the page", () => {
    /* v1 placed its stations at `top: 20.8%`, `top: 62%` — fractions of the whole
       document, which is why they drifted off the real sections and drifted
       further in taller Kannada. The invariant that actually matters is therefore
       narrow: a percentage is allowed only where it is SELF-relative (50% to
       centre on a parent, 100% to hang off its edge — the flame on its node, the
       tie off the logo's bottom edge, the strand on its heading). Any other
       fraction would mean "somewhere down the page", which is the bug. */
    // The closing emblem's own placement predates the thread and is not part of
    // its geometry, so it is lifted out first — and then asserted to be the ONLY
    // thing in the file that needed lifting out.
    const emblem = [...CSS.matchAll(/\.deck-close \.deck-mark \{[^}]*\}/g)].map((m) => m[0]);
    expect(emblem.length).toBeGreaterThan(0);
    const emblemPcts = emblem.join(" ").match(/([\d.]+)%/g) || [];
    expect(emblemPcts.length).toBeGreaterThan(0);
    let nonEmblem = CSS;
    for (const block of emblem) nonEmblem = nonEmblem.replace(block, "}");

    const pcts = [...nonEmblem.matchAll(/(?:top|bottom|left|right):\s*([\d.]+)%/g)].map((m) => Number(m[1]));
    expect(pcts.length).toBeGreaterThan(0);
    for (const v of pcts) expect([0, 50, 100], `${v}% is a page fraction`).toContain(v);
    expect(JSX).not.toMatch(/top:\s*`\$\{/);
    expect(JSX).not.toMatch(/\/ 1000|\/ 10\}%|y \/ 10/);
  });

  it("the lane's horizontal position always comes from the token", () => {
    for (const sel of [".tr", ".tr-cross", ".tr-foot"]) {
      const at = CSS.indexOf(`${sel} {\n  position: absolute`);
      expect(at, sel).toBeGreaterThan(-1);
      expect(CSS.slice(at, CSS.indexOf("}", at))).toMatch(/left: var\(--thread-x\)/);
    }
    const spine = CSS.slice(CSS.indexOf(".tr-spine {\n  position: absolute"));
    expect(spine.slice(0, spine.indexOf("}"))).toMatch(/left: var\(--spine-x\)/);
  });

  it("small screens get their own spine geometry, not a squashed desktop one", () => {
    const small = CSS.slice(CSS.indexOf("@media (max-width: 1024px)"));
    expect(small).toMatch(/--thread-w: 8px/);
    expect(small).toMatch(/--thread-h: 44px/);
    // The desktop curve box is swapped out, not scaled down.
    expect(small).toMatch(/\.tr-curl--d \{ display: none; \}/);
    expect(small).toMatch(/\.tr-curl--m \{ display: block; \}/);
    expect(small).toMatch(/--thread-x: clamp\(6px/);
  });
});

/* ---- the curves, authored for a fixed box ------------------------------- */
describe("curves join seamlessly and never leave their box", () => {
  it("there are at least five distinct chapter curves", () => {
    expect(CURLS.length).toBeGreaterThanOrEqual(5);
    expect(new Set(CURLS.map((c) => c.d)).size).toBe(CURLS.length);
  });

  it.each([["knot"], ["wave"], ["long"], ["loop"], ["steady"], ["calm"]])(
    "%s starts and ends on the lane, vertically",
    (name) => {
      const c = CURLS.find((x) => x.name === name);
      expect(c, name).toBeTruthy();
      const s = startOf(c.d);
      const e = endOf(c.d);
      // Same x at both ends = the same lane, so the next section's straight run
      // picks the thread up exactly where this curve put it down.
      expect(s.x).toBe(0.5);
      expect(e.x).toBe(0.5);
      expect(s.y).toBe(0);
      expect(e.y).toBe(64);
      // Vertical tangents: the first control directly below the start, the last
      // directly above the end. Without this the join is a visible kink.
      expect(firstControl(c.d).x).toBe(0.5);
      expect(lastControl(c.d).x).toBe(0.5);
    }
  );

  it("every desktop curve stays inside its 26 x 64 box", () => {
    for (const c of CURLS) {
      const n = nums(c.d);
      const xs = n.filter((_, i) => i % 2 === 0);
      const ys = n.filter((_, i) => i % 2 === 1);
      expect(Math.max(...xs), c.name).toBeLessThanOrEqual(26);
      expect(Math.min(...xs), c.name).toBeGreaterThanOrEqual(0);
      expect(Math.max(...ys), c.name).toBeLessThanOrEqual(64);
      expect(Math.min(...ys), c.name).toBeGreaterThanOrEqual(0);
    }
  });

  it("the mobile ripple stays inside its 8 x 44 box", () => {
    const n = nums(CSS && JSX.match(/const CURL_MOBILE = "(M[^"]+)"/)[1]);
    const xs = n.filter((_, i) => i % 2 === 0);
    const ys = n.filter((_, i) => i % 2 === 1);
    expect(Math.max(...xs)).toBeLessThanOrEqual(8);
    expect(Math.max(...ys)).toBeLessThanOrEqual(44);
  });

  it("64px is small enough to fit the shortest bottom padding of any deck", () => {
    const pads = [...CSS.matchAll(/--pad-b: clamp\((\d+)px/g)].map((m) => Number(m[1]));
    expect(pads.length).toBeGreaterThanOrEqual(5);
    for (const p of pads) expect(p).toBeGreaterThanOrEqual(64);
  });
});

/* ---- the chapters are the real sections (§3) ---------------------------- */
describe("chapters are the real sections, not invented ones", () => {
  it("names every chapter after the section it is actually in", () => {
    const chapters = [...HOME.matchAll(/chapter="([\w-]+)"/g)].map((m) => m[1]);
    expect(chapters).toEqual([
      "hero", "next-program", "what-we-do", "watch", "gallery", "events", "closing",
    ]);
  });

  it("gives each chapter its own curve, so the rhythm changes with the content", () => {
    const variants = [...HOME.matchAll(/variant="(\w+)"/g)].map((m) => m[1]);
    expect(variants.length).toBeGreaterThanOrEqual(6);
    expect(new Set(variants).size).toBeGreaterThanOrEqual(5);
    for (const v of variants) expect(CURLS.map((c) => c.name)).toContain(v);
  });

  it("invents no content: every chapter maps to a section that exists in markup", () => {
    for (const cls of ["deck-devotion", "deck-heritage", "deck-music", "deck-community", "deck-events", "deck-close"]) {
      expect(HOME, cls).toContain(cls);
    }
  });
});

/* ---- the hero tie (§2.4) ------------------------------------------------ */
describe("the thread starts at the real logo", () => {
  it("hangs from the logo's own wrapper, as a DOM child of it", () => {
    expect(HOME).toMatch(/<span className="plaque-logo">\s*\n\s*<img src="\/omkar-logo\.png"[\s\S]{0,120}?<ThreadHeroTie \/>\s*\n\s*<\/span>/);
  });

  it("never puts the logo inside an SVG", () => {
    expect(HOME).not.toMatch(/<svg[^>]*>[\s\S]{0,400}?omkar-logo/);
    const { container } = render(<ThreadHeroTie />);
    expect(container.querySelector("img")).toBe(null);
  });

  it("renders two fixed tie boxes, one per breakpoint", () => {
    const { container } = render(<ThreadHeroTie />);
    expect(container.querySelectorAll("svg").length).toBe(2);
    expect(container.querySelector(".tr-node--origin")).toBeTruthy();
  });
});

/* ---- the three-strand split (§2.5) -------------------------------------- */
describe("the pillar split", () => {
  it("renders three strands, one per pillar, inside the real headings", () => {
    const strands = HOME.match(/<ThreadStrand index=\{i\}/g) || [];
    expect(strands.length).toBe(1);           // one call, inside PILLARS.map
    expect(HOME).toMatch(/<h3 lang=\{klang\}>\s*\n\s*\{t\[p\.key\]\}\s*\n\s*<ThreadStrand/);
    expect(HOME).toMatch(/PILLARS\.map/);
  });

  it("reaches the spine by the grid's own gap token, not by a guessed width", () => {
    expect(CSS).toMatch(/\.tr-strand \{[\s\S]{0,200}?width: var\(--split-gap\)/);
    const pages = read("../styles/pages.css");
    expect(pages).toMatch(/gap: var\(--split-gap/);
  });

  it("rejoins: the spine carries a split node and a rejoin node", () => {
    const { container } = render(<ThreadSpine />);
    expect(container.querySelector(".tr-node--split")).toBeTruthy();
    expect(container.querySelector(".tr-node--rejoin")).toBeTruthy();
  });

  it("crosses only through empty bands, with fixed corners at each turn", () => {
    const { container } = render(<ThreadCross edge="top" />);
    expect(container.querySelectorAll(".tr-corner").length).toBe(2);
    expect(container.querySelector(".tr-cross-run")).toBeTruthy();
    // The crossing's height is the two 16px corners, which fits inside the
    // section head's own margin-bottom floor of 40px.
    expect(CSS).toMatch(/\.tr-cross \{[\s\S]{0,260}?height: 32px/);
    // The band it crosses through is the section head's own bottom margin, which
    // floors at 40px — more than the crossing's 32px, so the turn never reaches
    // up into the heading.
    expect(COMPONENTS_CSS).toMatch(/\.sec-head \{[\s\S]{0,300}?margin-bottom: clamp\(40px, 6vh, 76px\)/);
  });

  it("is switched off below 1024px, where there is no column gap to split in", () => {
    const small = CSS.slice(CSS.indexOf("@media (max-width: 1024px)"));
    expect(small).toMatch(/\.tr-strand, \.tr-cross, \.tr-spine \{ display: none !important; \}/);
  });
});

/* ---- the photo tie-ins (§2.7) ------------------------------------------- */
describe("the stitch", () => {
  it("is used exactly twice: once in devotion, once in community", () => {
    expect((HOME.match(/<ThreadStitch \/>/g) || []).length).toBe(2);
    const devotion = HOME.slice(HOME.indexOf("function NextProgram"), HOME.indexOf("function WhatWeDo"));
    const community = HOME.slice(HOME.indexOf("function GalleryStrip"), HOME.indexOf("function EventsTeaser"));
    expect(devotion).toContain("<ThreadStitch />");
    expect(community).toContain("<ThreadStitch />");
  });

  it("is measured against a real photo frame in each of those sections", () => {
    expect((HOME.match(/useThreadStitch\(/g) || []).length).toBe(2);
    expect(HOME).toMatch(/useThreadStitch\(sectionRef, mediaRef, \[lang\]\)/);
    expect(HOME).toMatch(/useThreadStitch\(sectionRef, leadRef, \[lang\]\)/);
  });

  it("sits UNDER the content layer, so the photograph hides its middle", () => {
    expect(CSS).toMatch(/\.tr-stitch \{[\s\S]{0,200}?z-index: 1/);
    expect(CSS).toMatch(/\.page-thread \.shell \{ position: relative; z-index: 2; \}/);
  });

  it("has two tails and a hidden run, so nothing is drawn over the image", () => {
    const { container } = render(<ThreadStitch />);
    expect(container.querySelectorAll(".tr-stitch-tail").length).toBe(2);
    expect(container.querySelector(".tr-stitch-run")).toBeTruthy();
    expect(CSS).toMatch(/\.tr-stitch-run \{[\s\S]{0,200}?top: 26px;[\s\S]{0,80}?bottom: 26px/);
  });
});

/* ---- the close (§2.6) --------------------------------------------------- */
describe("the thread resolves instead of spiralling", () => {
  it("has no spiral any more", () => {
    expect(JSX).not.toMatch(/spiral/i);
    expect(CSS).not.toMatch(/spiral/i);
  });

  it("ends in one calm sweep onto the footer wordmark", () => {
    const { container } = render(<ThreadFooter />);
    expect(container.querySelector(".tr-sweep")).toBeTruthy();
    expect(container.querySelector(".tr-node--terminus")).toBeTruthy();
    expect(container.querySelectorAll(".tr-sweep path").length).toBe(1);
  });

  it("is measured against the real wordmark, and only drawn on the homepage", () => {
    const footer = read("./Footer.jsx");
    expect(footer).toMatch(/useThreadFooter\(footerRef, wordmarkRef/);
    expect(footer).toMatch(/threaded \? <ThreadFooter \/> : null/);
    const app = read("../App.jsx");
    expect(app).toMatch(/threaded=\{shown === "hub"\}/);
  });

  it("keeps the logo in the hero and the close only — no watermarks elsewhere", () => {
    expect((HOME.match(/deck-mark/g) || []).length).toBe(1);       // the closing deck
    expect(HOME).not.toMatch(/left: "56%", top: "34%"/);           // v1's What-We-Do watermark
    // Hero plaque + closing mark + footer brand: the three legitimate appearances.
    expect((HOME.match(/omkar-logo\.png/g) || []).length).toBe(2);
  });
});

/* ---- the line itself (§2.8) --------------------------------------------- */
describe("the thread stays a hairline of muted gold", () => {
  it("strokes between 1 and 1.4px", () => {
    const widths = [...CSS.matchAll(/stroke-width:\s*([\d.]+)/g)].map((m) => Number(m[1]));
    expect(widths.length).toBeGreaterThan(0);
    for (const w of widths) {
      expect(w).toBeGreaterThanOrEqual(1);
      expect(w).toBeLessThanOrEqual(1.4);
    }
    expect(CSS).toMatch(/\.tr-run \{[\s\S]{0,240}?width: 1px/);
  });

  it("uses the existing gold palette and nothing else", () => {
    expect(CSS).toMatch(/--thread-ink: var\(--gold\)/);
    expect(CSS).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    expect(CSS).not.toMatch(/rgba?\(\d/);
  });

  it("has no glow, no neon, no blur, no backdrop-filter", () => {
    for (const banned of ["box-shadow: 0 0 1", "filter:", "backdrop-filter", "drop-shadow", "blur(", "text-shadow"]) {
      expect(CSS, banned).not.toContain(banned);
    }
    expect(JSX).not.toMatch(/filter|glow|neon/i);
  });

  it("animates only transform, opacity and stroke-dashoffset", () => {
    const ALLOWED = ["transform", "opacity", "stroke-dashoffset"];
    // `animation: none` is the reduced-motion pin, not an animation. Filter it
    // before auditing, or the pin itself reads as a violation.
    const transitions = [...CSS.matchAll(/transition:\s*([^;]+);/g)]
      .map((m) => m[1]).filter((v) => !/^\s*none/.test(v));
    expect(transitions.length).toBeGreaterThan(0);
    for (const value of transitions) {
      for (const part of value.split(",")) {
        expect(ALLOWED, value).toContain(part.trim().split(/\s+/)[0]);
      }
    }
    // Named animations: the shorthand gives a keyframe NAME, not a property, so
    // the audit has to follow the name to its keyframes.
    const names = [...CSS.matchAll(/animation:\s*([\w-]+)\s/g)].map((m) => m[1])
      .filter((n) => n !== "none");
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      // `flicker` is the diya system's own keyframes, reused deliberately.
      const body = keyframeBody(name === "flicker" ? COMPONENTS_CSS : CSS, name);
      expect(body, `@keyframes ${name}`).toBeTruthy();
      for (const decl of body.matchAll(/([a-z-]+):\s*[^;]+;/g)) {
        expect(ALLOWED, `${name} animates ${decl[1]}`).toContain(decl[1]);
      }
    }
  });

  it("draws with dashoffset against pathLength=1, so nothing measures the DOM", () => {
    expect(JSX).not.toMatch(/getTotalLength|getPointAtLength|getBoundingClientRect/);
    expect((JSX.match(/pathLength="1"/g) || []).length).toBeGreaterThanOrEqual(8);
    expect(CSS).toMatch(/stroke-dasharray: 1;/);
    expect(CSS).toMatch(/@keyframes tr-line-draw \{ from \{ stroke-dashoffset: 1; \} to \{ stroke-dashoffset: 0; \} \}/);
  });
});

/* ---- scroll-driven draw, and what happens without it (§2.3) ------------- */
describe("draw-on-scroll and its fallbacks", () => {
  it("uses view() timelines with the briefed range", () => {
    expect(CSS).toMatch(/@supports \(animation-timeline: view\(\)\) and \(animation-range: entry\)/);
    expect(CSS).toMatch(/animation-timeline: --tr;/);
    expect(CSS).toMatch(/animation-range: entry 10% cover 55%;/);
    expect(CSS).toMatch(/view-timeline-name: --tr;/);
  });

  it("declares animation-timeline AFTER the shorthand, or the shorthand wipes it", () => {
    const block = CSS.slice(CSS.indexOf("@supports (animation-timeline: view())"));
    for (const m of block.matchAll(/animation:\s*[^;]+;\s*\n\s*animation-timeline:/g)) expect(m).toBeTruthy();
    // And never the reverse.
    expect(block).not.toMatch(/animation-timeline:[^;]+;\s*\n\s*animation:/);
  });

  it("gates the draw on reduced motion as well as on support", () => {
    expect(CSS).toMatch(/@supports \(animation-timeline: view\(\)\) and \(animation-range: entry\) \{\s*\n\s*@media \(prefers-reduced-motion: no-preference\)/);
  });

  it("the finished state is the CSS default, so nothing can be stranded invisible", () => {
    // The base rule for every drawn thing is the drawn state.
    expect(CSS).toMatch(/\.tr-line \{[\s\S]{0,300}?stroke-dashoffset: 0;/);
    expect(CSS).toMatch(/\.tr-run \{[\s\S]{0,300}?transform: none;/);
    // No opacity: 0 or scaleY(0) outside the opt-in fallback and the keyframes.
    const outside = CSS
      .replace(/@supports \(animation-timeline[\s\S]*?\n\}\n\}/g, "")
      .replace(/@keyframes[\s\S]*?\n\}/g, "")
      .replace(/html\.thread-io[\s\S]*?\}/g, "}")
      .replace(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\n\}/g, "}")
      .replace(/\.tr-flame \{[\s\S]*?\}/, "}");
    expect(outside).not.toMatch(/opacity:\s*0;/);
    expect(outside).not.toMatch(/scaleY\(0\)|scaleX\(0\)/);
  });

  it("the IntersectionObserver fallback is opt-in three times over", () => {
    const hooks = read("../hooks/useMotion.js");
    expect(hooks).toMatch(/if \(prefersReduceNow\(\) \|\| supportsScrollTimelines\(\)\) return undefined;/);
    expect(hooks).toMatch(/if \(typeof IntersectionObserver === "undefined"\) return undefined;/);
    expect(hooks).toMatch(/classList\.add\("thread-io"\)/);
    // Exactly one observer for the whole thread, not one per segment.
    const body = hooks.slice(hooks.indexOf("export function useThreadDraw"), hooks.indexOf("function useMeasureOnce"));
    expect((body.match(/new IntersectionObserver/g) || []).length).toBe(1);
    expect(body).toMatch(/rootMargin: "0px 0px -8% 0px"/);
    // And a safety net, mirroring the reveals.
    expect(body).toMatch(/3000/);
    expect(body).toMatch(/is-drawn/);
  });

  it("checks animation-range support separately, because some engines accept one and not the other", () => {
    const hooks = read("../hooks/useMotion.js");
    expect(hooks).toMatch(/CSS\.supports\("animation-timeline: view\(\)"\) &&/);
    expect(hooks).toMatch(/CSS\.supports\("animation-range: entry"\)/);
  });
});

/* ---- reduced motion: the complete composition, held still (§6) ---------- */
describe("reduced motion shows the whole thread and hides nothing", () => {
  it("forces every drawn thing to its finished state", () => {
    const block = CSS.slice(CSS.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toMatch(/transform: none !important/);
    expect(block).toMatch(/stroke-dashoffset: 0 !important/);
    expect(block).toMatch(/\.tr-node \{ opacity: 0\.9 !important/);
    expect(block).toMatch(/\.tr-flame \{ opacity: 0\.95 !important/);
    expect(block).toMatch(/animation: none !important/);
    expect(block).toMatch(/transition: none !important/);
  });

  it("still renders the full composition — every piece is in the DOM", () => {
    const { container } = render(
      <>
        <ThreadRail chapter="a" variant="knot" diya={0} />
        <ThreadHeroTie />
        <ThreadSpine />
        <ThreadCross edge="top" />
        <ThreadStrand index={0} />
        <ThreadStitch />
        <ThreadFooter />
      </>
    );
    // Nothing is conditionally omitted for reduced motion: the artwork is always
    // rendered, and CSS decides whether it draws or simply is drawn.
    expect(container.querySelectorAll(".tr").length).toBe(1);
    expect(container.querySelectorAll(".tr-line").length).toBeGreaterThanOrEqual(8);
    expect(container.querySelectorAll(".tr-node").length).toBeGreaterThanOrEqual(5);
    expect(container.querySelector(".tr-flame")).toBeTruthy();
    expect(JSX).not.toMatch(/prefersReducedMotion|usePrefersReducedMotion/);
  });

  it("the flame stops flickering rather than flickering faster", () => {
    const block = CSS.slice(CSS.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toMatch(/\.tr\.is-inview \.tr-flame \{ animation: none !important; \}/);
    expect(block).not.toMatch(/0\.001ms/);
  });
});

/* ---- accessibility and cost -------------------------------------------- */
describe("the thread is decorative and cheap", () => {
  it("is hidden from assistive technology and cannot be focused", () => {
    const { container } = render(<ThreadRail chapter="a" />);
    for (const svg of container.querySelectorAll("svg")) {
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      expect(svg.getAttribute("focusable")).toBe("false");
    }
    expect(container.querySelector(".tr-strand, .tr")).toBeTruthy();
  });

  it("adds no tab stops", () => {
    const { container } = render(
      <>
        <ThreadRail chapter="a" diya={1} /><ThreadSpine /><ThreadCross edge="bottom" />
        <ThreadStrand index={0} /><ThreadStitch /><ThreadFooter /><ThreadHeroTie />
      </>
    );
    expect(container.querySelectorAll("a, button, input, [tabindex]").length).toBe(0);
  });

  it("never intercepts a click or a touch", () => {
    for (const sel of [".tr {", ".tr-cross {", ".tr-spine {", ".tr-stitch {", ".tr-foot {", ".tr-tie {", ".tr-strand {"]) {
      // The positioning block, not the first mention of the selector — several of
      // these also appear in a grouped `display: none` rule further up.
      const at = CSS.indexOf(`${sel}\n  position: absolute`);
      expect(at, `${sel} positioning block`).toBeGreaterThan(-1);
      const block = CSS.slice(at, CSS.indexOf("}", at));
      expect(block, sel).toMatch(/pointer-events: none/);
    }
  });

  it("runs no rAF loop and listens to no scroll event", () => {
    const hooks = read("../hooks/useMotion.js");
    const body = hooks.slice(hooks.indexOf("export function useThreadDraw"), hooks.indexOf("export function useThreadSplit"));
    expect(body).not.toMatch(/requestAnimationFrame/);
    expect(body).not.toMatch(/addEventListener\("scroll"/);
    expect(JSX).not.toMatch(/requestAnimationFrame|addEventListener/);
  });

  it("measures only on mount, debounced resize, language change and fonts-ready", () => {
    const hooks = read("../hooks/useMotion.js");
    const body = hooks.slice(hooks.indexOf("function useMeasureOnce"), hooks.indexOf("export function useThreadSplit"));
    expect(body).toMatch(/setTimeout\(run, 140\)/);
    expect(body).toMatch(/addEventListener\("resize"/);
    expect(body).toMatch(/passive: true/);
    expect(body).toMatch(/fonts\.ready/);
    expect(body).not.toMatch(/addEventListener\("scroll"/);
    expect(body).not.toMatch(/requestAnimationFrame/);
  });
});

/* ---- the diya progression (§4) ------------------------------------------ */
describe("the lamps light one, two, three", () => {
  it("puts a flame on exactly the first three chapters", () => {
    const diyas = [...HOME.matchAll(/diya=\{(\d)\}/g)].map((m) => Number(m[1]));
    expect(diyas).toEqual([0, 1, 2]);
  });

  it("leaves the hero's real lamps alone, because their state is data", () => {
    // The hero diya row is driven by litDiyas(), from the programme dates. If the
    // thread hijacked it, scrolling would overwrite what the lamps actually mean.
    expect(HOME).toMatch(/litDiyas/);
    expect(HOME).toMatch(/lit=\{lit\[i\]\}/);
    const css = CSS;
    expect(css).not.toMatch(/\.diya-row/);
    expect(css).not.toMatch(/\.diya-btn/);
  });

  it("reuses the diya system's own token and keyframes rather than inventing a glow", () => {
    expect(CSS).toMatch(/rgba\(var\(--diya-glow-rgb\)/);
    expect(CSS).toMatch(/animation: flicker 3\.4s ease-in-out infinite/);
    const components = read("../styles/components.css");
    expect(components).toMatch(/@keyframes flicker/);
  });

  it("phases the three lamps apart, and gates them to their own section", () => {
    expect(CSS).toMatch(/animation-delay: calc\(var\(--ti, 0\) \* -1\.15s\)/);
    // Set by the rail, not by the page: the only pre-existing data-motion-gate in
    // Home is the hero's diya row, which is a different element doing the same job.
    expect(HOME).not.toMatch(/ThreadRail[^\n]*data-motion-gate/);
    expect(JSX).toMatch(/data-motion-gate=\{lamp \? "" : undefined\}/);
    expect(CSS).toMatch(/\.tr\.is-inview \.tr-flame/);
  });

  it("the flame arrives after the thread passes, not before", () => {
    const block = CSS.slice(CSS.indexOf("@supports (animation-timeline: view())"));
    const lineRange = block.match(/\.tr-line \{\s*\n\s*animation:[\s\S]*?animation-range: ([^;]+);/)[1];
    const flameRange = block.match(/\.tr-flame \{\s*\n\s*animation:[\s\S]*?animation-range: ([^;]+);/)[1];
    expect(lineRange).toBe("entry 10% cover 55%");
    expect(flameRange).toBe("cover 34% cover 56%");
  });
});

/* ---- rendering ---------------------------------------------------------- */
describe("the components render", () => {
  it("renders a rail with a run, two curve boxes and a node", () => {
    const { container } = render(<ThreadRail chapter="events" variant="steady" />);
    expect(container.querySelectorAll(".tr-run").length).toBe(1);
    expect(container.querySelectorAll(".tr-curl").length).toBe(2);
    expect(container.querySelectorAll(".tr-node").length).toBe(1);
    expect(container.querySelector(".tr").getAttribute("data-chapter")).toBe("events");
    expect(container.querySelector(".tr-flame")).toBe(null);
  });

  it("adds the flame only when the chapter carries a lamp", () => {
    const { container } = render(<ThreadRail chapter="watch" variant="long" diya={2} />);
    expect(container.querySelector(".tr-flame")).toBeTruthy();
    expect(container.querySelector(".tr-node--diya")).toBeTruthy();
    expect(container.querySelector(".tr").getAttribute("data-motion-gate")).toBe("");
    expect(container.querySelector(".tr").style.getPropertyValue("--ti")).toBe("2");
  });

  it("falls back to the knot curve for an unknown variant", () => {
    const { container } = render(<ThreadRail chapter="x" variant="nonsense" />);
    const knot = CURLS.find((c) => c.name === "knot").d;
    expect(container.querySelector(".tr-curl--d path").getAttribute("d")).toBe(knot);
  });

  it("mirrors the return crossing rather than authoring a second path", () => {
    expect(CSS).toMatch(/\.tr-cross--bottom \.tr-corner \{ transform: scaleX\(-1\)/);
    const { container } = render(<ThreadCross edge="bottom" />);
    expect(container.querySelector(".tr-cross--bottom")).toBeTruthy();
  });
});
