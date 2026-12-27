import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { useRef } from "react";
import { useSlideIndicator } from "./hooks/useMotion.js";
import { translations } from "./data/content.js";
import Gallery from "./pages/Gallery.jsx";
import Nav from "./components/Nav.jsx";

/* ==========================================================================
   §5B / §5D / §7 — the interaction features and the motion personality.

   These are the parts of the brief that a screenshot cannot prove: whether a
   hover effect is gated to devices that have a pointer, whether a press answers
   within 100ms, whether a shared-element run measures once and animates only
   transform, whether a modal sheet locks scroll and traps focus.

   Two tiers, because happy-dom computes no styles and animates nothing:
     · the CSS and JSX are asserted structurally, with the numbers read out of
       the source so a changed duration fails the test;
     · the measurement logic is asserted behaviourally, with getBoundingClientRect
       stubbed to real numbers, because that logic is where a wrong offset would
       put the highlight under the wrong tab.

   The painted result of all of it is measured separately, in a real browser, by
   _harness/browser/validate.cjs.
   ========================================================================== */

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");

const css = {
  tokens: read("./styles/tokens.css"),
  base: read("./styles/base.css"),
  components: read("./styles/components.css"),
  motion: read("./styles/motion.css"),
  pages: read("./styles/pages.css"),
  thread: read("./styles/thread.css"),
};
const jsx = {
  gallery: read("./pages/Gallery.jsx"),
  nav: read("./components/Nav.jsx"),
  events: read("./pages/Events.jsx"),
  motion: read("./hooks/useMotion.js"),
};

/** Every CSS rule in the stylesheets, as [selector, body] pairs. Comments are
    stripped first so a rule described in prose is not mistaken for a rule. */
function rules(source) {
  const noComments = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = [];
  const re = /([^{}@]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(noComments))) out.push([m[1].trim(), m[2]]);
  return out;
}

/* ---------------------------------------------------------------- §7 hover */
describe("§7 — hover effects live under @media (hover: hover)", () => {
  const files = ["components", "motion", "pages", "base", "thread"];

  it("no stylesheet declares a bare :hover rule outside a hover gate", () => {
    // A hover rule that is not gated fires on tap and then STICKS on a phone:
    // the element stays lifted after the finger leaves. Measured before this
    // change, all 29 hover rules in the prototype were ungated.
    for (const f of files) {
      const src = css[f];
      // remove every @media (hover: hover) { ... } block, brace-counted
      const stripped = removeHoverMedia(src);
      const offenders = rules(stripped)
        .filter(([sel]) => /:hover/.test(sel))
        .map(([sel]) => sel.split(",")[0].trim());
      expect(offenders, `${f}.css has ungated :hover rules`).toEqual([]);
    }
  });

  it("every gated hover rule has a :focus-visible equivalent outside the gate", () => {
    // Gating hover removes it from keyboard users too, so each one needs a twin.
    // §7: "every hover effect needs a touch equivalent" — focus-visible is the
    // keyboard half, :active (tested below) is the touch half.
    for (const f of ["components", "motion", "pages"]) {
      const src = css[f];
      const inside = hoverMediaBody(src);
      const outside = removeHoverMedia(src);
      const hoverSels = rules(inside)
        .filter(([sel]) => /:hover/.test(sel))
        .flatMap(([sel]) => sel.split(",").map((s) => s.trim()))
        .filter((s) => /:hover/.test(s));
      expect(hoverSels.length, `${f}.css gated nothing`).toBeGreaterThan(0);
      // The invariant is exact: for every selector inside the gate that carries
      // `:hover`, the same selector with `:focus-visible` (or `:focus-within`,
      // where the element cannot itself take focus — `.event-row` is an <article>)
      // must appear OUTSIDE the gate. Grouping the two into one rule is not
      // allowed, because then the keyboard path is inside `@media (hover: hover)`
      // and a keyboard-only device never sees it.
      const ungatedSelectors = new Set(
        rules(outside).flatMap(([s]) => s.split(",").map((x) => x.trim())),
      );
      for (const sel of hoverSels) {
        const twin = sel.replace(/:hover/g, ":focus-visible");
        const within = sel.replace(/:hover/g, ":focus-within");
        expect(
          ungatedSelectors.has(twin) || ungatedSelectors.has(within),
          `${f}.css: "${sel}" has no ungated keyboard twin`,
        ).toBe(true);
      }
    }
  });
});

/* ---------------------------------------------------------------- §7 press */
describe("§7 — press feedback within 100ms, via a transition not a keyframe", () => {
  it("declares a 100ms press token", () => {
    expect(css.tokens).toMatch(/--t-press:\s*0\.1s;/);
  });

  it("scales to 0.98 on :active, and the rule is NOT hover-gated", () => {
    // :active is the touch equivalent, so gating it behind (hover: hover) would
    // remove it from exactly the devices that need it.
    const ungated = removeHoverMedia(css.motion);
    expect(ungated).toMatch(/:active\s*\{[^}]*transform:\s*scale\(0\.98\)/);
    const press = ungated.match(/:is\(([^)]*)\):active/s);
    expect(press, "the press rule should cover a control list").not.toBeNull();
    const covered = press[1];
    for (const control of [".tool-btn", ".diya-btn", ".year-btn", ".nav-link", ".gal-item", ".event-row"]) {
      expect(covered, `press state missing ${control}`).toContain(control);
    }
  });

  it("animates press with a transition, so it reverses mid-flight", () => {
    // §5B: "use CSS transitions (not keyframes) for hover/press so they reverse
    // mid-flight". A keyframe restarts; a transition interpolates from wherever
    // the value currently is.
    const ungated = removeHoverMedia(css.motion);
    expect(ungated).toMatch(/transition-duration:\s*var\(--t-press\)/);
    expect(ungated).not.toMatch(/@keyframes[^{]*press/);
  });

  it("no press or hover rule animates a layout property", () => {
    for (const f of ["components", "motion", "pages"]) {
      for (const [sel, body] of rules(removeHoverMedia(css[f]).concat(hoverMediaBody(css[f])))) {
        if (!/:active|:hover|:focus-visible/.test(sel)) continue;
        expect(body, `${sel} animates a layout property`).not.toMatch(/\b(width|height|top|left|right|bottom|margin|padding)\s*:/);
      }
    }
  });
});

/* --------------------------------------------------- §7 the timing bands */
describe("§7 — every duration sits in the band the brief specifies", () => {
  const seconds = (s) => parseFloat(s) * (s.includes("ms") ? 0.001 : 1);

  it("nav indicator 280-320ms, shared element 420-480ms, sheet 320ms", () => {
    expect(css.tokens).toMatch(/--t-sheet:\s*0\.32s;/);
    const nav = css.components.match(/\.nav-indicator\s*\{([^}]*)\}/);
    expect(nav, "the nav indicator has no rule").not.toBeNull();
    const dur = nav[1].match(/transition:\s*transform\s+([\d.]+m?s)/);
    expect(dur, "the indicator must transition transform").not.toBeNull();
    const d = seconds(dur[1]);
    expect(d).toBeGreaterThanOrEqual(0.28);
    expect(d).toBeLessThanOrEqual(0.32);

    // the sheet uses the token, not --t-med (which is 400ms and out of band)
    const drawer = css.components.match(/\.drawer\s*\{([^}]*)\}/);
    expect(drawer[1]).toMatch(/var\(--t-sheet\)/);
    expect(drawer[1]).not.toMatch(/var\(--t-med\)/);

    /* The segmented control's pill is a TOGGLE, and §11 puts toggles in a
       different band from the nav indicator: 120-200ms, not 280-320ms. Both are
       driven by the same hook, so it would be easy to give them the same duration
       and have a filter feel as slow as a page change. */
    const pill = css.components.match(/\.seg-pill\s*\{([^}]*)\}/);
    expect(pill, "the segmented control's pill has no rule").not.toBeNull();
    const pillDur = pill[1].match(/transition:\s*transform\s+var\((--[\w-]+)\)/);
    expect(pillDur, "the pill must transition transform, on a token").not.toBeNull();
    const pillToken = css.tokens.match(new RegExp(pillDur[1] + ":\\s*([\\d.]+m?s)"));
    expect(pillToken, `${pillDur[1]} is not defined in tokens.css`).not.toBeNull();
    const pd = seconds(pillToken[1]);
    expect(pd, "a toggle belongs in the 120-200ms band").toBeGreaterThanOrEqual(0.12);
    expect(pd).toBeLessThanOrEqual(0.2);
    // Width is written as a property and must never be transitioned: animating it
    // is layout-property animation, and scaleX would smear the border-radius into
    // an oval mid-flight.
    expect(pill[1]).not.toMatch(/transition[^;]*width/);
    expect(pill[1]).not.toMatch(/transition[^;]*scale/);

    // A class rule beats the UA's `[hidden] { display: none }`, so the panels have
    // to say it themselves or the control would appear to do nothing at all.
    expect(css.components).toMatch(/\.seg-panel\[hidden\]\s*\{\s*display:\s*none/);

    // the shared element is JS-driven, so the number lives in Gallery.jsx
    const flips = jsx.gallery.match(/playFlip\([^)]*,\s*(\d+)\)/g) || [];
    expect(flips.length, "no FLIP calls found").toBeGreaterThan(0);
    for (const call of flips) {
      const ms = parseInt(call.match(/(\d+)\)$/)[1], 10);
      expect(ms, `${call} out of the shared-element band`).toBeGreaterThanOrEqual(420);
      expect(ms).toBeLessThanOrEqual(480);
    }
  });

  it("UI feedback stays inside 120-200ms", () => {
    expect(css.tokens).toMatch(/--t-fast:\s*0\.2s;/);
    const fast = css.tokens.match(/--t-fast:\s*([\d.]+)s/);
    expect(seconds(fast[1] + "s")).toBeLessThanOrEqual(0.2);
  });
});

/* --------------------------------------------- §5B shared element (FLIP) */
describe("§5B — the gallery thumbnail grows into the lightbox image", () => {
  it("measures once on open and never during scroll", () => {
    // First: the thumbnail rect is read in the click handler.
    expect(jsx.gallery).toMatch(/fromRect\.current = el && !reduce \? el\.getBoundingClientRect\(\) : null/);
    // Last: the lightbox rect is read once, inside a single rAF after mount.
    expect(jsx.gallery).toMatch(/if \(img\.complete\) raf = window\.requestAnimationFrame\(run\)/);
    // No rAF loop, and no scroll or resize listener anywhere in the component.
    expect(jsx.gallery).not.toMatch(/addEventListener\(\s*["']scroll/);
    expect(jsx.gallery).not.toMatch(/addEventListener\(\s*["']resize/);
    expect(jsx.gallery.match(/requestAnimationFrame/g).length).toBeLessThanOrEqual(3);
  });

  it("animates transform and opacity only", () => {
    const frames = jsx.gallery.match(/el\.animate\(\s*\[([\s\S]*?)\],/);
    expect(frames, "no WAAPI keyframes found").not.toBeNull();
    const props = new Set([...frames[1].matchAll(/(\w+):/g)].map((m) => m[1]));
    expect([...props].sort()).toEqual(["opacity", "transform"]);
  });

  it("uses a non-uniform scale, because the two aspect ratios differ", () => {
    // A uniform scale() would stretch a 4:5 thumbnail into a 16:10 lightbox.
    expect(jsx.gallery).toMatch(/scale\(\$\{sx\}, \$\{sy\}\)/);
    expect(jsx.gallery).toMatch(/const sx = last\.width \? first\.width \/ last\.width : 1/);
    expect(jsx.gallery).toMatch(/const sy = last\.height \? first\.height \/ last\.height : 1/);
  });

  it("falls back to a plain fade under prefers-reduced-motion", () => {
    // Nothing is measured, so nothing can be transformed; the dialog's existing
    // opacity transition is the fade.
    expect(jsx.gallery).toMatch(/if \(reduce \|\| !first \|\| !img \|\| typeof img\.animate !== "function"\)/);
    expect(jsx.gallery).toMatch(/const reduce = usePrefersReducedMotion\(\)/);
  });

  it("keeps the dialog mounted and visible while the reverse run plays", () => {
    // Otherwise the subject unmounts on frame one and there is nothing to watch.
    expect(jsx.gallery).toMatch(/const shown = open >= 0 \? open : closing;/);
    expect(jsx.gallery).toMatch(/className=\{shown >= 0 \? "lightbox is-open" : "lightbox"\}/);
    expect(jsx.gallery).toMatch(/tabIndex=\{shown >= 0 \? 0 : -1\}/);
  });

  it("routes every close path through the reverse run", () => {
    for (const path of ['if (e.key === "Escape") requestClose();',
      "if (e.target === e.currentTarget) requestClose();",
      "onClick={requestClose}"]) {
      expect(jsx.gallery, `missing ${path}`).toContain(path);
    }
    // and no close path may bypass it
    expect(jsx.gallery).not.toMatch(/onClick=\{\(\) => setOpen\(-1\)\}/);
  });
});

/* ------------------------------------------- §5D sliding nav indicator */
describe("§5D — one measured highlight that glides between controls", () => {
  const WIDTHS = { a: 60, b: 90, c: 70 };
  function Harness({ initial = "b", items = ["a", "b", "c"] }) {
    const ref = useRef(null);
    useSlideIndicator(ref, ".nav-link", "aria-current", "page", [initial]);
    return (
      <nav ref={ref} className="nav-tabs">
        {items.map((id) => (
          <a
            key={id}
            className="nav-link"
            href={`#/${id}`}
            data-w={WIDTHS[id]}
            aria-current={id === initial ? "page" : undefined}
          >
            {id}
          </a>
        ))}
      </nav>
    );
  }

  /** happy-dom returns all-zero rects, so give each link a real box.

      The position is computed by walking preceding siblings, NOT by accumulating
      across calls. An order-dependent stub is a trap: the indicator span inside
      the nav also gets measured and returns zeros, which silently shifts every
      subsequent link. Deriving the box from the element's own place in the DOM
      makes the stub correct no matter what measures first, or how often. */
  function stubRects(gap = 20) {
    vi.spyOn(window.HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function rect() {
      if (this.classList && this.classList.contains("nav-tabs")) {
        return { left: 0, top: 0, width: 1000, height: 20, right: 1000, bottom: 20 };
      }
      const w = Number(this.getAttribute && this.getAttribute("data-w"));
      if (!w) return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
      let left = 0;
      let sib = this.previousElementSibling;
      while (sib) {
        const sw = Number(sib.getAttribute && sib.getAttribute("data-w"));
        if (sw) left += sw + gap;
        sib = sib.previousElementSibling;
      }
      return { left, top: 0, width: w, height: 20, right: left + w, bottom: 20 };
    });
  }

  afterEach(() => { vi.restoreAllMocks(); });

  it("writes the active tab's offset and width onto the container", () => {
    stubRects();
    const { container } = render(<Harness initial="b" />);
    const nav = container.querySelector(".nav-tabs");
    // a=60 then a 20px gap, so b starts at 80 and is 90 wide
    expect(nav.style.getPropertyValue("--ind-x")).toBe("80px");
    expect(nav.style.getPropertyValue("--ind-w")).toBe("90px");
  });

  it("measures the first tab at offset 0", () => {
    stubRects();
    const { container } = render(<Harness initial="a" />);
    const nav = container.querySelector(".nav-tabs");
    expect(nav.style.getPropertyValue("--ind-x")).toBe("0px");
    expect(nav.style.getPropertyValue("--ind-w")).toBe("60px");
  });

  it("measures the last tab from the two before it", () => {
    stubRects();
    const { container } = render(<Harness initial="c" />);
    const nav = container.querySelector(".nav-tabs");
    expect(nav.style.getPropertyValue("--ind-x")).toBe("190px");   // 60+20+90+20
    expect(nav.style.getPropertyValue("--ind-w")).toBe("70px");
  });

  it("collapses the highlight when nothing is current", () => {
    stubRects();
    const { container } = render(<Harness initial="zzz" />);
    const nav = container.querySelector(".nav-tabs");
    expect(nav.style.getPropertyValue("--ind-w")).toBe("0px");
  });

  it("survives a container that has not mounted", () => {
    // A measurement hook that throws on a missing ref would take the page with it.
    function Orphan() {
      const ref = useRef(null);
      useSlideIndicator(ref, ".nav-link", "aria-current", "page", []);
      return <div>nothing measured here</div>;
    }
    expect(() => render(<Orphan />)).not.toThrow();
  });

  it("glides by transform only, and is hidden where the tab list is hidden", () => {
    const rule = css.components.match(/\.nav-indicator\s*\{([^}]*)\}/)[1];
    expect(rule).toMatch(/transform:\s*translate3d\(var\(--ind-x\), 0, 0\)/);
    expect(rule).toMatch(/width:\s*var\(--ind-w\)/);
    expect(rule).not.toMatch(/transition:[^;]*width/);   // width steps, never animates
    expect(rule).toMatch(/pointer-events:\s*none/);
    // .nav-tabs is display:none below 1024px, so the rule must not draw a stray line
    const narrow = css.components.slice(css.components.indexOf("@media (max-width: 1024px)"));
    expect(narrow).toMatch(/\.nav-indicator \{ display: none; \}/);
  });

  it("the indicator is decoration — aria-current is what assistive tech reads", () => {
    expect(jsx.nav).toMatch(/<span className="nav-indicator" aria-hidden="true" \/>/);
    expect(jsx.nav).toMatch(/aria-current=\{tab === id \? "page" : undefined\}/);
  });

  it("re-measures on a language change, because labels are not the same width", () => {
    expect(jsx.nav).toMatch(/useSlideIndicator\(tabsRef, "\.nav-link", "aria-current", "page", \[tab, lang\]\)/);
  });
});

/* ------------------------------------------------- §5B bottom sheet */
describe("§5B — the mobile menu behaves as a sheet", () => {
  it("locks scroll and compensates for the scrollbar gutter", () => {
    // Without the compensation every fixed element shifts 15px sideways when the
    // scrollbar disappears — exactly the horizontal jump §8 checks for.
    expect(jsx.nav).toMatch(/de\.style\.overflow = "hidden"/);
    expect(jsx.nav).toMatch(/const gap = window\.innerWidth - de\.clientWidth/);
    expect(jsx.nav).toMatch(/if \(gap > 0\) de\.style\.paddingRight = `\$\{gap\}px`/);
    // and restores both on close
    expect(jsx.nav).toMatch(/de\.style\.overflow = prevOverflow/);
    expect(jsx.nav).toMatch(/de\.style\.paddingRight = prevPad/);
  });

  it("traps Tab in both directions and closes on Escape", () => {
    expect(jsx.nav).toMatch(/if \(e\.key !== "Tab"\) return;/);
    expect(jsx.nav).toMatch(/if \(e\.shiftKey && \(active === firstEl \|\| !sheet\.contains\(active\)\)\)/);
    expect(jsx.nav).toMatch(/else if \(!e\.shiftKey && \(active === lastEl \|\| !sheet\.contains\(active\)\)\)/);
    expect(jsx.nav).toMatch(/e\.preventDefault\(\);\s*\n\s*lastEl\.focus\(\)/);
    expect(jsx.nav).toMatch(/if \(e\.key === "Escape"\)/);
    // focus returns to the control that opened it
    expect(jsx.nav).toMatch(/toggleRef\.current\?\.focus\(\)/);
  });

  it("moves focus into the sheet on open, rather than waiting for a press", () => {
    expect(jsx.nav).toMatch(/const first = focusables\(\)\[0\];\s*\n\s*if \(first\) first\.focus\(\)/);
  });

  it("is announced as a modal dialog", () => {
    expect(jsx.nav).toMatch(/role="dialog"/);
    expect(jsx.nav).toMatch(/aria-modal=\{open \|\| undefined\}/);
    expect(jsx.nav).toMatch(/aria-controls="nav-drawer"/);
  });

  it("eases without overshoot", () => {
    // --ease-expo is cubic-bezier(.16, 1, .3, 1): it decelerates to its end
    // value and never passes it. A spring would rebound, which §5B rejects.
    expect(css.tokens).toMatch(/--ease-expo:\s*cubic-bezier\(0\.16, 1, 0\.3, 1\)/);
    const drawer = css.components.match(/\.drawer\s*\{([^}]*)\}/)[1];
    expect(drawer).toMatch(/var\(--ease-expo\)/);
    expect(drawer).not.toMatch(/cubic-bezier\([^)]*-\d/);   // no negative overshoot control point
    // height is never animated, so opening cannot shift the page
    expect(drawer).not.toMatch(/transition:[^;]*height/);
  });
});

/* ------------------------------------------- §5D event-row hover preview */
describe("§5D — the event-row preview is desktop-only with a touch equivalent", () => {
  it("hides the calendar control behind a pointer gate", () => {
    const inside = hoverMediaBody(css.components);
    expect(inside).toMatch(/\.event-row \.ics-btn \{[^}]*opacity: 0/);
    expect(inside).toMatch(/\.event-row:hover \.ics-btn \{ opacity: 1; transform: none; \}/);
  });

  it("leaves the control visible on touch, which IS the equivalent", () => {
    // Outside the gate there must be no rule hiding it, so a coarse pointer sees
    // the control with nothing to discover.
    const outside = removeHoverMedia(css.components);
    expect(outside).not.toMatch(/\.ics-btn\s*\{[^}]*opacity:\s*0/);
  });

  it("reveals on focus-within too, so a keyboard user never loses the button", () => {
    // Outside the gate: a keyboard-only device does not match (hover: hover), so
    // a twin placed inside it would never apply to the user who needs it.
    const outside = removeHoverMedia(css.components);
    expect(outside).toMatch(/\.event-row:focus-within \.ics-btn/);
    expect(outside).toMatch(/\.event-row:focus-within::before/);
    expect(hoverMediaBody(css.components)).not.toMatch(/:focus-within/);
  });

  it("grows a plate instead of the row, so the type is never scaled", () => {
    const inside = hoverMediaBody(css.components);
    expect(inside).toMatch(/\.event-row::before \{[\s\S]*?position: absolute/);
    expect(inside).toMatch(/\.event-row::before \{[\s\S]*?pointer-events: none/);
    expect(inside).toMatch(/\.event-row:hover::before[\s\S]*?transform: scale\(1\)/);
    // the row itself must not scale on hover
    expect(inside).not.toMatch(/\.event-row:hover\s*\{[^}]*transform:\s*scale/);
  });

  it("puts the plate under the content with a stacking context", () => {
    const row = css.components.match(/\.event-row \{([\s\S]*?)\n\}/)[1];
    expect(row).toMatch(/position: relative/);
    expect(row).toMatch(/z-index: 0/);
    const side = css.components.match(/\.event-side \{([^}]*)\}/);
    expect(side, "the row's control column has no rule").not.toBeNull();
    expect(side[1]).toMatch(/position: relative/);
    expect(side[1]).toMatch(/z-index: 1/);
  });
});

/* ==========================================================================
   Rendered behaviour: the lightbox really opens, and really closes.
   ========================================================================== */
describe("the gallery lightbox, rendered", () => {
  const t = translations.en;
  const c = { galleryEyebrow: "Gallery", galleryTitle: ["Moments,", "*kept"], galleryLede: "Photographs.", viewLarger: "View larger" };
  const items = t.galleryItems;

  beforeEach(() => {
    vi.useFakeTimers();
    // happy-dom has no WAAPI; a stub records whether a run was attempted.
    window.HTMLElement.prototype.animate = vi.fn(() => ({
      reverse: vi.fn(),
      finished: Promise.resolve(),
      cancel: vi.fn(),
    }));
    window.matchMedia = window.matchMedia || vi.fn((q) => ({ matches: false, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it("opens on a click and closes on Escape", () => {
    const { container } = render(<Gallery t={t} c={c} lang="en" items={items} />);
    const tile = container.querySelector(".gal-item");
    const box = () => container.querySelector(".lightbox");
    // The dialog is mounted but aria-hidden while closed, and a role query
    // ignores aria-hidden by design — so assert on the element, not the role.
    expect(box()).toBeTruthy();
    expect(box().getAttribute("aria-hidden")).toBe("true");
    expect(box().className).not.toContain("is-open");

    act(() => { fireEvent.click(tile); });
    expect(box().className).toContain("is-open");
    expect(box().getAttribute("aria-hidden")).toBe("false");
    expect(box().querySelector("img").getAttribute("src")).toBe(items[0].src);

    act(() => { fireEvent.keyDown(document, { key: "Escape" }); });
    // the reverse run deliberately keeps the subject mounted and visible for its
    // 450ms; the 520ms guard timer is what finally lets go
    act(() => { vi.advanceTimersByTime(560); });
    expect(box().className).not.toContain("is-open");
    expect(box().getAttribute("aria-hidden")).toBe("true");
  });

  it("measures the thumbnail exactly once per open", () => {
    const { container } = render(<Gallery t={t} c={c} lang="en" items={items} />);
    const tile = container.querySelector(".gal-item");
    // Spying the ELEMENT rather than the prototype: the reveal subsystem and the
    // motion gates measure other elements on this page, and counting those would
    // make the assertion measure the wrong thing.
    const spy = vi.spyOn(tile, "getBoundingClientRect")
      .mockReturnValue({ left: 10, top: 20, width: 100, height: 120, right: 110, bottom: 140 });
    act(() => { fireEvent.click(tile); });
    expect(spy).toHaveBeenCalledTimes(1);          // First, and only First
    expect(container.querySelector(".lightbox").className).toContain("is-open");
  });

  it("does not measure the thumbnail at all under reduced motion", () => {
    window.matchMedia = vi.fn((q) => ({
      matches: /prefers-reduced-motion/.test(q), media: q,
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
      addListener: vi.fn(), removeListener: vi.fn(),
    }));
    const { container } = render(<Gallery t={t} c={c} lang="en" items={items} />);
    const tile = container.querySelector(".gal-item");
    const spy = vi.spyOn(tile, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 1, height: 1 });
    act(() => { fireEvent.click(tile); });
    expect(spy).not.toHaveBeenCalled();
    expect(window.HTMLElement.prototype.animate).not.toHaveBeenCalled();
    // the dialog still opens — reduced motion removes the movement, not the feature
    expect(container.querySelector(".lightbox").className).toContain("is-open");
    // and closes immediately, with no run to wait for
    act(() => { fireEvent.keyDown(document, { key: "Escape" }); });
    expect(container.querySelector(".lightbox").className).not.toContain("is-open");
  });
});

/* ==========================================================================
   helpers — brace-counted, because a nested @media block ends with more than
   one closing brace and a naive slice would cut the stylesheet in the wrong
   place.
   ========================================================================== */
function hoverMediaBody(source) {
  // Comments are stripped first. This file's own CSS comments name the selectors
  // they are explaining, so an assertion run against the raw text matches prose
  // and reports a rule that is not there.
  source = source.replace(/\/\*[\s\S]*?\*\//g, "");
  let out = "";
  const re = /@media \(hover: hover\) \{/g;
  let m;
  while ((m = re.exec(source))) {
    let i = m.index + m[0].length;
    let depth = 1;
    const start = i;
    while (i < source.length && depth) {
      if (source[i] === "{") depth += 1;
      else if (source[i] === "}") depth -= 1;
      i += 1;
    }
    out += source.slice(start, i - 1) + "\n";
  }
  return out;
}

function removeHoverMedia(source) {
  const noComments = source.replace(/\/\*[\s\S]*?\*\//g, "");
  let out = "";
  let cursor = 0;
  const re = /@media \(hover: hover\) \{/g;
  let m;
  while ((m = re.exec(noComments))) {
    let i = m.index + m[0].length;
    let depth = 1;
    while (i < noComments.length && depth) {
      if (noComments[i] === "{") depth += 1;
      else if (noComments[i] === "}") depth -= 1;
      i += 1;
    }
    out += noComments.slice(cursor, m.index);
    cursor = i;
  }
  out += noComments.slice(cursor);
  return out;
}
