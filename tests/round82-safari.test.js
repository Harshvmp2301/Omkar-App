import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

/* Round 82 — the consolidated Safari/iOS and frontend-reliability round.

   Six findings were investigated against the source. Two were confirmed and
   fixed (S2, S6), two were fixed in a narrower form than proposed (S3, S5),
   and three were confirmed NOT to be defects and deliberately left alone
   (S1, S4, and the matchMedia review). A decision not to change something is
   only durable if it is written down where a future round will trip over it,
   so both kinds are pinned here: the changes, and the reasons the unchanged
   things must stay unchanged.

   These are source-level guards, in the tradition of the rest of this suite.
   What can be tested as behaviour is tested as behaviour elsewhere: the worker
   in tests/round82-sw-caching.test.js, and the reveal observer, the drawer's
   scroll restoration and the contact form in tests/dom/.

   Comment stripping, and why it is line-anchored: the stylesheet and the
   components now carry long comments that QUOTE the declarations being judged
   (`background-position`, `position: relative`, `touch-action: pinch-zoom`,
   `noValidate`, `required`). A negative assertion against unstripped text would
   fail on prose. Round 81 proved that the naive "any block comment" pattern is
   unsafe on a file containing a glob, because the slash-then-star inside a
   double-star glob opens a comment that never closes and swallows the rest of
   the file — it took the whole vitest config with it. So the block pattern here
   is anchored to a line start, and whole-line double-slash comments are removed
   separately. Trailing comments survive on purpose; no assertion below depends
   on one. (This paragraph is itself the reason: it describes that hazard
   without spelling the two characters that would trigger it.) */

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const css = read("../src/styles.css");
const app = read("../src/App.jsx");
const header = read("../src/components/Header.jsx");
const contact = read("../src/components/ContactView.jsx");
const logo = read("../src/utils/logo.js");
const html = read("../index.html");

/** Judge the code, not the prose. See the header comment.
 *
 *  Line endings are normalised FIRST, and that is load-bearing rather than
 *  cosmetic: the owner checks out on Windows, so on their machine every file
 *  this reads arrives with CRLF. Two assertions below span a line break, and
 *  against a CRLF file one of them failed outright while the other — a NEGATIVE
 *  assertion, `not.toContain(" required\n")` — passed VACUOUSLY, testing
 *  nothing at all. A carriage return carries no meaning in CSS or JSX, so
 *  dropping it weakens nothing and makes the whole file work on both checkouts.
 *  The CRLF gate is what caught this; it is not a theoretical risk. */
const code = (text) =>
  text
    .replace(/\r\n/g, "\n")
    .replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, "")
    .replace(/^[ \t]*\/\/.*$/gm, "");

const rules = code(css);
const appCode = code(app);
const headerCode = code(header);
const contactCode = code(contact);

describe("round 82 (S1) — the mark's mixed viewport units are deliberate, and stay", () => {
  /* INVESTIGATED, NOT A DEFECT. `vh` and `svh` are BOTH static units: `vh` is
     the large viewport and `svh` the small one, and neither changes while
     Safari's toolbar slides — only `dvh`, and `50%` of a fixed box, do. So the
     mixture cannot drift during chrome expansion or collapse, which was the
     suspected failure.

     The size is 30vh (the large viewport) while the anchor is 50svh (the small
     one), so on a viewport short enough for the clamp to be active the mark is
     proportionally larger than the visible area alone would suggest. That is
     the design size, and it cannot collide with anything: the hero's clearance
     is computed from the IDENTICAL expression, and the flight reads the box the
     browser actually drew rather than recomputing it. Changing `30vh` to `30svh`
     would shrink the mark on every short viewport — a design change with no
     defect to justify it — and would desynchronise it from that clearance. */
  it("anchors the mark on the small viewport and sizes it with the design clamp", () => {
    const logoRule = rules.slice(rules.indexOf(".app-logo {"), rules.indexOf(".logo-slot {"));
    expect(logoRule).toContain("top: 50svh;");
    expect(logoRule).toContain("height: clamp(88px, 30vh, 220px);");
    expect(logoRule).toContain("position: fixed;");
    // the anchor is a transform, so the flight only ever adds an offset to it
    expect(logoRule).toContain("transform: translate(-50%, -50%);");
  });

  it("keeps the hero's clearance on the identical expression, so the two cannot disagree", () => {
    const spacer = rules.slice(rules.indexOf(".hero::after {"), rules.indexOf(".hero::before {"));
    // the fallback first, then the svh line — the minifier drops a repeated
    // declaration it believes the targets do not need, so it must be two rules
    expect(spacer).toContain(
      "min-height: calc(50vh - var(--header-h, 80px) + clamp(88px, 30vh, 220px) / 2 + 28px);"
    );
    expect(spacer).toContain(
      "min-height: calc(50svh - var(--header-h, 80px) + clamp(88px, 30vh, 220px) / 2 + 28px);"
    );
  });

  it("still gives engines without svh the old anchor", () => {
    expect(rules).toContain("@supports not (top: 1svh) {");
  });

  it("never recomputes the mark from a viewport NUMBER — the box is read back", () => {
    // This is what makes the mixed units safe: whatever the stylesheet resolved,
    // the flight leaves from exactly that. logo.test.js pins the same contract;
    // it is restated here because S1's verdict depends on it.
    expect(appCode).toContain("restGeometry(logo.getBoundingClientRect())");
    expect(logo).toContain("export function restGeometry(rect)");
    const effect = appCode.slice(appCode.indexOf("const logo = logoRef.current;"));
    expect(effect).not.toMatch(/logoLayout\(/);
  });
});

describe("round 82 (S2) — a .reveal that mounts late is no longer invisible forever", () => {
  /* CONFIRMED AND FIXED. The reveal scan ran once, in a layout effect, so it
     only ever saw a view's first render. An element that arrived later kept
     `opacity: 0` — invisible content, not a missing animation — until the
     visitor changed tab or language. The concrete trigger is dated:
     NextProgram returns null until nextEvent() finds a date, it is seeded from
     the curated list whose last entry is 2026-12-18, and the stored events
     resolve afterwards. From the day after that date the homepage's feature
     card mounts after the scan had run. */
  it("watches the document for elements that arrive after the first scan", () => {
    expect(appCode).toContain("new MutationObserver(");
    expect(appCode).toContain("mo.observe(document.body, { childList: true, subtree: true });");
  });

  it("watches childList ONLY — the logo flight writes a transform every frame", () => {
    // Round 51 removed per-frame document-wide invalidation; an observer that
    // watched attributes would put it straight back.
    const observeCall = appCode.slice(appCode.indexOf("mo.observe(document.body"));
    expect(observeCall).toContain("childList: true");
    expect(observeCall.slice(0, 80)).not.toContain("attributes");
    expect(observeCall.slice(0, 80)).not.toContain("characterData");
  });

  it("hydrates a late element exactly like one present at mount", () => {
    // One definition of "hydrate", used by both the initial scan and the
    // observer, so the two paths cannot drift.
    expect(appCode).toContain("const hydrate = (el) => {");
    expect(appCode).toMatch(/document\.querySelectorAll\("\.reveal:not\(\.in\)"\)\.forEach\(hydrate\)/);
    expect(appCode).toMatch(/node\.querySelectorAll\("\.reveal:not\(\.in\)"\)\.forEach\(hydrate\)/);
    expect(appCode).toContain('node.matches(".reveal:not(.in)")');
  });

  it("keeps the observer's own trigger, and shows everything where there is no observer", () => {
    expect(appCode).toContain('{ rootMargin: "0px 0px -6% 0px", threshold: 0.06 }');
    expect(appCode).toContain('el.classList.add("in")');
    // Without an IntersectionObserver the stylesheet cannot help — only reduced
    // motion force-shows .reveal — so showing it at once is the only safe answer.
    expect(appCode).toContain('const canObserve = "IntersectionObserver" in window;');
  });

  it("disconnects BOTH observers, and still short-circuits on reduced motion", () => {
    expect(appCode).toContain("if (io) io.disconnect();");
    expect(appCode).toContain("if (mo) mo.disconnect();");
    expect(appCode).toContain('window.matchMedia("(prefers-reduced-motion: reduce)")');
  });

  it("still reveals on every view change, not only the first", () => {
    // The effect's dependencies are the view and the language; the observer
    // covers everything that arrives in between.
    const effect = appCode.slice(appCode.indexOf("const canObserve"));
    expect(effect.slice(0, effect.indexOf("}, [tab, lang]);")).length).toBeGreaterThan(0);
    expect(appCode).toContain("}, [tab, lang]);");
  });
});

describe("round 82 (S4) — responsive source switching cannot leave a stale measurement", () => {
  /* INVESTIGATED, NOT A DEFECT. Three facts close it. The <picture> has ONE
     <source>, gated on `type` and not on `media`, so which source is used never
     changes at runtime. `sizes` is the constant "220px", so the candidate
     chosen from each srcSet does not change with the viewport either. And every
     candidate is the same artwork in the same frame, so the intrinsic aspect
     ratio is identical whichever one is picked — the rendered box cannot change,
     which means there is no measurement to go stale. */
  it("selects by format only, at a constant size", () => {
    const picture = app.slice(app.indexOf("<picture>"), app.indexOf("</picture>"));
    expect(picture).toContain('type="image/webp"');
    expect(picture).not.toContain("media=");
    expect(picture.match(/sizes="220px"/g)).toHaveLength(2);
    expect(picture).toContain("width={220}");
    expect(picture).toContain("height={220}");
  });

  it("re-reads the intrinsic size on every measure, so a future change is picked up", () => {
    // The defence that already exists: measure() takes the aspect from the image
    // as it is NOW, not from a number captured once.
    expect(appCode).toContain("geom.aspect = logo.naturalWidth / logo.naturalHeight;");
    expect(appCode).toContain('if (logo.complete) measure();');
    expect(appCode).toContain('else logo.addEventListener("load", measure);');
  });

  it("re-measures on the events that could really move the box, with no arbitrary timer", () => {
    expect(appCode).toContain('window.addEventListener("resize", measureSoon);');
    expect(appCode).toContain("ro = new ResizeObserver(() => measureSoon());");
    expect(appCode).toContain("document.fonts.ready.then(measureSoon)");
    expect(appCode).toContain("resyncLogo.current = measure;");
  });
});

describe("round 82 (S5) — the shimmer is composited, and reduced motion stops all of it", () => {
  /* PARTLY FIXED, AND THE PART THAT WAS NOT IS A BROWSER RULE.
     `background-position` is paint-only, so an infinite 1.4s animation on it
     repainted its box every frame on the CPU — in groups of six per shelf and
     three per fanned stack, exactly while the visitor is at the top of the
     homepage and the logo flight is running. Those three sites now move a
     pseudo-element instead, which the compositor handles.

     `.gallery-card img.ph` keeps background-position: an <img> is a replaced
     element and renders no ::before or ::after in any browser, so giving it a
     layer would mean adding a DOM node, which this round's charter rules out as
     unnecessary. Its shimmer is the shortest-lived of the four and it was
     already covered by reduced motion.

     The accessibility half was a straight defect: three of the four sites were
     MISSING from the prefers-reduced-motion block, so they animated forever for
     a visitor who had asked the system not to move things. */
  it("moves the sweep onto a transform, with the same travel", () => {
    expect(rules).toContain("@keyframes shimmerSlide {");
    const slide = rules.slice(rules.indexOf("@keyframes shimmerSlide {"));
    expect(slide.slice(0, 120)).toContain("transform: translateX(-100%)");
    expect(slide.slice(0, 120)).toContain("transform: translateX(100%)");
    // 200% wide, so translateX(+-100%) is +-2w — the same travel that
    // background-position 200% -> -200% produced with background-size 200%.
    expect(rules).toContain("animation: shimmerSlide 1.4s linear infinite;");
  });

  it("keeps the same gradient on each site, and the same timing", () => {
    expect(rules).toContain(
      "linear-gradient(90deg, var(--panel-light) 25%, var(--field) 50%, var(--panel-light) 75%)"
    );
    expect(rules).toContain(
      "linear-gradient(90deg, var(--panel-light) 25%, var(--panel) 50%, var(--panel-light) 75%)"
    );
    // the old keyframe stays: the gallery placeholder still uses it
    expect(rules).toContain("@keyframes shimmer {");
    expect(rules).toContain("animation: shimmer 1.4s linear infinite;");
  });

  it("clips the layer without taking the skeleton out of the fan", () => {
    // `.stack-photo` is position:absolute; a position:relative on the skeleton
    // would remove it from the fan and break the stack.
    // One rule only: the ::after that shares this selector lives further down
    // the file, past the shelf skeletons, and slicing to it would swallow their
    // legitimate `position: relative`.
    const at = rules.indexOf(".stack-skeleton {");
    const skeleton = rules.slice(at, rules.indexOf("}", at) + 1);
    expect(skeleton).toBe(".stack-skeleton { overflow: hidden; }");
    expect(skeleton).not.toContain("position: relative");
    expect(rules).toContain(".stack-photo {\n  position: absolute;");
    // the two shelf placeholders are ordinary boxes, so they do need it
    const thumb = rules.slice(rules.indexOf(".skeleton-thumb {"), rules.indexOf(".skeleton-line {"));
    expect(thumb).toContain("position: relative;");
    expect(thumb).toContain("overflow: hidden;");
  });

  it("stops every one of the four sites under reduced motion", () => {
    const reduced = rules.slice(rules.lastIndexOf("@media (prefers-reduced-motion: reduce) {"));
    expect(reduced).toContain(".gallery-card img.ph { animation: none !important; }");
    expect(reduced).toContain(".stack-skeleton::after,");
    expect(reduced).toContain(".skeleton-thumb::after,");
    expect(reduced).toContain(".skeleton-line::after");
    expect(reduced).toContain("animation: none !important; transform: none !important; }");
  });
});

describe("round 82 (S6) — the open drawer holds the page still on iOS, and gives back the scroll", () => {
  /* CONFIRMED AND FIXED, IN TWO HALVES.
     `overflow: hidden` does not hold an iOS Safari page still: touch scrolling
     there is driven by the viewport, so the document still pans under a finger
     — the page sliding around behind the open menu. `touch-action` removes the
     gesture rather than the scrollbar.
     Separately, nothing put the scroll position back. Making the document
     unscrollable is exactly the change that makes an engine clamp an offset it
     can no longer represent, so the page behind the menu could come back at the
     top. It is restored in the SAME effect that owns the class, so there is
     still one mechanism, and only when it was actually lost.

     CHARTER B (B7) CHANGED THE MECHANISM, NOT THE FINDING. The finding above
     stands: `overflow: hidden` alone does not hold an iOS page still. What
     round 82 did about it — `html.drawer-open { touch-action: none }` — is
     reversed below, because it removed every touch gesture on the document and
     took pinch-zoom with it. The lock now lives in Header.jsx as a non-passive
     touchmove listener that exempts multi-touch, and the tests that follow
     assert both halves: the root lock is gone, and something real replaced it.
     The scroll-offset behaviour was left exactly alone. */
  it("leaves the pinned body rule exactly as round 51 wrote it", () => {
    expect(css).toContain("html.drawer-open body { overflow: hidden; }");
    expect(css).toContain("html.drawer-open .app-logo { opacity: 0; }");
    expect(rules).not.toContain(":has(");
  });

  /* REVERSED BY CHARTER B (B7), and the reversal is the point of the batch.
     This assertion pinned the defect: it required a rule that removes EVERY
     touch gesture on the document, pinch-zoom included, for as long as the menu
     is open. Round 82 wrote it knowingly and recorded the cost in the
     stylesheet; B7 is the batch that pays the cost back. */
  it("no longer locks the root gesture, so pinch-zoom survives the open menu", () => {
    expect(rules).not.toContain("html.drawer-open { touch-action: none; }");
    // And nothing else on the root may disable zooming by another name: a
    // pan-only value forbids pinch just as `none` does.
    const rootRules = rules
      .split("}")
      .filter((rule) => /(^|[\s,])html\.drawer-open(\s|$|,)/.test(rule));
    expect(rootRules.length).toBeGreaterThan(0);
    for (const rule of rootRules) {
      expect(rule.trim(), rule.trim()).not.toMatch(/touch-action\s*:/);
    }
  });

  it("keeps the viewport permissive, with no zoom restriction anywhere", () => {
    // The brief for this batch forbids fixing a gesture problem with a viewport
    // one. Both of these are how sites disable pinch-zoom in practice.
    expect(html).toContain('name="viewport"');
    expect(html).not.toMatch(/user-scalable\s*=\s*no/);
    expect(html).not.toMatch(/maximum-scale\s*=/);
  });

  it("locks the background in JavaScript instead, and non-passively", () => {
    // `passive: false` is the load-bearing part: browsers install
    // document-level touch listeners as passive by default, and a passive
    // listener's preventDefault is ignored, so without it the lock would read
    // as implemented and do nothing on a phone.
    expect(headerCode).toContain(
      'document.addEventListener("touchmove", onTouchMove, { passive: false });'
    );
    expect(headerCode).toContain(
      'return () => document.removeEventListener("touchmove", onTouchMove);'
    );
  });

  it("lets a pinch through, and keeps the drawer's own scroll", () => {
    // Two fingers down is a pinch, never a pan: this is the exemption the whole
    // batch exists for.
    expect(headerCode).toContain("if (event.touches && event.touches.length > 1) return;");
    // A touch that began inside the drawer is the drawer scrolling itself.
    expect(headerCode).toContain("if (drawerRef.current?.contains(event.target)) return;");
    // The bell panel is a second modal that can be open at the same time; the
    // lock stands down for it rather than making it unscrollable.
    expect(headerCode).toContain("if (!menuOpen || bellOpen) return undefined;");
  });

  it("keeps the drawer itself scrollable on a short viewport", () => {
    const drawer = rules.slice(rules.indexOf(".nav-drawer {"), rules.indexOf(".nav-drawer-tabs {"));
    /* Charter B (B7): `pan-y` alone forbids a pinch inside the drawer, and once
       the root lock is gone this is the only touch-action left that could. The
       added `pinch-zoom` keeps the vertical-only pan and allows the zoom; an
       engine that does not understand the value drops the whole declaration and
       falls back to `auto`, which allows both — so it can degrade to looser
       panning but never to a lock. */
    expect(drawer).toContain("touch-action: pan-y pinch-zoom;");
    expect(drawer).not.toContain("touch-action: pan-y;");
    expect(drawer).toContain("max-height: calc(100dvh");
    expect(drawer).toContain("overflow-y: auto;");
    expect(drawer).toContain("overscroll-behavior: contain;");
  });

  it("takes the scroll offset at open and puts it back at close", () => {
    expect(headerCode).toContain("const openedAtScroll = window.scrollY || 0;");
    expect(headerCode).toContain("if ((window.scrollY || 0) === openedAtScroll) return;");
  });

  it("restores INSTANTLY — html has scroll-behavior: smooth", () => {
    // Without `behavior: "instant"` the restore would glide the page back, which
    // is the jump this exists to prevent.
    expect(rules).toContain("html { scroll-behavior: smooth;");
    expect(headerCode).toContain('behavior: "instant"');
    // and an engine whose ScrollBehavior enum predates "instant" gets a fallback
    // rather than an exception thrown out of a cleanup
    expect(headerCode).toContain("window.scrollTo(0, openedAtScroll);");
  });

  it("still owns the drawer's class in one effect, with the cleanup on unmount", () => {
    expect(headerCode).toContain('root.classList.toggle("drawer-open", menuOpen);');
    expect(headerCode).toContain('if (!menuOpen) return () => root.classList.remove("drawer-open");');
    expect(headerCode.match(/root\.classList\.remove\("drawer-open"\)/g)).toHaveLength(2);
  });
});

describe("round 82 — the contact form's empty-message case belongs to the site", () => {
  /* CONFIRMED AND FIXED, MORE NARROWLY THAN PROPOSED. Native constraint
     validation runs BEFORE the submit handler, so with `required` on the
     textarea a completely empty message was answered by the browser's own
     English bubble and the site's bilingual line, its aria-invalid and its
     focus-move never happened — for the most common mistake of all.

     The proposed `noValidate` on the <form> was rejected: it would also switch
     off the native format check on `type="email"`, and formGuard.js validates
     no email format, so a malformed address would have reached the committee's
     inbox. Removing the one attribute hands the empty case to the site's own
     validation and gives up nothing else. */
  it("no longer lets the browser pre-empt the site's own validation", () => {
    const textarea = contactCode.slice(
      contactCode.indexOf("<textarea"),
      contactCode.indexOf("/>", contactCode.indexOf("<textarea"))
    );
    expect(textarea).not.toMatch(/^\s*required\s*$/m);
    expect(textarea).not.toContain(" required\n");
    // ...and the form as a whole still validates the email natively
    expect(contactCode).not.toContain("noValidate");
    expect(contactCode).toContain('type="email"');
  });

  it("still tells a screen reader the field is required", () => {
    expect(contactCode).toContain('aria-required="true"');
  });

  it("still rejects blank AND whitespace-only, under the field, wired to it", () => {
    expect(contactCode).toContain('requiredErrors({ message }, ["message"])');
    expect(contactCode).toContain('aria-invalid={msgErr ? true : undefined}');
    expect(contactCode).toContain('aria-describedby={msgErr ? "ct-message-err" : undefined}');
    expect(contactCode).toContain('document.getElementById("ct-message")');
  });

  it("leaves both spam guards in front of every submission", () => {
    expect(contactCode).toContain("botFilled({ company })");
    expect(contactCode).toContain("tooFast(openedAt.current)");
    const guard = read("../src/utils/formGuard.js");
    expect(guard).toContain("export const GUARD_MIN_MS = 3000;");
  });
});

describe("round 82 — the unguarded matchMedia calls in Header are reviewed and stay", () => {
  /* INVESTIGATED, NOT JUSTIFIED. Every browser that can render this site has
     matchMedia: it has been universal since 2012, and the stylesheet already
     requires `svh` (Safari 15.4+, Chrome 108+). Guarding Header would protect
     an environment that cannot load the page anyway.

     The decisive evidence is index.html: the pre-paint theme script calls
     window.matchMedia unguarded, inside a try/catch that falls back to dark. It
     runs before any component, and its bytes are pinned by a CSP hash, so it
     cannot change without its own justification. A guard added only in Header
     would therefore not make the app work anywhere it does not already.

     The existing guards in App.jsx and utils/push.js are left as they are —
     this is an inconsistency in style, not a defect in behaviour, and the
     charter for this round is explicit that speculative changes are out. */
  it("still tracks the OS preference and the desktop breakpoint live", () => {
    expect(headerCode).toContain('window.matchMedia("(prefers-color-scheme: light)")');
    expect(headerCode).toContain('window.matchMedia("(min-width: 768px)")');
    expect(headerCode).toContain('mq.addEventListener("change", onChange)');
  });

  it("still pins a chosen theme against the OS preference", () => {
    expect(headerCode).toContain('if (window.localStorage.getItem("omkar_theme")) return;');
  });

  it("the pre-paint script that runs first is the unguarded one, and stays that way", () => {
    // Round 79 pins index.html's inline scripts by CSP hash: editing this would
    // fail CI on the hash alone. Recorded here so the next reader knows the
    // review reached the top of the document and stopped for a reason.
    expect(html).toContain('window.matchMedia("(prefers-color-scheme: light)").matches');
    expect(html).toContain('document.documentElement.setAttribute("data-theme", "dark");');
  });
});
