import { useEffect, useState } from "react";
import { ArrowRight, Heart, Mail } from "lucide-react";
import WhatWeDo from "./WhatWeDo.jsx";
import Voices from "./Voices.jsx";
import { loadGalleryPhotos, gallerySrcSet } from "../utils/gallery.js";

/* Section 6 — the ONE photograph the About opening block shows, named here so
   swapping it is a single edit in a single place. It is resolved through the
   same gallery pipeline the Gallery page uses, so a photograph the Samithi
   uploads can take this frame without a code change; if the table is
   unreachable the bundled list answers, and if even that is empty a labelled
   placeholder holds the frame rather than a broken image. Never a fabricated
   picture. */
const ABOUT_PHOTO_REF = "g1";

const ABOUT_PHOTO_SIZES = "(min-width: 800px) 44vw, calc(100vw - 40px)";

/* An outline lotus for the award panel: a single stroked path-set, no fill.
   Its rendered size, stroke and colour come from .highlight-icon — the same
   class the Support card's heart wears, so the two icons cannot drift. */
function LotusMark() {
  return (
    <svg
      className="highlight-icon"
      viewBox="0 0 48 32"
      width="30"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M24 4c3.4 4.2 5.1 8.6 5.1 13.1 0 4.6-1.7 8.4-5.1 11.4-3.4-3-5.1-6.8-5.1-11.4C18.9 12.6 20.6 8.2 24 4Z" />
      <path d="M13 10c4.6 2.1 7.8 5.2 9.6 9.3 1.3 3 1.6 6.1.9 9.2-4.3-.7-7.7-2.7-10-6-2-2.9-2.4-7-0.5-12.5Z" />
      <path d="M35 10c-4.6 2.1-7.8 5.2-9.6 9.3-1.3 3-1.6 6.1-.9 9.2 4.3-.7 7.7-2.7 10-6 2-2.9 2.4-7 0.5-12.5Z" />
      <path d="M4 18c4.9.4 9 1.9 12.2 4.5 2.2 1.8 3.7 3.9 4.5 6.4-4.2.9-8.1.4-11.5-1.6C6.3 25.6 4.6 22.6 4 18Z" />
      <path d="M44 18c-4.9.4-9 1.9-12.2 4.5-2.2 1.8-3.7 3.9-4.5 6.4 4.2.9 8.1.4 11.5-1.6 2.9-1.7 4.6-4.7 5.2-9.3Z" />
    </svg>
  );
}

/**
 * The About page, in reading order rather than one wall of text:
 *
 *   who we are → what we do → the heritage we keep → the community that keeps
 *   it → who has come → how to join in
 *
 * Nothing was reworded to make this work. The copy is the Samithi's own,
 * moved into the blocks it already had sentences for, so each paragraph can be
 * read on its own instead of scrolled past.
 */
export default function AboutView({ t, lang = "en" }) {
  const blocks = [
    { heading: t.aboutWho, body: t.aboutIntro },
    { heading: t.aboutS2H, body: t.aboutS2 },
    { heading: t.aboutS3H, body: t.aboutS3 },
  ];

  /* The opening photograph arrives from the shared gallery pipeline, exactly as
     the Gallery page's does — same fetch, same merge, same fallback ladder. */
  const [photos, setPhotos] = useState(null);
  useEffect(() => {
    let alive = true;
    loadGalleryPhotos(t.galleryItems, lang).then((items) => {
      if (alive) setPhotos(Array.isArray(items) ? items : []);
    });
    return () => {
      alive = false;
    };
  }, [t, lang]);

  const aboutPhoto = (() => {
    if (!photos || photos.length === 0) return null;
    return photos.find((p) => p && p.id === ABOUT_PHOTO_REF) || photos[0] || null;
  })();

  return (
    <>
      <div className="section section--narrow">
        <div className="section-head reveal">
          <h1 className="section-title display">{t.aboutTitle}</h1>
        </div>

        {/* Section 6 — the opening block is a two-column split: the Samithi's
            own words on the left, one real photograph on the right. It stacks
            text-first on phones, and the words are untouched. */}
        <div className="about-split reveal">
          <div className="about-split-text">
            <h2 className="about-eyebrow display">{blocks[0].heading}</h2>
            <p>{blocks[0].body}</p>
            <a className="about-link" href="#/gallery">
              {t.viewGallery} <ArrowRight size={14} aria-hidden="true" />
            </a>
          </div>
          <figure className="about-split-photo">
            {aboutPhoto ? (
              <img
                src={aboutPhoto.src}
                srcSet={gallerySrcSet(aboutPhoto.src)}
                sizes={ABOUT_PHOTO_SIZES}
                alt={aboutPhoto.caption || ""}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div className="about-photo-placeholder" role="img" aria-label={t.galleryTitle}>
                {t.galleryTitle}
              </div>
            )}
          </figure>
        </div>
      </div>

      {/* The same three pillars the homepage leads with — one source, so the
          two pages cannot describe the Samithi differently. */}
      <WhatWeDo t={t} narrow />

      <div className="section section--narrow">
        <div className="about-prose reveal">
          {blocks.slice(1).map(({ heading, body }) => (
            <section className="about-block" key={heading}>
              <h2 className="display">{heading}</h2>
              <p>{body}</p>
            </section>
          ))}
        </div>
      </div>

      <Voices t={t} narrow />

      {/* Sections 7 and 8 — ONE shared template, twice. The Omkara Shree
          plate and the Support card are both .highlight-panel: same border,
          radius, ground, padding, icon height and stroke, title face,
          divider, body measure and panel-to-panel gap, all defined once in
          styles.css. Only the content differs — icon, title, body, and the
          Support card's extra CTA in the template's fixed slot. */}
      <section className="highlight-panel" aria-labelledby="award-title">
        <LotusMark />
        <h2 className="highlight-title display" id="award-title">
          {t.awardTitle}
        </h2>
        <p className="highlight-body">{t.aboutAward}</p>
        {(t.awardRecipients || []).length > 0 && (
          <ul className="award-recipients" aria-labelledby="award-title">
            {t.awardRecipients.map((r) => (
              <li key={r.id} className="recipient-pill">
                {r.name}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="highlight-panel" aria-labelledby="support-title">
        <Heart
          size={24}
          strokeWidth={1.6}
          className="highlight-icon"
          aria-hidden="true"
        />
        <h2 className="highlight-title display" id="support-title">
          {t.supportTitle}
        </h2>
        <p className="highlight-body">{t.supportBody}</p>
        <a className="support-cta" href={`mailto:${t.contactEmail}`}>
          <Mail size={14} aria-hidden="true" /> {t.supportCta}
        </a>
      </section>

    </>
  );
}
