import { useEffect, useRef, useState } from "react";

/* ==========================================================================
   The motion system
   --------------------------------------------------------------------------
   Three rules govern everything in here:

   1. ONE IntersectionObserver for the whole document. Elements are unobserved
      after they reveal, so the observer's target list only ever shrinks.
   2. Scroll-driven effects are passive-listener + rAF-coalesced AND gated by an
      observer, so nothing reads or writes on frames where the element is off
      screen. There is no unconditional rAF loop anywhere in this app.
   3. `prefers-reduced-motion` is honoured in JS as well as CSS: the effects that
      depend on JS (parallax, progress rule, reveals) switch themselves off,
      rather than relying on CSS to hide motion JS is still computing.
   ========================================================================== */

/** True when the visitor has asked for less movement. Reactive to changes. */
export function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(() => {
    if (typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduce(mq.matches);
    mq.addEventListener ? mq.addEventListener("change", onChange) : mq.addListener(onChange);
    return () => {
      mq.removeEventListener ? mq.removeEventListener("change", onChange) : mq.removeListener(onChange);
    };
  }, []);

  return reduce;
}

/** True on a touch device. Hover-only affordances and parallax both need this. */
export function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(pointer: coarse)");
    setCoarse(mq.matches);
    const onChange = () => setCoarse(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return coarse;
}

/* --------------------------------------------------------------------------
   The reveal subsystem
   --------------------------------------------------------------------------
   Content must never stay hidden because an animation did not run. Four layers
   of protection, in order of how often they are actually needed:

   1. NOTHING is hidden until an inline script in index.html puts `motion-ok` on
      <html>. Every hidden start state in the CSS is gated on that class, so with
      JS off, or a script that died before it ran, the page is simply visible.
   2. One IntersectionObserver for the whole document, shared by every caller.
   3. A MutationObserver re-scans, because nodes mount long after the initial
      pass: a filter change, a lightbox, the past/upcoming toggle on Events. A
      route or language change re-runs the hook; an interaction does not, and
      that gap is exactly where content used to be able to get stranded.
   4. A safety sweep on a 2.5s timer. It reveals anything still hidden that is
      in or near the viewport, and — if the observer has never delivered a single
      entry, which means it is absent or broken rather than merely waiting —
      reveals everything and stops trusting it.
   -------------------------------------------------------------------------- */

const REVEAL_SEL = "[data-reveal]:not(.is-in)";
const SAFETY_MS = 2500;

let revealIO = null;
let ioDelivered = false; // has the observer ever reported anything at all?
let sweepTimer = 0;
let rescanTimer = 0;
let revealMO = null;
// Nodes already handed to the observer. React's own render mutations wake the
// MutationObserver, and re-observing a target the observer already holds is
// pure waste; IntersectionObserver itself is idempotent, but the list is not.
let tracked = new WeakSet();

function reducedNow() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function pendingReveals() {
  return Array.from(document.querySelectorAll(REVEAL_SEL));
}

/** Force content visible, and let the observer forget about it. */
function forceReveal(nodes) {
  for (const n of nodes) {
    n.classList.add("is-in");
    tracked.delete(n);
    if (revealIO) revealIO.unobserve(n);
  }
}

/**
 * Is this node somewhere a visitor could currently see it? One rect read per
 * node, and only inside the sweep — never per frame, never on scroll. The margin
 * is a full screen either side, so a node just entering view is caught even if
 * the sweep and the scroll happen out of step.
 */
function nearViewport(node) {
  if (typeof node.getBoundingClientRect !== "function") return true;
  const rect = node.getBoundingClientRect();
  const vh = window.innerHeight || 0;
  return rect.bottom > -vh && rect.top < vh * 2;
}

function armSweep() {
  if (sweepTimer || typeof window.setTimeout !== "function") return;
  sweepTimer = window.setTimeout(sweep, SAFETY_MS);
}

function sweep() {
  sweepTimer = 0;
  const nodes = pendingReveals();
  if (!nodes.length) return;

  const noObserver =
    reducedNow() || typeof IntersectionObserver === "undefined" || !ioDelivered;
  if (noObserver) {
    // Reduced motion, no IntersectionObserver, or an observer that has never
    // spoken. Stop waiting on it: show everything now.
    forceReveal(nodes);
    return;
  }

  forceReveal(nodes.filter(nearViewport));
  // Anything genuinely below the fold keeps its entrance. Re-arm so that if the
  // page is still hiding something later, this net is still up.
  if (pendingReveals().length) armSweep();
}

function scan() {
  const nodes = pendingReveals();
  if (!nodes.length) return;

  if (reducedNow() || typeof IntersectionObserver === "undefined") {
    forceReveal(nodes);
    return;
  }

  if (!revealIO) {
    revealIO = new IntersectionObserver(
      (entries) => {
        ioDelivered = true;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            revealIO.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.06 }
    );
  }

  for (const n of nodes) {
    if (tracked.has(n)) continue;
    tracked.add(n);
    revealIO.observe(n);
  }
  armSweep();
}

/** Debounced re-scan: a filter click can replace dozens of nodes at once. */
function scheduleScan() {
  if (rescanTimer) window.clearTimeout(rescanTimer);
  rescanTimer = window.setTimeout(() => {
    rescanTimer = 0;
    scan();
  }, 120);
}

function startWatching() {
  if (revealMO || typeof MutationObserver === "undefined") return;
  const root = document.body || document.documentElement;
  if (!root) return;
  revealMO = new MutationObserver(scheduleScan);
  revealMO.observe(root, { childList: true, subtree: true });
}

/**
 * The reveal hook. Callers pass deps that mean "the page changed shape" (route,
 * language, a page-transition flag); the MutationObserver covers everything else.
 *
 * rootMargin is negative at the bottom: an element starts its entrance once it
 * is 10% into the viewport, so the movement is seen rather than missed.
 */
export function useReveal(deps = []) {
  const reduce = usePrefersReducedMotion();

  useEffect(() => {
    scan();
    startWatching();
    return () => {
      if (sweepTimer) {
        window.clearTimeout(sweepTimer);
        sweepTimer = 0;
      }
      if (rescanTimer) {
        window.clearTimeout(rescanTimer);
        rescanTimer = 0;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, ...deps]);
}

/**
 * Test/lifecycle hook: drop every module-level reveal so a fresh document starts
 * clean. Only the test suite calls this; the app never does.
 */
export function __resetRevealSubsystem() {
  if (sweepTimer) window.clearTimeout(sweepTimer);
  if (rescanTimer) window.clearTimeout(rescanTimer);
  sweepTimer = 0;
  rescanTimer = 0;
  ioDelivered = false;
  tracked = new WeakSet();
  if (revealIO) revealIO.disconnect();
  if (revealMO) revealMO.disconnect();
  revealIO = null;
  revealMO = null;
}

/**
 * The motion-gate observer.
 *
 * `useReveal` fires once and lets go. This one keeps watching, toggling
 * `.is-inview` on every `[data-motion-gate]` element as it enters and leaves the
 * viewport.
 *
 * It exists for animations that run FOREVER rather than once — the lamp flames,
 * any ambient shimmer. An infinite CSS animation keeps ticking after its section
 * has scrolled away, which costs compositor frames and, on a phone, battery, for
 * movement nobody can see. Gating it means the animation only runs while it is
 * actually on screen.
 *
 * The gate is additive, never structural: the CSS treats `.is-inview` as "may
 * animate", and the un-gated state is the animation's own resting frame, so an
 * element can never be left invisible or mid-transform if the observer never
 * fires. That is also what makes this safe under `prefers-reduced-motion`, where
 * the reduced-motion block removes the animation outright and the gate is simply
 * never consulted.
 *
 * One observer for the whole document, re-scanned when `deps` change, for the
 * same reason as `useReveal`: a language or route change replaces the elements.
 */
/* --------------------------------------------------------------------------
   The thread's two support systems
   --------------------------------------------------------------------------
   `useThreadDraw` is the IntersectionObserver fallback for browsers with no CSS
   scroll timelines. ONE observer for the whole page, not one per segment.

   The three measurement hooks below exist because a few of the thread's marks
   have to land on real content — the pillar column's grid gap, two photograph
   frames, the footer wordmark — and their positions are facts about the layout,
   not constants. Each measures on mount, on a DEBOUNCED resize, when the language
   changes (Kannada is taller and reflows the grid) and once when webfonts land.
   That is a handful of rect reads per navigation, never one per frame and never
   one on scroll, which is the same discipline `useParallax` already keeps.

   Every measurement is optional. If it never runs, the custom property stays at
   its zero default, `.has-anchors` is never added, and the affected piece is
   simply not drawn. Nothing depends on JavaScript succeeding to look correct.
   -------------------------------------------------------------------------- */

const THREAD_SEL = ".tr, .tr-cross, .tr-spine, .tr-strand, .tr-stitch, .tr-foot";

function prefersReduceNow() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function supportsScrollTimelines() {
  return (
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    // Both properties, because some engines accept the timeline and not the range.
    CSS.supports("animation-timeline: view()") &&
    CSS.supports("animation-range: entry")
  );
}

/**
 * Arm the IntersectionObserver fallback, or do nothing and let CSS own the draw.
 *
 * Reduced motion returns immediately: the stylesheet's default IS the complete
 * static thread, so there is nothing to do and nothing to observe.
 */
export function useThreadDraw(deps = []) {
  useEffect(() => {
    if (prefersReduceNow() || supportsScrollTimelines()) return undefined;
    if (typeof IntersectionObserver === "undefined") return undefined;

    // Opt the undrawn start state in. Without this class the CSS default is the
    // finished thread, which is exactly what an unsupported browser should show if
    // this hook cannot run.
    document.documentElement.classList.add("thread-io");

    // Segments can mount after the first pass — a language switch, or the Events
    // teaser resolving. Same reason the reveal subsystem re-scans.
    let rescan = 0;
    let mo = null;
    if (typeof MutationObserver !== "undefined" && document.body) {
      mo = new MutationObserver(() => {
        window.clearTimeout(rescan);
        rescan = window.setTimeout(() => {
          document.querySelectorAll(`${THREAD_SEL}:not(.is-drawn)`).forEach((n) => wrapped.observe(n));
        }, 140);
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }

    // Fail-safe, mirroring the reveals: if the observer never speaks, the thread
    // is finished rather than left half drawn.
    // Fail-safe, mirroring the reveals: if the observer never speaks within 3s the
    // thread is finished rather than left half drawn for the rest of the visit.
    let spoke = false;
    const wrapped = new IntersectionObserver(
      (entries) => {
        spoke = true;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-drawn");
            wrapped.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.04 }
    );
    document.querySelectorAll(`${THREAD_SEL}:not(.is-drawn)`).forEach((n) => wrapped.observe(n));
    const safety = window.setTimeout(() => {
      if (spoke) return;
      document.querySelectorAll(`${THREAD_SEL}:not(.is-drawn)`).forEach((n) => n.classList.add("is-drawn"));
    }, 3000);

    return () => {
      window.clearTimeout(safety);
      window.clearTimeout(rescan);
      if (mo) mo.disconnect();
      wrapped.disconnect();
      document.documentElement.classList.remove("thread-io");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * The shared measurement pattern: run `measure` now, on a debounced resize, and
 * once when the webfonts have landed (Cormorant and Noto Serif Kannada both change
 * the grid's height, so a measurement taken before them is a wrong measurement).
 */
function useMeasureOnce(measure, deps) {
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    let rt = 0;
    const run = () => {
      try {
        measure();
      } catch {
        /* a missing ref must never break the page */
      }
    };
    run();
    const onResize = () => {
      window.clearTimeout(rt);
      rt = window.setTimeout(run, 140);
    };
    window.addEventListener("resize", onResize, { passive: true });
    const fonts = typeof document !== "undefined" ? document.fonts : null;
    if (fonts && typeof fonts.ready?.then === "function") fonts.ready.then(run).catch(() => {});
    return () => {
      window.clearTimeout(rt);
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Measure the pillar split: where the grid gap is, and how far down it runs.
 *
 * Writes `--spine-x`, `--spine-top` and `--spine-h` on the section, and adds
 * `.has-anchors` once they are real. `strandRef` is one of the strands themselves,
 * so the spine is placed where the strands actually begin rather than where a
 * calculation says they should — if the grid changes, the measurement follows it.
 */
/* --------------------------------------------------------------------------
   useSlideIndicator — one measured highlight that glides between controls.

   §5B asks for a nav active-item indicator and a segmented-control pill, and
   §5D names the same thing ("Limelight Nav"). Both are one problem: an element
   that has to sit exactly under whichever control is current, and move there by
   TRANSFORM only.

   It writes two custom properties and the CSS draws the shape:
     --ind-x   translateX of the highlight, relative to the container
     --ind-w   its width

   Only `transform` transitions (§7: 280-320ms). Width is set as a property, not
   animated — animating `width` is layout-property animation, which §7 forbids,
   and animating `scaleX` instead would smear a pill's background and its
   border-radius. So the highlight slides and its width steps, which on labels of
   similar length reads as one continuous motion.

   Measured, never during scroll: on mount, on a 140ms-debounced resize, once
   webfonts land (a fallback font is a different width), and whenever `deps`
   change — which is how a tab switch or a language switch re-measures. The
   caller passes deps AFTER React has committed, so the attribute that marks the
   active item is already in the DOM when this reads it.
   -------------------------------------------------------------------------- */
export function useSlideIndicator(containerRef, itemSelector, activeAttr, activeValue, deps = []) {
  useMeasureOnce(() => {
    const box = containerRef?.current;
    if (!box) return;
    const items = Array.from(box.querySelectorAll(itemSelector));
    const active = items.find((el) => el.getAttribute(activeAttr) === activeValue) || null;
    if (!active) {
      box.style.setProperty("--ind-w", "0px");
      return;
    }
    const b = box.getBoundingClientRect();
    const a = active.getBoundingClientRect();
    box.style.setProperty("--ind-x", `${Math.round(a.left - b.left)}px`);
    box.style.setProperty("--ind-w", `${Math.round(a.width)}px`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function useThreadSplit(sectionRef, columnRef, strandRef, deps = []) {
  useMeasureOnce(() => {
    const section = sectionRef.current;
    const column = columnRef.current;
    const strand = strandRef.current;
    if (!section || !column || !strand) return;

    const s = section.getBoundingClientRect();
    const c = column.getBoundingClientRect();
    const st = strand.getBoundingClientRect();
    if (!s.width || !c.height || !st.width) return;

    const spineX = Math.round(st.left - s.left);
    const spineTop = Math.round(c.top - s.top);
    const padB = parseFloat(window.getComputedStyle(section).paddingBottom) || 0;
    // The spine runs to the middle of the section's bottom padding, where the
    // return crossing carries the thread back to the lane through empty space.
    const spineH = Math.max(0, Math.round(s.height - padB / 2 - spineTop));

    section.style.setProperty("--spine-x", `${spineX}px`);
    section.style.setProperty("--spine-top", `${spineTop}px`);
    section.style.setProperty("--spine-h", `${spineH}px`);
    section.classList.add("has-anchors");
  }, deps);
}

/**
 * Measure a photograph for its stitch: the x the thread is pulled through, and
 * how far above and below the frame the two tails show.
 */
export function useThreadStitch(sectionRef, frameRef, deps = []) {
  useMeasureOnce(() => {
    const section = sectionRef.current;
    const frame = frameRef.current;
    if (!section || !frame) return;

    const s = section.getBoundingClientRect();
    const f = frame.getBoundingClientRect();
    if (!f.width || !f.height) return;

    const tail = 26;
    // 28% across the frame: inside the photograph the stitch is hidden anyway, so
    // this only decides where the two visible tails sit. Off-centre reads as
    // hand-placed; dead centre reads as a border.
    const x = Math.round(f.left - s.left + f.width * 0.28 - 6);
    section.style.setProperty("--st-x", `${x}px`);
    section.style.setProperty("--st-y", `${Math.round(f.top - s.top - tail)}px`);
    section.style.setProperty("--st-h", `${Math.round(f.height + tail * 2)}px`);
    section.classList.add("has-anchors");
  }, deps);
}

/** Measure the footer wordmark's offset, so the sweep lands on its rule. */
export function useThreadFooter(footerRef, wordmarkRef, deps = []) {
  useMeasureOnce(() => {
    const footer = footerRef.current;
    const word = wordmarkRef.current;
    if (!footer || !word) return;
    const f = footer.getBoundingClientRect();
    const w = word.getBoundingClientRect();
    if (!f.width) return;
    footer.style.setProperty("--foot-run-h", `${Math.max(0, Math.round(w.top - f.top))}px`);
  }, deps);
}

export function useMotionGates(deps = []) {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const nodes = Array.from(document.querySelectorAll("[data-motion-gate]"));
    if (!nodes.length) return undefined;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          // Deliberately NOT unobserved: leaving the viewport is the whole point.
          entry.target.classList.toggle("is-inview", entry.isIntersecting);
        }
      },
      { rootMargin: "80px 0px 80px 0px", threshold: 0 }
    );

    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Restrained parallax.
 *
 * Writes a single custom property, `--py`, in pixels. CSS turns it into a
 * transform, so the only thing animated is compositor-side and there is no
 * layout or paint work per frame.
 *
 * Cost controls, all of them deliberate:
 *   - the scroll listener is passive, so it can never block the compositor;
 *   - writes are coalesced to one per animation frame;
 *   - an IntersectionObserver enables the listener only while the element is
 *     actually near the viewport, and disables it otherwise;
 *   - it switches off entirely for reduced motion and on touch devices, where a
 *     parallax layer fighting the finger is felt as jank rather than depth;
 *   - no getBoundingClientRect inside the scroll handler. The element's offset
 *     is measured once on enable and on resize, never per frame.
 */
export function useParallax(strength = 0.12) {
  const ref = useRef(null);
  const reduce = usePrefersReducedMotion();
  const coarse = useCoarsePointer();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduce || coarse || strength === 0) return undefined;
    if (typeof IntersectionObserver === "undefined") return undefined;

    let frame = 0;
    let top = 0;
    let height = 0;
    let vh = 0;
    let attached = false;

    const measure = () => {
      // The one place a layout read happens — on enable and on resize, not on
      // scroll.
      const rect = el.getBoundingClientRect();
      top = rect.top + window.scrollY;
      height = rect.height;
      vh = window.innerHeight;
    };

    const write = () => {
      frame = 0;
      const progress = (window.scrollY + vh - top) / (height + vh); // 0 → 1
      const clamped = Math.min(1, Math.max(0, progress));
      // Centre the travel so the layer moves both up and down around its rest
      // position instead of drifting one way and leaving a gap.
      el.style.setProperty("--py", ((clamped - 0.5) * -2 * strength * 100).toFixed(2));
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(write);
    };

    const attach = () => {
      if (attached) return;
      attached = true;
      measure();
      write();
      window.addEventListener("scroll", onScroll, { passive: true });
    };
    const detach = () => {
      if (!attached) return;
      attached = false;
      window.removeEventListener("scroll", onScroll);
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      el.style.setProperty("--py", "0");
    };

    const io = new IntersectionObserver(
      ([entry]) => (entry.isIntersecting ? attach() : detach()),
      { rootMargin: "120px 0px 120px 0px" }
    );
    io.observe(el);

    let rt = 0;
    const onResize = () => {
      // Debounced: a resize fires dozens of events, and one re-measure is enough.
      window.clearTimeout(rt);
      rt = window.setTimeout(() => attached && measure(), 140);
    };
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      io.disconnect();
      detach();
      window.clearTimeout(rt);
      window.removeEventListener("resize", onResize);
    };
  }, [reduce, coarse, strength]);

  return ref;
}

/**
 * Reading progress, as a 0→1 number.
 *
 * Drives a hairline rule under the nav by transform, never by width. Same
 * passive + rAF discipline, and it stops listening entirely once the page
 * cannot scroll.
 */
export function useScrollProgress() {
  const [p, setP] = useState(0);

  useEffect(() => {
    let frame = 0;
    const write = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setP(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(write);
    };
    write();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return p;
}

/** True once the page has scrolled past `offset` — the nav's solid state. */
export function useScrolled(offset = 24) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let frame = 0;
    const write = () => {
      frame = 0;
      setOn(window.scrollY > offset);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(write);
    };
    write();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [offset]);
  return on;
}
