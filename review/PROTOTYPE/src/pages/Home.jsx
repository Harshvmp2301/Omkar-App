import { useEffect, useRef, useState } from "react";
import Lines from "../components/ui/Lines.jsx";
import { gallerySrcSet, REDESIGN_SIZES } from "../gallery-srcset.js";
import { useParallax, usePrefersReducedMotion, useCoarsePointer } from "../hooks/useMotion.js";
import { PROGRAM_PLAYLISTS, playlistUrl, toKnNum } from "../copy.js";
import { hrefFor } from "../router.js";
import Diya from "../components/Diya.jsx";
import { litDiyas } from "../utils/diya.js";
import {
  ThreadRail, ThreadHeroTie, ThreadSpine, ThreadCross, ThreadStrand, ThreadStitch,
} from "../components/Thread.jsx";
import { useThreadDraw, useThreadSplit, useThreadStitch } from "../hooks/useMotion.js";

/* ==========================================================================
   Home
   --------------------------------------------------------------------------
   The one page that is allowed to be a narrative. Everything a visitor might
   specifically want — events, photographs, the organisation, contact — has its
   own destination in the nav, so nothing here is the only way to reach
   something. That is the difference between a homepage that unfolds and a
   homepage that holds content hostage.

   Order follows production's own (ContentHub.jsx): identity hero → what happens
   next → what we do → watch → photographs.
   ========================================================================== */

export default function Home({ t, c, lang, events, gallery, onNavigate }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcoming = events
    .map((e) => ({ ...e, when: new Date(e.date + "T00:00:00") }))
    .filter((e) => e.when >= today)
    .sort((a, b) => a.when - b.when);
  const next = upcoming[0] || null;

  /* The heritage thread, v2. There is no page-level SVG any more: each section
     owns its own piece, so there is nothing here to hold a ref or a progress
     value. `useThreadDraw` is the IntersectionObserver fallback, and it does
     nothing at all in a browser with CSS scroll timelines, or for a visitor who
     asked for reduced motion. */
  useThreadDraw([lang]);

  return (
    <div className="page page-thread">
      <Hero t={t} c={c} lang={lang} next={next} events={events} onNavigate={onNavigate} />
      <NextProgram t={t} c={c} lang={lang} next={next} onNavigate={onNavigate} />
      <WhatWeDo t={t} c={c} lang={lang} />
      <Watch t={t} c={c} lang={lang} />
      <GalleryStrip t={t} c={c} lang={lang} gallery={gallery} onNavigate={onNavigate} />
      <EventsTeaser t={t} c={c} lang={lang} events={events} onNavigate={onNavigate} />
      <Closing t={t} c={c} lang={lang} onNavigate={onNavigate} />
    </div>
  );
}

/* --------------------------------------------------------------------------
   Hero — full viewport, layered, two parallax planes at different rates
   -------------------------------------------------------------------------- */
function Hero({ t, c, lang, next, events, onNavigate }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  /* DEFECT FIX (part 2 of 2). The hero CTAs were bare `<a href="#/…">` with no
     onClick, unlike the other nine in-app anchors. The visible symptom was
     narrower than it first looked — the browser writes the hash, `hashchange`
     fires, and the 140ms exit transition DOES still run, so nothing was broken
     on screen.

     The actual faults are these:
       - a bare fragment link makes the browser scroll to any element whose id
         matches the fragment. No route name collides today, but `id="contact"`
         exists on the About page, so a future bare `href="#/contact"` would
         leave two scroll owners fighting — the browser jump-scrolling while
         React scrolls to top.
       - `navigate()` guards a redundant write when already on the target and
         normalises an unknown tab to "hub"; a raw href can do neither.
       - one navigation mechanism rather than two.

     This is the same `go` helper the nav and footer already use: preventDefault
     stops the browser adding a SECOND history entry, so Back still walks one
     step per navigation. */
  const go = (dest) => (e) => {
    e.preventDefault();
    onNavigate(dest);
  };

  /* The three annual lamps, restored. Production renders events.slice(0, 4) and
     today's data holds three programs, so this is three flames.

     The rule is production's own, in src/utils/diya.js: every lamp is dark on
     1 January, each one lights DIYA_WINDOW_DAYS (30) before its own program, and
     once lit it STAYS lit — a finished program does not put its flame out. So the
     row brightens through the year and goes dark again at New Year. It follows
     the month and day of the stored date, never its year, so nobody has to touch
     anything in January. All of that is covered by production's 23 diya tests,
     which pass against the byte-identical copy in this prototype. */
  const lamps = events.slice(0, 4);
  const lit = litDiyas(lamps);
  const reduce = usePrefersReducedMotion();
  const coarse = useCoarsePointer();
  // Two planes at two rates, which is the whole point: one plane moving reads as
  // a mistake, two planes moving apart reads as depth. Both are restrained —
  // 6% and 11% of the scroll distance — and both switch off for reduced motion
  // and on touch, where a layer fighting the finger is felt as jank, not depth.
  const off = reduce || coarse ? 0 : 1;
  const photoRef = useParallax(0.06 * off);
  const plaqueRef = useParallax(0.11 * off);

  return (
    <section className="hero" id="top">
      {/* The thread's own lane, starting below the fixed nav rather than behind
          it, and the tie that begins at the bottom edge of the real logo. */}
      <ThreadRail chapter="hero" variant="calm" hero />
      <div className="shell hero-grid">
        <div className="hero-copy hero-stagger">
          <p className="eyebrow" lang={klang}>{c.heroKicker}</p>

          <Lines as="h1" className="hero-title" lines={c.heroTitle} lang={klang} />

          {/* The brand line, verbatim, in both languages. */}
          <p className="hero-sub lede" lang={klang}>{c.brandLine}</p>

          {/* Defect B — see `go` above for what was actually wrong and why it
              mattered. The markup choice deserves its own note: these stay
              anchors rather than becoming buttons (production uses buttons),
              because a real href keeps the destination middle-clickable and
              copyable for a keyboard user who wants the URL. `preventDefault`
              stops the browser writing a second history entry, so Back still
              walks one step per navigation, not two. */}
          <div className="hero-ctas">
            <a className="btn btn-solid" href={hrefFor("events")} onClick={go("events")} lang={klang}>
              {c.heroCtaA}
            </a>
            <a className="btn btn-ghost" href={hrefFor("about")} onClick={go("about")} lang={klang}>
              {c.heroCtaB}
            </a>
          </div>

          {/* No caption under the lamps, following production's Hero.jsx:41 — the
              row brightening through the year is something to notice, not to be
              told. The group label carries the explanation for assistive tech, and
              each lamp's own label names its program AND says whether it is lit,
              which production's title-only label never did.
              `data-motion-gate` keeps the flames animating only while the hero is
              on screen. */}
          <div
            className="diya-row"
            role="group"
            aria-label={c.diyaGroupLabel}
            lang={klang}
            data-motion-gate
          >
            {lamps.map((e, i) => (
              <Diya
                key={e.id}
                lit={lit[i]}
                onClick={go("events")}
                label={`${e.title} — ${lit[i] ? c.diyaLit : c.diyaUnlit}`}
              />
            ))}
          </div>

          <dl className="hero-meta">
            {next && (
              <div>
                <dt lang={klang}>{t.nextProgram}</dt>
                <dd lang={klang}>{next.title}</dd>
                <dd className="hero-meta-sub tnum" lang={klang}>
                  {kn ? toKnNum(next.date) : next.date}
                </dd>
              </div>
            )}
            <div>
              <dt lang={klang}>{t.whereLabel}</dt>
              <dd lang={klang}>
                {kn ? "ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನ, ದರ್ಸೈಟ್" : "Sri Krishna Temple, Darsait"}
              </dd>
              <dd className="hero-meta-sub" lang={klang}>{t.footerLocation}</dd>
            </div>
          </dl>
        </div>

        <div className="hero-visual">
          <div className="hero-frame">
            {/* The parallax layer is the INNER wrapper, not the frame. The frame
                is the clipped window and stays put; the photograph drifts inside
                it. `.hero-frame-inner` is inset -8% vertically for exactly this
                reason — that oversize is what stops the drift ever revealing a
                gap at the top or bottom edge. Moving the frame instead would
                slide the border and shadow with it and make the oversize
                pointless. This wrapper also carries no animation of its own, so
                the parallax transform cannot be overridden by one. */}
            <div className="hero-frame-inner" ref={photoRef} data-parallax>
              <img
                src="/gallery/OJ2026_DSC06494.webp"
                srcSet={gallerySrcSet("/gallery/OJ2026_DSC06494.webp")}
                sizes="(min-width: 1181px) 44vw, (min-width: 769px) 88vw, 100vw"
                alt={kn
                  ? "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ ೨೦೨೬ — ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನ, ಮಸ್ಕತ್"
                  : "Omkar Jnanamrutha 2026 at the Sri Krishna Temple, Muscat"}
                width="1400"
                height="933"
                fetchPriority="high"
                decoding="async"
              />
            </div>
            <p className="hero-caption">
              {kn ? "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ ೨೦೨೬" : "Omkar Jnanamrutha 2026"}
              <span aria-hidden="true"> · Sri Krishna Temple, Muscat</span>
            </p>
          </div>

          {/* The real logo, on a plaque that overlaps the photograph — and now
              genuinely the second parallax plane, at 11% against the photo's 6%.
              Below 769px the plaque leaves absolute positioning and joins the
              normal flow, where a translate would drag it across the copy, so
              responsive.css pins its transform back to none at that width. */}
          <div className="hero-plaque" ref={plaqueRef} data-parallax>
            {/* The logo keeps its own file, ratio and recognition; the thread is
                tied to it, not drawn through it. `.plaque-logo` is the wrapper the
                tie hangs from, so the tie starts at the image's real bottom edge
                wherever the plaque's padding puts it, at any breakpoint. */}
            <span className="plaque-logo">
              <img src="/omkar-logo.png" alt="" width="56" height="56" />
              <ThreadHeroTie />
            </span>
            <span>
              <b lang={klang}>{c.brandName}</b>
              <small>{kn ? "ಮಸ್ಕತ್, ಓಮನ್" : "Muscat, Oman"}</small>
            </span>
          </div>
        </div>
      </div>

      <p className="hero-scroll" aria-hidden="true">
        <span className="hero-scroll-line" />
        {c.heroScroll}
      </p>
    </section>
  );
}

/* --------------------------------------------------------------------------
   Next program — the single most useful thing on the homepage
   -------------------------------------------------------------------------- */
function NextProgram({ t, c, lang, next, onNavigate }) {
  const sectionRef = useRef(null);
  const mediaRef = useRef(null);
  // The stitch is measured against the real photograph, so it passes behind the
  // frame that is actually there, in whichever language is showing.
  useThreadStitch(sectionRef, mediaRef, [lang]);
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  return (
    <section className="section section-alt deck deck-devotion" ref={sectionRef}>
      <ThreadRail chapter="next-program" variant="knot" diya={0} />
      <ThreadStitch />
      <div className="shell">
        <div className="sec-head" data-stagger>
          <div data-reveal="up">
            <p className="eyebrow" lang={klang}>{c.homeNextEyebrow}</p>
            <Lines as="h2" lines={[t.nextProgram]} lang={klang} />
          </div>
          <a
            className="link-arrow sec-head-link"
            href={hrefFor("events")}
            onClick={(e) => { e.preventDefault(); onNavigate("events"); }}
            data-reveal="up"
            style={{ "--i": 1 }}
            lang={klang}
          >
            {t.allPrograms} <span className="arw" aria-hidden="true">→</span>
          </a>
        </div>

        {next ? (
          <article className="featured" data-reveal="mask">
            <div className="featured-media" ref={mediaRef}>
              <img
                src="/gallery/imga-sEgru_e_BFHf-5SY.webp"
                srcSet={gallerySrcSet("/gallery/imga-sEgru_e_BFHf-5SY.webp")}
                sizes="(min-width: 1025px) 46vw, 92vw"
                alt={kn ? "ಹರಿಕಥೆ — ಶ್ರೀಮತಿ ಅಮೃತ ನಾಯ್ಡು" : "Harikatha by Smt. Amrutha Naidu"}
                loading="lazy"
                decoding="async"
              />
            </div>
            <div className="featured-body">
              <div className="date-block tnum">
                <span className="d" lang={klang}>{kn ? toKnNum(next.day) : next.day}</span>
                <span className="m">{next.mon} {next.when.getFullYear()}</span>
              </div>
              <h3 lang={klang}>{next.title}</h3>
              <div className="facts">
                <p className="fact"><span className="k" lang={klang}>{t.whenLabel}</span><span className="tnum" lang={klang}>{next.date}</span></p>
                <p className="fact"><span className="k" lang={klang}>{t.whereLabel}</span><span lang={klang}>{next.venue}</span></p>
                {next.guest && (
                  <p className="fact">
                    <span className="k" lang={klang}>{kn ? "ಅತಿಥಿ" : "Guest"}</span>
                    <span lang={klang}>{/TBA/i.test(next.guest) ? t.tbaDate : next.guest}</span>
                  </p>
                )}
              </div>
              <div className="featured-actions">
                <a
                  className="btn btn-solid"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(next.venue)}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  lang={klang}
                >
                  {t.getDirections}
                </a>
                <a
                  className="btn btn-ghost"
                  href={hrefFor("events")}
                  onClick={(e) => { e.preventDefault(); onNavigate("events"); }}
                  lang={klang}
                >
                  {t.viewProgram}
                </a>
              </div>
            </div>
          </article>
        ) : (
          <p className="empty-note" data-reveal="up" lang={klang}>{t.noUpcoming}</p>
        )}
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------------
   What we do — the ONE sticky layered composition on the site
   --------------------------------------------------------------------------
   A sticky image plane on the left; three pillar blocks scroll past it on the
   right and each one swaps the image as it takes the stage. Used once, here,
   because a sticky section is a strong device and stops being one the third
   time you meet it.

   Cost: one IntersectionObserver over three elements. No scroll listener, no
   measurement per frame. */
const PILLARS = [
  { key: "pillarBhakti", body: "pillarBhaktiBody", img: "/gallery/F28A5437.webp",
    capEn: "Sri Anjaneya Pooja Mahotsava 2023 — Muscat",
    capKn: "ಶ್ರೀ ಆಂಜನೇಯ ಪೂಜಾ ಮಹೋತ್ಸವ ೨೦೨೩ — ಮಸ್ಕತ್" },
  { key: "pillarCulture", body: "pillarCultureBody", img: "/gallery/LIR09963.webp",
    capEn: "Omkar Naadamrutha 2024 — an evening of devotional music",
    capKn: "ಓಂಕಾರ ನಾದಾಮೃತ ೨೦೨೪ — ಭಕ್ತಿ ಸಂಗೀತದ ಸಂಜೆ" },
  { key: "pillarCommunity", body: "pillarCommunityBody", img: "/gallery/Blog-10.webp",
    capEn: "Omkar Naadamrutha 2024 — felicitating the artists",
    capKn: "ಓಂಕಾರ ನಾದಾಮೃತ ೨೦೨೪ — ಕಲಾವಿದರ ಸನ್ಮಾನ" },
];

function WhatWeDo({ t, c, lang }) {
  const sectionRef = useRef(null);
  const columnRef = useRef(null);
  const strandRef = useRef(null);
  // Measured from a real strand, so the spine sits where the strands actually
  // begin rather than where a calculation about the grid says they should.
  useThreadSplit(sectionRef, columnRef, strandRef, [lang]);
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  const [active, setActive] = useState(0);
  const refs = useRef([]);
  const reduce = usePrefersReducedMotion();

  useEffect(() => {
    if (reduce || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          // The block nearest the middle of the viewport owns the sticky plane.
          if (e.isIntersecting) setActive(Number(e.target.dataset.index));
        }
      },
      { rootMargin: "-45% 0px -45% 0px", threshold: 0 }
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [reduce, lang]);

  return (
    <section className="section deck deck-heritage" id="what-we-do" ref={sectionRef}>
      {/* The thread crosses the empty band under the section head, descends the
          grid gap as a spine, and branches three strands onto the three pillar
          headings. The ~10% logo watermark that used to sit behind this copy is
          gone: the emblem belongs in the hero and the closing deck only. */}
      <ThreadRail chapter="what-we-do" variant="wave" diya={1} />
      <ThreadCross edge="top" />
      <ThreadSpine />
      <ThreadCross edge="bottom" />
      <div className="shell">
        <div className="sec-head" data-stagger>
          <div data-reveal="up">
            <p className="eyebrow" lang={klang}>{c.homeWhatEyebrow}</p>
            <Lines as="h2" lines={[t.whatWeDo]} lang={klang} />
          </div>
          <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={klang}>{t.whatWeDoIntro}</p>
        </div>

        <div className="sticky-split">
          <div className="sticky-plane">
            <div className="sticky-stack">
              {PILLARS.map((p, i) => (
                <figure
                  key={p.key}
                  className={i === active ? "sticky-frame is-active" : "sticky-frame"}
                  data-active={i === active ? "true" : undefined}
                  aria-hidden={i !== active}
                >
                  <img
                    src={p.img}
                    srcSet={gallerySrcSet(p.img)}
                    sizes="(min-width: 1025px) 44vw, 92vw"
                    alt={kn ? p.capKn : p.capEn}
                    loading="lazy"
                    decoding="async"
                  />
                  <figcaption lang={klang}>{kn ? p.capKn : p.capEn}</figcaption>
                </figure>
              ))}
            </div>
          </div>

          <div className="sticky-scroll" ref={columnRef}>
            {PILLARS.map((p, i) => (
              <article
                key={p.key}
                className="pillar-block"
                data-index={i}
                ref={(el) => { refs.current[i] = el; }}
                data-reveal="right"
                style={{ "--i": i }}
              >
                {/* A second copy of this pillar's photograph, shown ONLY below
                    1025px. At that width the sticky plane is switched off, and
                    hiding it without a replacement would delete the images from
                    the section entirely. The duplicate costs no extra download
                    — same src, so it is one cached resource — and it is hidden
                    from assistive tech on desktop where the sticky plane carries
                    the same alt text. */}
                <figure className="pillar-figure" aria-hidden="true">
                  <img
                    src={p.img}
                    srcSet={gallerySrcSet(p.img)}
                    sizes="(min-width: 1025px) 1px, 92vw"
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                </figure>
                <span className="pillar-index tnum" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                {/* The strand lives INSIDE the heading it ends on, so it cannot
                    miss it — the specific fault v1 had, where nodes sat at
                    hard-coded percentages of page height and drifted away from
                    the real sections, worse in taller Kannada. */}
                <h3 lang={klang}>
                  {t[p.key]}
                  <ThreadStrand index={i} innerRef={i === 0 ? strandRef : undefined} />
                </h3>
                <p lang={klang}>{t[p.body]}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------------
   Watch — the three real playlists
   -------------------------------------------------------------------------- */
function Watch({ t, c, lang }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  return (
    <section className="section section-alt deck deck-music">
      <ThreadRail chapter="watch" variant="long" diya={2} />
      <div className="shell">
        <div className="sec-head" data-stagger>
          <div data-reveal="up">
            <p className="eyebrow" lang={klang}>{c.homeWatchEyebrow}</p>
            <Lines as="h2" lines={[t.watchTitle]} lang={klang} />
          </div>
          <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={klang}>{t.watchSub}</p>
        </div>

        <div className="stacks" data-stagger>
          {PROGRAM_PLAYLISTS.map((p, i) => (
            <a
              key={p.id}
              className="stack card-lift"
              href={playlistUrl(p.playlistId)}
              target="_blank"
              rel="noreferrer noopener"
              data-reveal="up"
              style={{ "--i": i }}
            >
              <span className="stack-kicker label" lang={klang}>{t.stackKicker}</span>
              <span className="stack-name display" lang={klang}>{kn ? p.nameKn : p.nameEn}</span>
              <span className="stack-go" aria-hidden="true">
                <PlayGlyph /> <span className="label">{kn ? "ತೆರೆಯಿರಿ" : "Open"}</span>
              </span>
            </a>
          ))}
        </div>

        {/* Honest about the sandbox: no key, so no fetched thumbnails. The real
            app shows the newest video from each playlist here. */}
        <p className="fine-note" data-reveal="up" lang={klang}>{c.watchNote}</p>
        <p className="fine-note fine-note--muted" data-reveal="up" lang={klang}>{c.watchEmpty}</p>
      </div>
    </section>
  );
}

function PlayGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.2v13.6L19 12 8 5.2Z" />
    </svg>
  );
}

/* --------------------------------------------------------------------------
   Gallery strip — a teaser that leads to the real destination
   -------------------------------------------------------------------------- */
function GalleryStrip({ t, c, lang, gallery, onNavigate }) {
  const sectionRef = useRef(null);
  const leadRef = useRef(null);
  // The second of the two photo tie-ins: through the lead tile of the strip.
  useThreadStitch(sectionRef, leadRef, [lang]);
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  // Six tiles, matching production's STRIP_SIZE (src/utils/gallery.js:124).
  const strip = gallery.slice(0, 6);

  return (
    <section className="section deck deck-community" ref={sectionRef}>
      <ThreadRail chapter="gallery" variant="loop" />
      <ThreadStitch />
      <div className="shell">
        <div className="sec-head" data-stagger>
          <div data-reveal="up">
            <p className="eyebrow" lang={klang}>{c.homeGalleryEyebrow}</p>
            <Lines as="h2" lines={[t.fromOurGallery]} lang={klang} />
          </div>
          <a
            className="link-arrow sec-head-link"
            href={hrefFor("gallery")}
            onClick={(e) => { e.preventDefault(); onNavigate("gallery"); }}
            data-reveal="up"
            style={{ "--i": 1 }}
            lang={klang}
          >
            {t.viewGallery} <span className="arw" aria-hidden="true">→</span>
          </a>
        </div>

        <div className="strip" data-stagger="fast">
          {strip.map((g, i) => (
            <button
              key={g.id}
              type="button"
              className={i === 0 ? "strip-tile strip-lead" : "strip-tile"}
              ref={i === 0 ? leadRef : undefined}
              onClick={() => onNavigate("gallery")}
              data-reveal="mask"
              style={{ "--i": i }}
              aria-label={`${t.viewGallery}: ${g.caption}`}
            >
              <img
                src={g.src}
                srcSet={gallerySrcSet(g.src)}
                sizes={i === 0 ? REDESIGN_SIZES.stripLead : REDESIGN_SIZES.stripSmall}
                alt={g.caption}
                loading="lazy"
                decoding="async"
              />
              <span className="strip-cap" lang={klang}>{g.caption}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}


/* --------------------------------------------------------------------------
   Deck 5 — Events and participation
   --------------------------------------------------------------------------
   The plainest composition on the page, on purpose. The brief is explicit that
   event information must stay easy to read and interact with, so this deck gets
   no imagery and no choreography of its own: three rows of real dates and real
   titles, and one link onward to the full route. The thread passes beside it
   and the station node marks it. */
function EventsTeaser({ t, c, lang, events, onNavigate }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcoming = events
    .map((e) => ({ ...e, when: new Date(e.date + "T00:00:00") }))
    .filter((e) => e.when >= today)
    .sort((a, b) => a.when - b.when)
    .slice(0, 3);

  return (
    <section className="section section-alt deck deck-events">
      {/* The plainest deck gets the smallest amplitude: the thread passes beside
          the dates without competing with them. */}
      <ThreadRail chapter="events" variant="steady" />
      <div className="shell">
        <div className="sec-head" data-stagger>
          <div data-reveal="up">
            <p className="eyebrow" lang={klang}>{c.homeEventsEyebrow}</p>
            <Lines as="h2" lines={[t.upcomingPrograms]} lang={klang} />
          </div>
          <a
            className="link-arrow sec-head-link"
            href={hrefFor("events")}
            onClick={(e) => { e.preventDefault(); onNavigate("events"); }}
            data-reveal="up"
            style={{ "--i": 1 }}
            lang={klang}
          >
            {t.allPrograms} <span className="arw" aria-hidden="true">→</span>
          </a>
        </div>

        {upcoming.length > 0 ? (
          <div className="deck-events-list" data-stagger>
            {upcoming.map((e, i) => (
              <article className="deck-event" key={e.id} data-reveal="up" style={{ "--i": i }}>
                <span className="tnum" lang={klang}>{e.date}</span>
                <h3 lang={klang}>{e.title}</h3>
                <a
                  className="link-arrow"
                  href={hrefFor("events")}
                  onClick={(ev) => { ev.preventDefault(); onNavigate("events"); }}
                  lang={klang}
                >
                  {t.viewProgram} <span className="arw" aria-hidden="true">→</span>
                </a>
              </article>
            ))}
          </div>
        ) : (
          <p className="empty-note" data-reveal="up" lang={klang}>{t.noUpcoming}</p>
        )}
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------------
   Closing composition — where the thread resolves
   --------------------------------------------------------------------------
   The spiral in the SVG ends on the emblem, and the emblem is really here: same
   file, original ratio, small enough to be an ending rather than a second hero.
   Two ways onward, then the footer takes over as the final chapter. */
function Closing({ t, c, lang, onNavigate }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  return (
    <section className="deck-close">
      {/* One calm sweep, not a spiral — the thread is handing over to the footer,
          where it resolves onto the wordmark. */}
      <ThreadRail chapter="closing" variant="calm" />
      <span className="deck-mark" aria-hidden="true">
        <img src="/omkar-logo.png" alt="" width="116" height="116" decoding="async" />
      </span>
      <div className="shell">
        <div className="deck-close-inner" data-stagger>
          <p className="eyebrow" data-reveal="up" lang={klang}>{c.closingEyebrow}</p>
          <Lines as="h2" lines={c.closingTitle} lang={klang} />
          <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={klang}>{c.closingLede}</p>
          <div className="deck-close-ctas" data-reveal="up" style={{ "--i": 2 }}>
            <a
              className="btn btn-solid"
              href={hrefFor("about")}
              onClick={(e) => { e.preventDefault(); onNavigate("about"); }}
              lang={klang}
            >
              {t.contactUs}
            </a>
            <a
              className="btn btn-ghost"
              href={hrefFor("events")}
              onClick={(e) => { e.preventDefault(); onNavigate("events"); }}
              lang={klang}
            >
              {t.allPrograms}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
