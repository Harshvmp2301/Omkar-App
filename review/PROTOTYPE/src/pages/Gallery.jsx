import { useEffect, useRef, useState } from "react";
import PageHeader from "../components/ui/PageHeader.jsx";
import { usePrefersReducedMotion } from "../hooks/useMotion.js";
import { gallerySrcSet, REDESIGN_SIZES } from "../gallery-srcset.js";

/* ==========================================================================
   Gallery  (#/gallery)
   --------------------------------------------------------------------------
   The eight real photographs from content.js galleryItems.

   Cropping is decided by the layout, not by each file's own dimensions: the four
   widest sources take a 16:10 cell and the rest a square. Those four are chosen
   from the real dimension table in src/utils/gallery.js:191-198, and the spans
   are arranged so eight items tile a four-column grid EXACTLY, with no holes:

     row 1   g1 g1 g2 g3        4 columns → 3 rows, 0 empty cells
     row 2   g4 g5 g5 g6        2 columns → 4 rows, 0 empty cells
     row 3   g7 g7 g8 g8

   There is no row-spanning "tall" cell. In an auto-placed grid a tall cell
   pushes everything after it and reliably leaves a gap — which is what most
   "ragged editorial grids" actually are.

   In production this gallery is also fed by blog-post photographs from Supabase
   (GalleryView.jsx merges them, and a blog-fed tile links back to its post).
   That needs a database, so the prototype shows the curated eight and says so.
   ========================================================================== */

const WIDE = new Set(["g1", "g5", "g7", "g8"]);

export default function Gallery({ t, c, lang, items }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  const [open, setOpen] = useState(-1);
  /* While the reverse FLIP plays the dialog has to stay mounted AND visible, or
     the element being animated unmounts on the first frame. `closing` holds the
     index that is animating back to its thumbnail. */
  const [closing, setClosing] = useState(-1);
  const closeRef = useRef(null);
  const lastFocus = useRef(null);
  const imgRef = useRef(null);
  const fromRect = useRef(null);
  const reduce = usePrefersReducedMotion();

  /* ---- §5B SHARED ELEMENT ------------------------------------------------
     A thumbnail grows into the lightbox image. FLIP — First, Last, Invert,
     Play — and the brief's own constraints are why FLIP is the right tool here
     rather than an animated `width` or `top`:

       · MEASURE ONCE ON OPEN, NEVER DURING SCROLL. Both rects are read in the
         click handler and in a single rAF after mount. Nothing is measured per
         frame and there is no rAF loop.
       · TRANSFORM-ONLY. The image is laid out at its final size immediately
         (First/Last), a transform is applied so it *looks* like the thumbnail
         (Invert), then released (Play). `transform` and `opacity` are the only
         animated properties, so the run stays on the compositor and invalidates
         no layout.
       · 450ms with --ease-expo, inside §7's 420-480ms shared-element band.
       · Under prefers-reduced-motion nothing is measured and nothing is
         transformed: the dialog's existing opacity transition is the plain fade
         the brief asks for as the fallback.

     `scaleX/scaleY` rather than a uniform `scale` is deliberate — the thumbnail
     and the lightbox image have different aspect ratios, and one uniform scale
     would stretch the photograph. The image is `object-fit: contain`, so the
     non-uniform scale resolves to the correct picture by the end of the run. */
  const playFlip = (el, first, last, ms) => {
    const dx = first.left - last.left + (first.width - last.width) / 2;
    const dy = first.top - last.top + (first.height - last.height) / 2;
    const sx = last.width ? first.width / last.width : 1;
    const sy = last.height ? first.height / last.height : 1;
    return el.animate(
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`, opacity: 0.55 },
        { transform: "none", opacity: 1 },
      ],
      { duration: ms, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" },
    );
  };

  const openAt = (i, el) => {
    fromRect.current = el && !reduce ? el.getBoundingClientRect() : null;
    setOpen(i);
  };

  const requestClose = () => {
    const first = fromRect.current;
    const img = imgRef.current;
    if (reduce || !first || !img || typeof img.animate !== "function") {
      setOpen(-1);
      setClosing(-1);
      fromRect.current = null;
      return;
    }
    setClosing(open);
    setOpen(-1);
    const last = img.getBoundingClientRect();
    const anim = playFlip(img, first, last, 450);
    anim.reverse();                        // play the measured run backwards
    /* The dialog's own dismissal must never depend on an animation finishing.
       `fill: "both"` holds the final keyframe until the effect is released, so if
       `finished` never settled the subject would stay transformed AND the dialog
       would stay open with no way out. A 520ms timer — just past the 450ms run —
       guarantees the state clears even if the animation is cancelled, the tab is
       backgrounded, or the engine never reports completion. `done` is idempotent,
       so whichever of the two arrives first wins and the second is a no-op. */
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      if (anim && typeof anim.cancel === "function") { try { anim.cancel(); } catch { /* already finished */ } }
      setClosing(-1);
      fromRect.current = null;
    };
    if (typeof anim.finished?.then === "function") anim.finished.then(done, done);
    window.setTimeout(done, 520);
  };

  // Lightbox keyboard model: Escape closes, arrows move, Tab is kept inside, and
  // focus returns to the tile that opened it.
  useEffect(() => {
    if (open < 0) return undefined;
    lastFocus.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") requestClose();
      else if (e.key === "ArrowRight") setOpen((i) => (i + 1) % items.length);
      else if (e.key === "ArrowLeft") setOpen((i) => (i - 1 + items.length) % items.length);
      else if (e.key === "Tab") {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, items.length]);

  useEffect(() => {
    if (open < 0 && lastFocus.current?.focus) lastFocus.current.focus();
  }, [open]);

  const shown = open >= 0 ? open : closing;
  const item = shown >= 0 ? items[shown] : null;

  // Forward FLIP: measure the lightbox image ONCE it is laid out, then play.
  useEffect(() => {
    if (open < 0) return;
    const first = fromRect.current;
    const img = imgRef.current;
    if (!first || !img || typeof img.animate !== "function") return;
    let raf = 0;
    const run = () => {
      const last = img.getBoundingClientRect();
      if (last.width > 0) playFlip(img, first, last, 450);
    };
    if (img.complete) raf = window.requestAnimationFrame(run);
    else img.addEventListener("load", () => window.requestAnimationFrame(run), { once: true });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  return (
    <div className="page">
      <PageHeader
        eyebrow={c.galleryEyebrow}
        lines={c.galleryTitle}
        lede={c.galleryLede}
        lang={lang}
        index="03"
      />

      <section className="section section-tight">
        <div className="shell">
          <div className="gal" data-stagger="fast">
            {items.map((g, i) => (
              <button
                key={g.id}
                type="button"
                className={WIDE.has(g.id) ? "gal-item gal-wide" : "gal-item"}
                onClick={(e) => openAt(i, e.currentTarget)}
                data-reveal="mask"
                style={{ "--i": i }}
                aria-label={`${c.viewLarger}: ${g.caption}`}
                aria-haspopup="dialog"
              >
                <img
                  /* `src` stays the ORIGINAL, exactly as production does: a
                     browser without srcset downloads it, and one that understands
                     the width descriptors ignores it and fetches a single
                     candidate — so nothing is downloaded twice. */
                  src={g.src}
                  srcSet={gallerySrcSet(g.src)}
                  sizes={WIDE.has(g.id) ? REDESIGN_SIZES.cellWide : REDESIGN_SIZES.cell}
                  alt={g.caption}
                  loading="lazy"
                  decoding="async"
                />
                <span className="gal-cap" lang={klang}>{g.caption}</span>
              </button>
            ))}
          </div>

          <p className="fine-note" data-reveal="up" lang={klang}>{t.sampleGallery}</p>
        </div>
      </section>

      <div
        className={shown >= 0 ? "lightbox is-open" : "lightbox"}
        role="dialog"
        aria-modal="true"
        aria-label={t.galleryTitle}
        aria-hidden={open < 0}
        onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }}
      >
        <button
          type="button"
          ref={closeRef}
          className="lightbox-close"
          onClick={requestClose}
          tabIndex={shown >= 0 ? 0 : -1}
          lang={klang}
        >
          {kn ? "ಮುಚ್ಚಿ" : "Close"} <span aria-hidden="true">✕</span>
        </button>

        {item && (
          <figure>
            <img
              ref={imgRef}
              src={item.src}
              srcSet={gallerySrcSet(item.src)}
              sizes="100vw"
              alt={item.caption}
            />
            <figcaption lang={klang}>
              {item.caption}
              <span className="lb-hint label" aria-hidden="true">
                ← → {kn ? "ಚಿತ್ರಗಳ ನಡುವೆ" : "between photographs"} · Esc {kn ? "ಮುಚ್ಚಿ" : "close"}
              </span>
            </figcaption>
          </figure>
        )}
      </div>
    </div>
  );
}
