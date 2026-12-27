import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  GALLERY_SIZES,
  STRIP_COLLAGE_SIZE,
  gallerySrcSet,
  loadStripPhotos,
} from "../utils/gallery.js";

/**
 * The bottom row's photographs, dealt into up to three mosaic groups.
 *
 * As even as possible, never more than four to a group: a newest event with
 * twelve or more photos in the stream becomes three full 2x2 quilts; a smaller
 * one deals thinner groups (three, two) rather than leaving blank quadrants;
 * and a group of exactly one is rendered by the old single-photo tile, so a
 * tile is never a collage of one repeated picture. Fewer than three groups'
 * worth of photos simply means fewer tiles in the row — the row reflows, the
 * mosaics do not.
 */
const collageGroups = (photos, tiles = 3, cap = 4) => {
  const count = Math.min(tiles, photos.length);
  if (count === 0) return [];
  const base = Math.floor(photos.length / count);
  const extra = photos.length % count;
  const groups = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    const size = Math.min(cap, base + (i < extra ? 1 : 0));
    groups.push(photos.slice(at, at + size));
    at += size;
  }
  return groups.filter((g) => g.length > 0);
};

/**
 * Photography, given room to be the point.
 *
 * The Gallery tab has the full set and the lightbox. On the homepage one
 * photograph leads, two sit beside it, and the rest line up underneath — a
 * composition rather than a grid of equals — with one way through to the whole
 * gallery. Every tile opens that tab rather than duplicating the lightbox, so
 * there is a single place where photos are viewed.
 *
 * Round 56, the owner's ruling: the tiles are the NEWEST blog post's
 * photographs — the most recent event is the highlight, never a random mix.
 * With an empty blog stream (before the first sync, no database) the strip
 * stays the curated six, in the language being read.
 */
export default function GalleryStrip({ t, onOpenGallery }) {
  const [strip, setStrip] = useState(null);

  useEffect(() => {
    let alive = true;
    loadStripPhotos(STRIP_COLLAGE_SIZE).then((items) => {
      if (alive) setStrip(items);
    });
    return () => {
      alive = false;
    };
  }, []);

  /* The live stream now carries enough photographs for three four-photo
     mosaics; the curated fallback (empty blog stream, before the first sync)
     stays the six it always was, dealt as three single-photo tiles. */
  const items = strip ? strip : (strip || t.galleryItems).slice(0, 6);
  if (items.length === 0) return null;

  const [lead, ...rest] = items;
  const supporting = rest.slice(0, 2);
  const groups = collageGroups(rest.slice(2));
  const tile = (item, className) => (
    <button
      key={item.id}
      type="button"
      className={`strip-tile ${className}`}
      onClick={onOpenGallery}
      aria-label={item.caption || t.photoLabel}
    >
      {/* The lead paints at ~552px on a desktop and the others at ~276px, so
          each tile offers the width ladder it can actually use — see
          GALLERY_SIZES in utils/gallery.js. `src` stays the original for
          browsers without srcset; the box is sized by CSS (aspect-ratio), so
          the smaller candidates cannot shift the layout. A blog photograph
          has no generated ladder — gallerySrcSet returns undefined for it
          and the tile paints its stored 480px thumbnail, which is exactly
          the size these boxes need. */}
      <img
        src={item.src}
        srcSet={gallerySrcSet(item.src)}
        sizes={className === "strip-lead" ? GALLERY_SIZES.stripLead : GALLERY_SIZES.stripSmall}
        alt=""
        loading="lazy"
        decoding="async"
      />
      {item.caption ? <span className="strip-caption">{item.caption}</span> : null}
    </button>
  );

  /* One mosaic tile: a 2x2 quilt of the group's photographs inside the same
     outer frame the row has always used — one lift, one brightened border,
     one click through to the gallery, one caption spanning the whole tile.
     The caption is the group's own when its photographs carry one (the
     curated set); otherwise the event's, which the lead tile already names —
     never an invented line. */
  const collageTile = (group) => {
    const caption =
      group.find((it) => it.caption)?.caption || items[0].caption || "";
    return (
      <button
        key={group[0].id}
        type="button"
        className={`strip-tile strip-small strip-collage strip-collage--${group.length}`}
        onClick={onOpenGallery}
        aria-label={caption || t.photoLabel}
      >
        <span className="strip-mosaic" aria-hidden="true">
          {group.map((it) => (
            <img
              key={it.id}
              src={it.src}
              srcSet={gallerySrcSet(it.src)}
              sizes={GALLERY_SIZES.stripQuad}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ))}
        </span>
        {caption ? <span className="strip-caption">{caption}</span> : null}
      </button>
    );
  };

  return (
    <section className="section gallery-strip reveal" aria-labelledby="gallery-strip-title">
      <div className="section-head">
        <h2 className="section-title display" id="gallery-strip-title">
          {t.fromOurGallery}
        </h2>
        <button type="button" className="link-cta" onClick={onOpenGallery}>
          {t.viewGallery} <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
      <div className="strip-grid">
        {tile(lead, "strip-lead")}
        <div className="strip-support">{supporting.map((it) => tile(it, "strip-small"))}</div>
      </div>
      {groups.length > 0 && (
        <div className="strip-row">
          {groups.map((group) =>
            /* a group of one stays the single-photo tile it always was */
            group.length === 1 ? tile(group[0], "strip-small") : collageTile(group)
          )}
        </div>
      )}
    </section>
  );
}
