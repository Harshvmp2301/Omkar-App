import { useRef } from "react";
import { TABS, hrefFor } from "../router.js";
import { ThreadFooter } from "./Thread.jsx";
import { useThreadFooter } from "../hooks/useMotion.js";

/* ==========================================================================
   Footer
   --------------------------------------------------------------------------
   Every link here is a real one, taken from the production footer at
   src/App.jsx:765-871 — including the two blogspot destinations, which are easy
   to get wrong: the blog is omkarsamithi.blogspot.com and feedback is
   omkarfeedback.blogspot.com, and neither is the apex domain.

   The closing gesture is an oversized wordmark clipped by its own container.
   It is the one piece of ornament in the footer, it costs one text node, and it
   gives the page a deliberate ending instead of trailing off. Clipping is done
   with overflow on the wrapper plus a vw-clamped size, so it can never become a
   source of horizontal overflow on a narrow phone.
   ========================================================================== */

const SOCIALS = [
  ["YouTube", "https://www.youtube.com/@OmkarSamithi"],
  ["Facebook", "https://www.facebook.com/groups/omkarsamithi/"],
  ["Instagram", "https://www.instagram.com/omkarsamithi/"],
];

export default function Footer({ t, c, lang, onNavigate, onJump, venue, threaded = false }) {
  /* The thread's last chapter. Only the homepage carries the thread, so only the
     homepage's footer resolves it; the other three routes keep the footer exactly
     as it was. Measured because the wordmark's offset is a fact about the layout
     (and a different fact in Kannada), not a constant. */
  const footerRef = useRef(null);
  const wordmarkRef = useRef(null);
  useThreadFooter(footerRef, wordmarkRef, [lang, threaded]);

  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  const labels = { hub: t.contentHub, events: t.events, gallery: t.galleryTab, about: t.aboutTab };

  const go = (next) => (e) => {
    e.preventDefault();
    onNavigate(next);
  };

  /* Two of these links go to a SECTION of a page rather than to the page: the
     festival calendar on Events, and the contact block on About. The router
     cannot address a fragment — location.hash is already the route — and the
     destination page is not mounted until App has finished its delayed swap, so
     the footer hands the request up (App.jumpTo) instead of waiting on frames.
     An earlier version did wait, with a nested requestAnimationFrame, and in a
     real browser it navigated and then left the visitor at the top of the page.

     These stay <button>s, not <a href="#/events#festivals">: that URL does not
     exist here, and an anchor pointing nowhere is worse than a button that
     works. `onJump` is optional so the SSR harness and the component tests, which
     render the footer without it, still exercise the plain-navigation path. */
  const jump = (route, id) => () => (onJump ? onJump(route, id) : onNavigate(route));

  return (
    <footer className="footer" ref={footerRef}>
      {threaded ? <ThreadFooter /> : null}
<div className="shell">
  {/* ---- the brand band ------------------------------------------------
      §6 puts the real logo "beside or above" the wordmark, and the grid
      "above it" as four columns. The brand used to be the grid's first
      column, which left the grid with only three link columns and made the
      footer taller than any of them needed. It is a horizontal band now:
      logo, name, org line and the greeting the Samithi signs with. */}
  <div className="footer-brand" data-reveal="up">
    <img src="/omkar-logo.png" alt="" width="52" height="52" />
    <div className="footer-brand-text">
      <p className="footer-name display" lang={klang}>{c.brandName}</p>
      <p className="footer-org" lang={klang}>{t.footerOrgLine}</p>
    </div>
    {/* A real line from content.js — the greeting the Samithi signs with. */}
    <p className="footer-pranaams" lang={klang}>{t.pranaams}</p>
  </div>

  {/* ---- §6's four columns: Navigate / Programmes / Contact / Follow ----
      Every destination already existed in this footer or in the pages; what
      changed is the grouping, and nothing is invented.

      Two entries are BUTTONS, not anchors, and that is deliberate. This app
      is a hash router — `location.hash` IS the route — so there is no such
      address as "#/about#contact": a fragment cannot be appended to a hash
      route and resolved by anything. An <a> with no real destination is what
      the static gates forbid, so an in-page jump is a button that navigates
      and then scrolls. Real URLs (mailto, maps, blogspot, the three
      socials) stay anchors: middle-clickable and copyable. */}
  <div className="footer-grid" data-stagger>
    <nav className="footer-col" aria-label={t.footerExplore} data-reveal="up" style={{ "--i": 1 }}>
      <h2 className="footer-col-title label" lang={klang}>{t.footerExplore}</h2>
      <ul>
        {TABS.map((id) => (
          <li key={id}>
            <a href={hrefFor(id)} onClick={go(id)} lang={klang}>{labels[id]}</a>
          </li>
        ))}
      </ul>
    </nav>

    <nav className="footer-col" aria-label={t.allPrograms} data-reveal="up" style={{ "--i": 2 }}>
      <h2 className="footer-col-title label" lang={klang}>{t.allPrograms}</h2>
      <ul>
        <li><a href={hrefFor("events")} onClick={go("events")} lang={klang}>{t.upcomingPrograms}</a></li>
        {/* Both are real named programmes from content.js
            (t.voicesProgramScholars / t.voicesProgramArtists), and the
            festival calendar is the real computed one at #festivals. */}
        <li><a href={hrefFor("events")} onClick={go("events")} lang={klang}>{t.voicesProgramScholars}</a></li>
        <li><a href={hrefFor("events")} onClick={go("events")} lang={klang}>{t.voicesProgramArtists}</a></li>
        <li>
          <button type="button" className="footer-jump" onClick={jump("events", "festivals")} lang={klang}>
            {t.festivalCalendar}
          </button>
        </li>
      </ul>
    </nav>

    <nav className="footer-col" aria-label={t.contactUs} data-reveal="up" style={{ "--i": 3 }}>
      <h2 className="footer-col-title label" lang={klang}>{t.contactUs}</h2>
      <ul>
        <li>
          <a href={`mailto:${t.contactEmail}`}>
            <span className="label" lang={klang}>{t.footerEmail}</span>
            <span className="footer-mail">{t.contactEmail}</span>
          </a>
        </li>
        <li>
          {/* DEFECT FIX: this read c.contactEmailAlt, which does not exist — the
              alternate address is in the translations table, t.contactEmailAlt
              (content.js en:48 / kn:273). The build passed anyway and the SSR
              harness passed too, because a missing key renders as the string
              "undefined"; only a real browser showed mailto:undefined. */}
          <a href={`mailto:${t.contactEmailAlt}`}>
            <span className="footer-mail">{t.contactEmailAlt}</span>
          </a>
        </li>
        <li>
          <button type="button" className="footer-jump" onClick={jump("about", "contact")} lang={klang}>
            {t.feedbackForm}
          </button>
        </li>
        <li>
          <a
            className="link-arrow footer-directions"
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue || t.footerLocation)}`}
            target="_blank"
            rel="noreferrer noopener"
            lang={klang}
          >
            {t.getDirections} <span className="arw" aria-hidden="true">→</span>
          </a>
        </li>
      </ul>
    </nav>

    <nav className="footer-col" aria-label={t.footerConnect} data-reveal="up" style={{ "--i": 4 }}>
      <h2 className="footer-col-title label" lang={klang}>{t.footerConnect}</h2>
      <ul>
        {SOCIALS.map(([name, url]) => (
          <li key={name}>
            <a href={url} target="_blank" rel="noreferrer noopener">{name}</a>
          </li>
        ))}
        <li>
          <a href="https://omkarsamithi.blogspot.com/" target="_blank" rel="noreferrer noopener" lang={klang}>
            {t.footerBlog}
          </a>
        </li>
        <li>
          <a href="https://omkarfeedback.blogspot.com/" target="_blank" rel="noreferrer noopener" lang={klang}>
            {t.footerFeedback}
          </a>
        </li>
      </ul>
    </nav>
  </div>

  {/* The venue stays, because it is real content and dropping it would lose
      the one address the Samithi has. It is a band under the columns rather
      than a fifth column, so the grid is exactly the four §6 names. */}
  <p className="footer-venue" data-reveal="up" lang={klang}>{venue || t.footerLocation}</p>
</div>

{/* ---- §6's one animated detail --------------------------------------
    A single diya flame carrying the SAME 3.4s `flicker` keyframes, the same
    `--diya-glow-rgb` token and the same `transform-origin: center bottom` as
    the hero's lamps and the thread's flames: one visual language for fire, in
    three places, at three sizes. `data-motion-gate` means useMotionGates only
    lets it run while the footer is actually on screen, so an infinite
    animation never burns compositor frames nobody can see. */}
<div className="footer-flame-row" data-motion-gate aria-hidden="true">
  <span className="footer-flame" />
</div>

      {/* The closing wordmark. Both scripts, because the organisation is
          bilingual and the Kannada name is the one its members use. */}
      <div className="footer-wordmark" aria-hidden="true" ref={wordmarkRef}>
        <span className="footer-wordmark-kn" lang="kn">ಓಂಕಾರ ಸಮಿತಿ</span>
        <span className="footer-wordmark-en">OMKAR SAMITHI</span>
      </div>

      <div className="shell">
        <div className="footer-base">
          <span lang={klang}>© {t.appName} · {t.footerLocation}</span>
          <span className="footer-proto" lang={klang}>{c.footerNote}</span>
          <button
            type="button"
            className="to-top"
            onClick={() =>
              window.scrollTo({
                top: 0,
                // Honour reduced motion here too — a smooth scroll IS motion.
                behavior:
                  typeof window.matchMedia === "function" &&
                  window.matchMedia("(prefers-reduced-motion: reduce)").matches
                    ? "auto"
                    : "smooth",
              })
            }
            lang={klang}
          >
            ↑ {t.backToTop}
          </button>
        </div>
      </div>
    </footer>
  );
}
