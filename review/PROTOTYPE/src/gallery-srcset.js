/* ==========================================================================
   Responsive image candidates
   --------------------------------------------------------------------------
   GALLERY_SOURCES, galleryVariantHref and gallerySrcSet are copied VERBATIM
   from production src/utils/gallery.js (lines 190-231). They are pure string
   logic with no imports, so the redesign reuses the existing tile pipeline
   instead of inventing a second one — the -480 and -900 variants that the
   dashboard already generates are the ones served here.

   The other half of production gallery.js (fetchPhotoRows, loadGalleryPhotos
   and friends) is deliberately NOT copied: it imports the Supabase client and
   performs network fetches, and this prototype has no credentials and must not
   acquire any.

   REDesignSizes is new, because the redesigned grid has different column
   widths from the production gallery tab. The production GALLERY_SIZES values
   describe the old layout and would make the browser pick the wrong candidate.
   ========================================================================== */

export const GALLERY_SOURCES = {
  "/gallery/OJ2026_DSC06494.webp": { full: 1400, tiles: [480, 900] },
  "/gallery/imga-sEgru_e_BFHf-5SY.webp": { full: 800, tiles: [480, 800] },
  "/gallery/imga-sEhySs0wHN7Rj2P-.webp": { full: 640, tiles: [480, 640] },
  "/gallery/LIR09963.webp": { full: 1400, tiles: [480, 900] },
  "/gallery/Blog-6.webp": { full: 800, tiles: [480, 800] },
  "/gallery/Blog-10.webp": { full: 800, tiles: [480, 800] },
  "/gallery/F28A5437.webp": { full: 1400, tiles: [480, 900] },
  "/gallery/F28A4999.webp": { full: 1400, tiles: [480, 900] },
};

/** Where a resized copy of `src` lives: `Photo.webp` → `Photo-480.webp`. */
export function galleryVariantHref(src, width) {
  const entry = GALLERY_SOURCES[src];
  if (!entry) return src;
  if (width >= entry.full) return src;
  return String(src).replace(/\.webp$/i, `-${width}.webp`);
}

/**
 * The `srcset` for a gallery tile — or undefined for a photograph with no
 * generated variants, so the tile falls back to a plain `src`.
 *
 * The `src` attribute stays the ORIGINAL in the markup, which is what a
 * browser without srcset support downloads; a browser that understands the
 * width descriptors ignores `src` entirely and fetches one candidate, so
 * nothing is downloaded twice.
 */
export function gallerySrcSet(src) {
  const entry = GALLERY_SOURCES[src];
  if (!entry) return undefined;
  return entry.tiles
    .map((width) => `${galleryVariantHref(src, width)} ${width}w`)
    .join(", ");
}

/**
 * The rendered width of each place a photograph appears, read off the layout
 * (max-width 880px section, minus its 20px padding; the homepage strip is a
 * 2fr/1fr grid, the gallery is `repeat(auto-fit, minmax(240px, 1fr))` with a
 * 16px gap). Accurate `sizes` is what lets the browser pick the smallest
 * candidate that still fills the box.

/**
 * Rendered widths in the REDESIGNED grid, read off the layout the same way
 * production reads off its own:
 *   - at >=1025px the gallery is 4 columns inside a 1240px shell with a
 *     clamp(20px,4vw,56px) gutter and a 12px gap, so a single cell is about
 *     275px and a double (wide) cell about 562px;
 *   - at <=1024px it is 2 equal columns, so a cell is roughly 47vw;
 *   - at <=520px the gutter is 18px, so a cell is roughly calc(50vw - 22px).
 */
export const REDESIGN_SIZES = {
  /* Gallery page: four columns at >=1025px, two below. */
  cell: "(min-width: 1025px) 275px, (min-width: 521px) 47vw, calc(50vw - 22px)",
  cellWide: "(min-width: 1025px) 562px, (min-width: 521px) 47vw, calc(50vw - 22px)",
  /* Homepage strip: a 2fr/1fr grid, so the lead tile is twice the width of the
     ones beside it. Mirrors production's own stripLead/stripSmall pair, which
     describes the OLD strip geometry and would pick the wrong candidate here. */
  stripLead: "(min-width: 1025px) 620px, (min-width: 700px) 62vw, calc(100vw - 40px)",
  stripSmall: "(min-width: 1025px) 300px, (min-width: 700px) 30vw, calc(50vw - 26px)",
};
