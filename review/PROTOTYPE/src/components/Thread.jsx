/* ==========================================================================
   The Omkar Heritage Thread — v2
   --------------------------------------------------------------------------
   A continuous muted-gold hairline that travels the homepage: tied off at the
   real logo in the hero, running a lane down the page's empty left margin,
   curving only inside the vertical padding between sections, splitting into
   three strands that end on the three pillar headings, stitching behind two
   photographs, and resolving into one calm sweep onto the footer wordmark.

   WHY v2 IS BUILT THIS WAY (v1 was rejected, and it was right to reject it)
   --------------------------------------------------------------------------
   v1 drew the whole page as ONE SVG with `viewBox="0 0 100 1000"` and
   `preserveAspectRatio="none"`. That made the artwork's shape a function of the
   page's proportions: at 1440×~7200 a unit was 14.4px across and 7.2px down, at
   390×~11000 it was 3.9px across and 11px down. The same authored loop therefore
   became a wide curl on a desktop and a spiky zigzag on a phone. Its station
   nodes sat at hard-coded percentages of page height, so they missed the real
   sections — worse in Kannada, where the page is taller. And with no lane it
   wandered from 16% to 86% of the width, behind headlines and photographs.

   v2 fixes the geometry rather than the artwork:

   1. NO stretched SVG anywhere. Every curve lives in its own small SVG with a
      real viewBox AND a matching fixed pixel box, so a curve is the same shape at
      every viewport, in every language. Nothing carries
      `preserveAspectRatio="none"`.
   2. Straight runs are not SVG at all. They are 1px CSS rules, which can be any
      length without distorting, because a straight vertical line has no shape to
      distort. Only curves are authored, and only in fixed boxes.
   3. A LANE. One custom property, `--thread-x`, holds the thread at a single
      horizontal position for the whole page, inside the empty margin left of the
      content. It never passes behind text or photographs. Mobile is its own
      design: a 1px spine near the left edge, one node per section, one small
      flourish in each gap.
   4. Nothing is positioned by percentage of page height. Where a mark has to
      land on real content — the three pillar headings, the two photo frames — it
      is either a DOM child of that content or measured once against it. A taller
      Kannada page moves the content and the thread moves with it.

   Draw-on-scroll uses `animation-timeline: view()` with
   `animation-range: entry 10% cover 55%`, so each segment completes as its own
   section passes. Browsers without it get ONE IntersectionObserver
   (`useThreadDraw`), and `prefers-reduced-motion` gets the complete static
   thread. The finished state is always the CSS default: nothing can be stranded
   invisible by an animation that never ran.

   Only transform, opacity and stroke-dashoffset are animated. No glow, no
   backdrop-filter, no rAF loop, no layout-property animation. The line is
   1–1.4px of the existing muted gold.
   ========================================================================== */

/* --------------------------------------------------------------------------
   The curves.

   Each is authored for a FIXED box, and the box never changes size, so the
   drawing cannot distort. Every desktop curve shares one box (26 × 96) and every
   one of them starts at (0.5, 0) and ends at (0.5, 96) with a VERTICAL tangent at
   both ends — the first and last control points sit directly above or below the
   endpoint. That is what makes the segments join seamlessly: the curve arrives at
   the section's bottom edge travelling straight down, and the next section's
   straight run leaves that same point travelling straight down.

   The amplitudes differ per chapter, which is how the thread changes rhythm
   without ever leaving its lane: a tight knot for the next program, a wide open
   wave for what we do, a long slow curve for the recordings, a loop for the
   gallery, a small steady bend for the events, and one calm sweep for the close.
   -------------------------------------------------------------------------- */
/* Every desktop curve shares one box, 26 x 64. 64px is deliberately the
   smallest bottom padding any deck uses (`.deck-devotion` and `.deck-events`
   both floor at 64px), so a curve always fits inside the padding band it is
   drawn in and can never reach up behind content. */
const CURL_DESKTOP = {
  knot: "M0.5 0 C0.5 11 22 12 22 23 C22 34 4 35 4 45 C4 56 0.5 55 0.5 64",
  wave: "M0.5 0 C0.5 15 19 16 19 30 C19 44 0.5 45 0.5 64",
  long: "M0.5 0 C0.5 20 21 20 21 35 C21 50 0.5 48 0.5 64",
  loop: "M0.5 0 C0.5 12 24 13 24 25 C24 37 8 36 8 44 C8 54 0.5 53 0.5 64",
  steady: "M0.5 0 C0.5 17 12 19 12 32 C12 45 0.5 47 0.5 64",
  calm: "M0.5 0 C0.5 27 11 36 11 48 C11 57 0.5 56 0.5 64",
};

/* Small screens are not a squashed desktop curve. One ripple, 8 x 44, the same
   for every chapter: on a phone the thread's job is to be a spine you can follow
   with one node per section, not a gallery of knots in an 8px gutter. */
const CURL_MOBILE = "M0.5 0 C0.5 9 6.5 11 6.5 20 C6.5 29 0.5 31 0.5 44";

/* The hero tie: a short curve leaving the bottom edge of the real logo. 40 x 64
   on desktop, 24 x 40 on small screens — fixed boxes, so the same shape
   everywhere. */
const TIE_DESKTOP = "M20 0 C20 16 36 20 36 34 C36 50 16 50 6 62";
const TIE_MOBILE = "M12 0 C12 10 21 13 21 22 C21 31 9 32 4 39";

/* The corner the thread turns when it crosses an empty band horizontally, to
   reach the pillar column or to leave it. 22 x 22, fixed. `out` turns from
   vertical to rightward, `in` arrives from the left and turns to vertical. */
const CORNER_OUT = "M0.5 0 C0.5 12 9 21.5 21.5 21.5";
const CORNER_IN = "M21.5 0 C21.5 12 13 21.5 0.5 21.5";

/* The stitch tails that emerge above and below a photograph. Dashed, so they
   read as thread pulled through the print rather than as a rule. 12 x 26. */
const STITCH_TOP = "M6 0 C6 8 2 12 2 18 C2 22 4 24 6 26";
const STITCH_BOTTOM = "M6 0 C8 2 10 4 10 8 C10 14 6 18 6 26";

const SVG_NS_PROPS = { "aria-hidden": "true", focusable: "false" };

/* --------------------------------------------------------------------------
   ThreadRail — one section's piece of the thread.

   Rendered as the first child of a section, it owns:
     · the straight run down the lane for the length of that section;
     · the curve in that section's bottom padding band, which hands the thread to
       the next section at exactly the same x;
     · one node at the section's top edge, marking the chapter.

   The whole thing shares one view timeline (`--tr`), declared on the wrapper, so
   the run, the curve and the node all draw from the same subject — the section —
   and finish together as it passes. A named timeline is visible to descendants,
   which these all are, so no `timeline-scope` is needed.
   -------------------------------------------------------------------------- */
export function ThreadRail({
  chapter,
  variant = "knot",
  diya = null,
  hero = false,
}) {
  const d = CURL_DESKTOP[variant] || CURL_DESKTOP.knot;
  const lamp = diya !== null && diya !== false;
  return (
    <span
      className={`tr${hero ? " tr--hero" : ""}`}
      data-chapter={chapter}
      /* The lamp flickers only while its own section is on screen, which is what
         `data-motion-gate` + `.is-inview` already do for the hero's diya row. */
      data-motion-gate={lamp ? "" : undefined}
      style={lamp ? { "--ti": diya } : undefined}
    >
      {/* The straight run. A CSS rule, not a path: it can be any height without
          distorting, and it draws with scaleY, a compositor-only property. */}
      <span className="tr-run" />

      {/* Two fixed-size curve boxes, one shown per breakpoint. Two SVGs rather
          than one because a viewBox is an attribute and cannot be swapped by a
          media query — and scaling one box into the other's proportions is
          exactly the distortion v1 was rejected for. */}
      {
        <>
          <svg className="tr-curl tr-curl--d" viewBox="0 0 26 64" width="26" height="64" {...SVG_NS_PROPS}>
            <path className="tr-line" d={d} pathLength="1" />
          </svg>
          <svg className="tr-curl tr-curl--m" viewBox="0 0 8 44" width="8" height="44" {...SVG_NS_PROPS}>
            <path className="tr-line" d={CURL_MOBILE} pathLength="1" />
          </svg>
        </>
      }

      {/* The chapter node. The first three carry a diya flame, so the lamps
          light one, two, three as the thread passes those sections. */}
      <span className={`tr-node${lamp ? " tr-node--diya" : ""}`}>
        {lamp ? <span className="tr-flame" /> : null}
      </span>
    </span>
  );
}

/* --------------------------------------------------------------------------
   ThreadHeroTie — where the thread begins.

   A DOM child of the logo's own wrapper, hanging from the bottom edge of the
   real logo image. The logo is never placed inside an SVG and never transformed:
   it keeps its own aspect ratio, its own file, its own recognition, and the
   thread is simply tied to it.
   -------------------------------------------------------------------------- */
export function ThreadHeroTie() {
  return (
    <span className="tr-tie">
      <svg className="tr-tie-d" viewBox="0 0 40 64" width="40" height="64" {...SVG_NS_PROPS}>
        <path className="tr-line" d={TIE_DESKTOP} pathLength="1" />
      </svg>
      <svg className="tr-tie-m" viewBox="0 0 24 40" width="24" height="40" {...SVG_NS_PROPS}>
        <path className="tr-line" d={TIE_MOBILE} pathLength="1" />
      </svg>
      <span className="tr-node tr-node--origin" />
    </span>
  );
}

/* --------------------------------------------------------------------------
   ThreadCross — the horizontal crossing, and ThreadSpine — the pillar column.

   The pillar headings sit in the RIGHT column of `.sticky-split`, behind a sticky
   photograph on the left. A strand leaving the page's left lane directly for
   those headings would have to cross that photograph, which the brief forbids.

   The route that does not cross anything is this: the lane runs down the page
   margin (which is left of ALL content, so it can never overlap a word), turns
   right inside the empty band between the section head and the split — real
   empty space, `margin-bottom: clamp(40px, 6vh, 76px)` — descends the grid gap
   between the two columns as a spine, branches three strands onto the three real
   headings, then crosses back to the lane through the section's bottom padding.

   The horizontal distances in that route depend on the grid, so they are measured
   once (mount, debounced resize, language change, fonts ready) by
   `useThreadSplit` and written as custom properties. Two rect reads per pass,
   never per frame, never on scroll. If the measurement never happens the
   crossings collapse to zero width and simply are not drawn — the lane, the spine
   and the strands are all CSS-anchored and stay correct.

   Only the STRAIGHT parts take a measured length. Both corners are fixed 22 x 22
   boxes, so the turn is authored, never squashed.
   -------------------------------------------------------------------------- */
export function ThreadCross({ edge = "top" }) {
  const leave = edge === "top" ? CORNER_OUT : CORNER_IN;
  const arrive = edge === "top" ? CORNER_IN : CORNER_OUT;
  return (
    <span className={`tr-cross tr-cross--${edge}`}>
      <svg className="tr-corner" viewBox="0 0 22 22" width="22" height="22" {...SVG_NS_PROPS}>
        <path className="tr-line" d={leave} pathLength="1" />
      </svg>
      <span className="tr-cross-run" />
      <svg className="tr-corner tr-corner--far" viewBox="0 0 22 22" width="22" height="22" {...SVG_NS_PROPS}>
        <path className="tr-line" d={arrive} pathLength="1" />
      </svg>
    </span>
  );
}

/** The vertical the three strands split from, and rejoin into, in the grid gap. */
export function ThreadSpine() {
  return (
    <span className="tr-spine">
      <span className="tr-run" />
      <span className="tr-node tr-node--split" />
      <span className="tr-node tr-node--rejoin" />
    </span>
  );
}

/* One strand: leaves the spine and ends on a pillar heading.

   Rendered INSIDE the heading it belongs to and offset one grid gap to the left,
   which puts its outer end exactly on the spine and its inner end exactly on the
   heading's left edge — at every viewport, in both languages, with no measurement
   and no hard-coded percentage of page height. This is the specific fault v1 had:
   its nodes sat at fixed percentages and missed the real sections, worse in
   Kannada where the page is taller. Anchoring to the element cannot miss.

   The reach is a 1px rule, so its length can vary without distorting anything. */
export function ThreadStrand({ index, innerRef }) {
  return (
    <span className="tr-strand" aria-hidden="true" ref={innerRef} style={{ "--i": index }}>
      <svg className="tr-corner" viewBox="0 0 22 22" width="22" height="22" {...SVG_NS_PROPS}>
        <path className="tr-line" d={CORNER_IN} pathLength="1" />
      </svg>
      <span className="tr-strand-run" />
      <span className="tr-node tr-node--pillar" />
    </span>
  );
}

/* --------------------------------------------------------------------------
   ThreadStitch — the thread tied to photography.

   A short stitch passes BEHIND a photo frame and emerges the other side. It is
   positioned by measurement against the real frame, in a decorative layer under
   the content, so the middle of the stitch is hidden by the opaque photograph and
   only the two tails show — above the frame and below it.

   That is also why it can never draw over a face: every visible pixel of the
   stitch is outside the photograph's box. The tails are dashed, so they read as
   thread pulled through the print rather than as a border.
   -------------------------------------------------------------------------- */
export function ThreadStitch() {
  return (
    <span className="tr-stitch">
      <svg className="tr-stitch-tail tr-stitch-tail--top" viewBox="0 0 12 26" width="12" height="26" {...SVG_NS_PROPS}>
        <path className="tr-line tr-line--dashed" d={STITCH_TOP} pathLength="1" />
      </svg>
      <span className="tr-stitch-run" />
      <svg className="tr-stitch-tail tr-stitch-tail--bottom" viewBox="0 0 12 26" width="12" height="26" {...SVG_NS_PROPS}>
        <path className="tr-line tr-line--dashed" d={STITCH_BOTTOM} pathLength="1" />
      </svg>
    </span>
  );
}

/* --------------------------------------------------------------------------
   ThreadFooter — the thread resolves.

   v1 ended in a spiral. This ends in one calm sweep onto the footer wordmark: a
   straight descent down the lane through the footer's own empty padding, one
   gentle curve, and a node resting on the wordmark's rule. The logo appears in
   the hero and in the closing deck only; every other deck's watermark is gone.
   -------------------------------------------------------------------------- */
export function ThreadFooter() {
  return (
    <span className="tr-foot">
      <span className="tr-run" />
      <svg className="tr-sweep" viewBox="0 0 44 48" width="44" height="48" {...SVG_NS_PROPS}>
        <path className="tr-line" d="M0.5 0 C0.5 20 40 18 40 47.5" pathLength="1" />
      </svg>
      <span className="tr-node tr-node--terminus" />
    </span>
  );
}
