# Omkar Samithi — Redesign Prototype: complete source

Every code file in `review/PROTOTYPE/`, concatenated for reading in one place.
Generated 2026-12-15. This is prototype source only — it contains **no change to
the authoritative repository**, and it is not a patch.

Binary assets (27 files in `public/`: the 8 gallery photographs at three widths,
the logo and the icons) are not reproduced here; they are in the accompanying zip.

| # | File | Lines |
|---|---|---|
| 1 | `src/App.jsx` | 153 |
| 2 | `src/components/Footer.jsx` | 142 |
| 3 | `src/components/Nav.jsx` | 193 |
| 4 | `src/components/ui/Lines.jsx` | 31 |
| 5 | `src/components/ui/PageHeader.jsx` | 32 |
| 6 | `src/components/ui/Reveal.jsx` | 37 |
| 7 | `src/components/ui/SectionHead.jsx` | 24 |
| 8 | `src/content.js` | 452 |
| 9 | `src/copy.js` | 138 |
| 10 | `src/gallery-srcset.js` | 81 |
| 11 | `src/hooks/useMotion.js` | 244 |
| 12 | `src/main.jsx` | 15 |
| 13 | `src/pages/About.jsx` | 241 |
| 14 | `src/pages/Events.jsx` | 198 |
| 15 | `src/pages/Gallery.jsx` | 145 |
| 16 | `src/pages/Home.jsx` | 460 |
| 17 | `src/router.js` | 81 |
| 18 | `src/styles/base.css` | 304 |
| 19 | `src/styles/components.css` | 564 |
| 20 | `src/styles/motion.css` | 300 |
| 21 | `src/styles/pages.css` | 359 |
| 22 | `src/styles/responsive.css` | 196 |
| 23 | `src/styles/tokens.css` | 166 |
| 24 | `index.html` | 58 |
| 25 | `vite.config.js` | 14 |
| 26 | `package.json` | 10 |

Total: 4638 lines across 26 files.

---

## `src/App.jsx`

```jsx
import { useEffect, useRef, useState } from "react";
import { translations } from "./content.js";
import { proto } from "./copy.js";
import { useRoute, TABS } from "./router.js";
import { useReveal, usePrefersReducedMotion } from "./hooks/useMotion.js";
import Nav from "./components/Nav.jsx";
import Footer from "./components/Footer.jsx";
import Home from "./pages/Home.jsx";
import Events from "./pages/Events.jsx";
import Gallery from "./pages/Gallery.jsx";
import About from "./pages/About.jsx";

/* ==========================================================================
   Shell
   --------------------------------------------------------------------------
   Holds the three pieces of state the whole app shares — route, language, theme
   — and renders one page at a time.

   The four public tabs are production's, from src/utils/route.js, and the labels
   are production's, from Header.jsx:21-24. Contact is not a fifth tab: it is a
   section of About, which is where route.js sends "#/contact".

   Theme and language persist to localStorage on THIS preview origin only. That
   is a local write, not a production setting, and no service worker is
   registered here, so the installed PWA and its omkar-cache-v5 cache are
   untouched. Production already has src/hooks/useLocalStorage.js doing the same
   job with JSON encoding — a real implementation should use that hook rather
   than this inline version.
   ========================================================================== */

const THEME_KEY = "omkar-proto-theme";
const LANG_KEY = "omkar-proto-lang";

function initial(key, fallback) {
  try {
    return window.localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

/** How long the outgoing page is on screen before the swap. Short on purpose:
 *  a transition that makes navigation feel delayed is worse than none. */
const LEAVE_MS = 140;

export default function App() {
  const [theme, setTheme] = useState(() => initial(THEME_KEY, "dark"));
  const [lang, setLang] = useState(() => initial(LANG_KEY, "en"));
  const [tab, navigate] = useRoute();
  const reduce = usePrefersReducedMotion();

  // The page currently painted, which lags `tab` by LEAVE_MS so the outgoing page
  // can finish its exit animation instead of being cut off mid-frame.
  const [shown, setShown] = useState(tab);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);

  useEffect(() => {
    if (tab === shown) return undefined;
    if (reduce) {
      setShown(tab);
      return undefined;
    }
    setLeaving(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setShown(tab);
      setLeaving(false);
    }, LEAVE_MS);
    return () => window.clearTimeout(timer.current);
  }, [tab, shown, reduce]);

  // A new page starts at its top. Production does the same (App.jsx:139 — "Tabs
  // are separate pages: keeping the old scroll position would land the visitor
  // halfway down a page they have not seen").
  useEffect(() => {
    // Instant, never smooth: a smooth scroll on every navigation makes tab
    // changes feel slow, and on the route you just came from it animates past
    // content the visitor has already seen.
    window.scrollTo(0, 0);
  }, [shown]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#14090E" : "#F7F4EC");
    try { window.localStorage.setItem(THEME_KEY, theme); } catch { /* private mode */ }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try { window.localStorage.setItem(LANG_KEY, lang); } catch { /* as above */ }
  }, [lang]);

  // Document metadata follows language and active tab, as production's does.
  useEffect(() => {
    const t = translations[lang];
    const labels = { hub: t.contentHub, events: t.events, gallery: t.galleryTab, about: t.aboutTab };
    const page = labels[tab];
    // A tab title should not shout, so only the app name is capitalised.
    document.title = tab === "hub" ? `${t.appNamePlain} — ${t.tagline}` : `${page} · ${t.appNamePlain}`;
  }, [tab, lang]);

  // Re-scan for reveal targets when the page or the language changes: both
  // replace the text nodes, and anything not yet revealed must still be observed.
  useReveal([shown, lang]);

  const t = translations[lang];
  const c = proto[lang];
  const events = t.eventsList || [];
  const gallery = t.galleryItems || [];
  const festivals = t.festivalList || [];
  const voices = t.voices || [];

  // The venue of the NEXT program, not the first entry in the curated list —
  // production made exactly this fix (App.jsx:833-844), because a program held
  // somewhere else would otherwise send visitors to the old address.
  const venue = (() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const next = events
      .map((e) => ({ ...e, when: new Date(e.date + "T00:00:00") }))
      .filter((e) => e.when >= today)
      .sort((a, b) => a.when - b.when)[0];
    return next?.venue || events[0]?.venue || t.footerLocation;
  })();

  const props = { t, c, lang, onNavigate: navigate };

  return (
    <>
      <span className="ground-wash" aria-hidden="true" />
      <span className="ground-grain" aria-hidden="true" />

      <Nav {...props} tab={tab} theme={theme} onTheme={() => setTheme((v) => (v === "dark" ? "light" : "dark"))} />

      <main id="main" className={leaving ? "main is-leaving" : "main"}>
        {shown === "hub" && <Home {...props} events={events} gallery={gallery} />}
        {shown === "events" && <Events {...props} events={events} festivals={festivals} />}
        {shown === "gallery" && <Gallery {...props} items={gallery} />}
        {shown === "about" && <About {...props} voices={voices} />}
      </main>

      <Footer {...props} venue={venue} />

      {/* Small, fixed, and clearly not part of the design, so this preview can
          never be mistaken for the production site. */}
      <div className="proto-flag" aria-hidden="true">{c.protoFlag}</div>
    </>
  );
}

export { TABS };
```

## `src/components/Footer.jsx`

```jsx
import { TABS, hrefFor } from "../router.js";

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

export default function Footer({ t, c, lang, onNavigate, venue }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  const labels = { hub: t.contentHub, events: t.events, gallery: t.galleryTab, about: t.aboutTab };

  const go = (next) => (e) => {
    e.preventDefault();
    onNavigate(next);
  };

  return (
    <footer className="footer">
      <div className="shell">
        <div className="footer-grid" data-stagger>
          <div className="footer-brand" data-reveal="up">
            <img src="/omkar-logo.png" alt="" width="52" height="52" />
            <p className="footer-name display" lang={klang}>{c.brandName}</p>
            <p className="footer-org" lang={klang}>{t.footerOrgLine}</p>
            {/* A real line from content.js — the greeting the Samithi signs with. */}
            <p className="footer-pranaams" lang={klang}>{t.pranaams}</p>
          </div>

          <nav className="footer-col" aria-label={t.footerExplore} data-reveal="up" style={{ "--i": 1 }}>
            <h2 className="footer-col-title label" lang={klang}>{t.footerExplore}</h2>
            <ul>
              {TABS.map((id) => (
                <li key={id}>
                  <a href={hrefFor(id)} onClick={go(id)} lang={klang}>{labels[id]}</a>
                </li>
              ))}
              {/* Contact is not a route: production merged it into About, and
                  route.js still resolves the legacy "#/contact" there. */}
              <li>
                <a href={`${hrefFor("about")}`} onClick={go("about")} lang={klang}>
                  {t.contactUs}
                </a>
              </li>
            </ul>
          </nav>

          <nav className="footer-col" aria-label={t.footerConnect} data-reveal="up" style={{ "--i": 2 }}>
            <h2 className="footer-col-title label" lang={klang}>{t.footerConnect}</h2>
            <ul>
              <li>
                <a href={`mailto:${t.contactEmail}`}>
                  <span className="label" lang={klang}>{t.footerEmail}</span>
                  <span className="footer-mail">{t.contactEmail}</span>
                </a>
              </li>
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

          <div className="footer-col" data-reveal="up" style={{ "--i": 3 }}>
            <h2 className="footer-col-title label" lang={klang}>
              {kn ? "ಸ್ಥಳ" : "Where we meet"}
            </h2>
            <p className="footer-venue" lang={klang}>{venue || t.footerLocation}</p>
            <a
              className="link-arrow footer-directions"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue || t.footerLocation)}`}
              target="_blank"
              rel="noreferrer noopener"
              lang={klang}
            >
              {t.getDirections} <span className="arw" aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </div>

      {/* The closing wordmark. Both scripts, because the organisation is
          bilingual and the Kannada name is the one its members use. */}
      <div className="footer-wordmark" aria-hidden="true">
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
```

## `src/components/Nav.jsx`

```jsx
import { useEffect, useRef, useState } from "react";
import { TABS, hrefFor } from "../router.js";
import { useScrolled, useScrollProgress } from "../hooks/useMotion.js";

/**
 * Primary navigation.
 *
 * The four real tabs, in production's order, with production's labels
 * (Header.jsx:21-24 → t.contentHub / t.events / t.galleryTab / t.aboutTab).
 * Contact is not a fifth tab: production merged it into About, and route.js still
 * resolves the legacy "#/contact" there, so the footer links to it as an anchor
 * inside the About page instead of inventing a route that does not exist.
 *
 * Three behaviours worth naming:
 *   - the bar condenses on scroll (76px → 64px) by swapping a class, not by
 *     animating height, so nothing reflows mid-scroll;
 *   - there is no backdrop-filter. A continuously blurred fixed layer is
 *     recomposited every scroll frame, which is the cost that makes iOS Safari
 *     drop frames. A 94%-opaque ground plus a hairline reads the same;
 *   - the reading-progress hairline is a transform, never a width.
 */
export default function Nav({ t, c, lang, tab, onNavigate, theme, onTheme }) {
  const solid = useScrolled(28);
  const progress = useScrollProgress();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef(null);

  const labels = {
    hub: t.contentHub,
    events: t.events,
    gallery: t.galleryTab,
    about: t.aboutTab,
  };

  // A route change closes the drawer; so does Escape, which also returns focus
  // to the button that opened it.
  useEffect(() => setOpen(false), [tab]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const go = (next) => (e) => {
    e.preventDefault();
    onNavigate(next);
  };

  return (
    <>
      <a className="skip-link" href="#main">
        {lang === "kn" ? "ವಿಷಯಕ್ಕೆ ಹೋಗಿ" : "Skip to content"}
      </a>

      <header className={solid ? "nav is-solid" : "nav"} style={{ "--p": progress }}>
        <div className="nav-inner">
          <a
            className="brand"
            href={hrefFor("hub")}
            onClick={go("hub")}
            aria-label={c.brandName}
          >
            {/* The real logo file. Never a text approximation. */}
            <img src="/omkar-logo.png" alt="" width="38" height="38" />
            <span className="brand-text">
              <span className="brand-name" lang={lang === "kn" ? "kn" : undefined}>
                {c.brandName}
              </span>
              <span className="brand-sub">
                {lang === "kn" ? "ಮಸ್ಕತ್ · ಓಮನ್" : "Muscat · Oman"}
              </span>
            </span>
          </a>

          <nav className="nav-tabs" aria-label="Primary">
            {TABS.map((id) => (
              <a
                key={id}
                className="nav-link"
                href={hrefFor(id)}
                onClick={go(id)}
                aria-current={tab === id ? "page" : undefined}
                lang={lang === "kn" ? "kn" : undefined}
              >
                {labels[id]}
              </a>
            ))}
          </nav>

          <div className="nav-tools">
            <button
              type="button"
              className="tool-btn"
              onClick={() => onNavigate(tab)}
              aria-label={t.toggleLanguage}
              title={t.toggleLanguage}
            >
              {/* The button shows the language you will switch TO. */}
              <span lang={lang === "kn" ? undefined : "kn"}>
                {lang === "kn" ? "EN" : "ಕನ್ನಡ"}
              </span>
            </button>

            <button
              type="button"
              className="tool-btn tool-btn--icon"
              onClick={onTheme}
              aria-label={theme === "dark" ? t.themeToLight : t.themeToDark}
              title={theme === "dark" ? t.themeToLight : t.themeToDark}
            >
              <ThemeIcon theme={theme} />
            </button>

            <button
              type="button"
              ref={toggleRef}
              className="tool-btn nav-burger"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls="nav-drawer"
              aria-label={open ? t.closeMenu : t.openMenu}
            >
              <BurgerIcon open={open} />
            </button>
          </div>
        </div>

        <span className="nav-progress" aria-hidden="true" />
      </header>

      {/* The drawer. Transforms and opacity only — height is never animated, so
          opening it cannot shift the page. */}
      <div id="nav-drawer" className={open ? "drawer is-open" : "drawer"} aria-hidden={!open}>
        <nav className="drawer-tabs" aria-label={t.appName}>
          {TABS.map((id, i) => (
            <a
              key={id}
              href={hrefFor(id)}
              onClick={go(id)}
              aria-current={tab === id ? "page" : undefined}
              tabIndex={open ? 0 : -1}
              lang={lang === "kn" ? "kn" : undefined}
              style={{ "--i": i }}
            >
              <span className="drawer-index tnum" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              {labels[id]}
            </a>
          ))}
        </nav>
        {/* Contact lives inside About in production, so it is offered as a jump
            into that page rather than as a route of its own. */}
        <a
          className="drawer-contact"
          href={hrefFor("about")}
          onClick={go("about")}
          tabIndex={open ? 0 : -1}
          lang={lang === "kn" ? "kn" : undefined}
        >
          {t.contactUs} <span aria-hidden="true">→</span>
        </a>
      </div>
    </>
  );
}

function ThemeIcon({ theme }) {
  return theme === "dark" ? (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="12" cy="12" r="4.1" />
      <path d="M12 2.4v2.3M12 19.3v2.3M2.4 12h2.3M19.3 12h2.3M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M18.8 5.2l-1.7 1.7M6.9 17.1l-1.7 1.7" strokeLinecap="round" />
    </svg>
  ) : (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M20.2 14.4A8.4 8.4 0 0 1 9.6 3.8a8.5 8.5 0 1 0 10.6 10.6Z" strokeLinejoin="round" />
    </svg>
  );
}

function BurgerIcon({ open }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M3.5 8.5h17M3.5 15.5h17" />}
    </svg>
  );
}
```

## `src/components/ui/Lines.jsx`

```jsx
/**
 * Lines — the line-mask headline.
 *
 * Each line is authored, not measured. Splitting text into visual lines needs a
 * layout read per resize and gets Kannada wrong, where a syllable can be longer
 * than the Latin word it replaces; an authored break is cheaper and is better art
 * direction, because the break is then a decision rather than an accident.
 *
 * Accessibility: the words stay in the DOM in reading order inside a single
 * heading element, so a screen reader announces the whole line naturally. The
 * clips are `overflow: hidden` on decorative wrappers, not separate elements, and
 * no text is replaced by an image or an aria-hidden duplicate.
 */
export default function Lines({ as: Tag = "h2", lines, lang, className = "", accentLast = true, ...rest }) {
  return (
    <Tag className={`lines ${className}`} data-reveal="lines" lang={lang} {...rest}>
      {lines.map((line, i) => {
        const isLast = i === lines.length - 1;
        // The accent word is the final line's content when the author marks it.
        const body = accentLast && isLast && typeof line === "string" && line.startsWith("*")
          ? <span className="accent-word">{line.slice(1)}</span>
          : line;
        return (
          <span className="line" key={i} aria-hidden="false">
            <span className="line-i" style={{ "--i": i }}>{body}</span>
          </span>
        );
      })}
    </Tag>
  );
}
```

## `src/components/ui/PageHeader.jsx`

```jsx
import Lines from "./Lines.jsx";

/**
 * The header every inner page opens with.
 *
 * Deliberately compact — about half a viewport, not a full one. A visitor who
 * clicked "Gallery" came for photographs, and a full-height header on every
 * inner page is exactly the padding that makes a site feel like it is stalling.
 * The homepage keeps the full-height hero; inner pages do not.
 *
 * The rule beneath and the section index on the right are the only ornament.
 */
export default function PageHeader({ eyebrow, lines, lede, lang, index, children }) {
  const kn = lang === "kn";
  return (
    <header className="page-head">
      <div className="shell">
        <div className="page-head-grid">
          <div className="hero-stagger">
            {eyebrow && <p className="eyebrow" lang={kn ? "kn" : undefined}>{eyebrow}</p>}
            <Lines as="h1" className="page-title" lines={lines} lang={kn ? "kn" : undefined} />
            {lede && <p className="lede" lang={kn ? "kn" : undefined}>{lede}</p>}
          </div>
          {index && (
            <p className="page-head-index tnum" aria-hidden="true">{index}</p>
          )}
        </div>
        {children}
      </div>
    </header>
  );
}
```

## `src/components/ui/Reveal.jsx`

```jsx
/**
 * Reveal — the markup half of the motion system.
 *
 * A component declares its entrance in markup (`variant`, `index`) and never
 * touches JS timing. The single observer in useReveal adds `.is-in`; the CSS in
 * motion.css does the rest. Keeping timing out of components is what makes the
 * rhythm consistent across the site instead of per-section.
 */
export default function Reveal({
  as: Tag = "div",
  variant = "up",
  index = 0,
  className = "",
  stagger,
  children,
  ...rest
}) {
  return (
    <Tag
      data-reveal={variant}
      className={className}
      style={index ? { "--i": index } : undefined}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** A container that staggers its revealed children. */
export function Stagger({ as: Tag = "div", speed, className = "", children, ...rest }) {
  return (
    <Tag data-stagger={speed || ""} className={className} {...rest}>
      {children}
    </Tag>
  );
}
```

## `src/components/ui/SectionHead.jsx`

```jsx
import Lines from "./Lines.jsx";

/**
 * The repeating section grammar: eyebrow → headline with an italic accent word →
 * lede. Every section uses it, which is what makes a long site read as one
 * document rather than a stack of unrelated blocks.
 */
export default function SectionHead({ eyebrow, lines, lede, lang, align = "left", id }) {
  return (
    <div className={align === "center" ? "sec-head sec-head--center" : "sec-head"}>
      <div data-reveal="up">
        {eyebrow && (
          <p className="eyebrow" lang={lang === "kn" ? "kn" : undefined}>{eyebrow}</p>
        )}
        <Lines as="h2" lines={lines} lang={lang === "kn" ? "kn" : undefined} id={id} />
      </div>
      {lede && (
        <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={lang === "kn" ? "kn" : undefined}>
          {lede}
        </p>
      )}
    </div>
  );
}
```

## `src/content.js`

```javascript
// Full bilingual content for the Omkar Samithi app.
// Everything shown in the UI lives here so translators only touch one file.

export const translations = {
  en: {
    appName: "OMKAR SAMITHI",
    appNamePlain: "Omkar Samithi",
    tagline: "Muscat, Oman · Programs & Community",
    heroLine:
      "Preserving Karnataka’s culture, traditions and community in Muscat — through devotion, music and knowledge",
    heroCtaPrograms: "Explore Programs",
    heroCtaAbout: "About the Samithi",
    contentHub: "Home",
    events: "Events",
    galleryTab: "Gallery",
    aboutTab: "About",
    upcomingPrograms: "Upcoming Programs",
    allPrograms: "Programs",
    held: "Held",
    nextProgram: "Next Program",
    whenLabel: "Date",
    whereLabel: "Venue",
    viewProgram: "View Program",
    getDirections: "Get Directions",
    morePrograms: "More Programs",
    whatWeDo: "What We Do",
    whatWeDoIntro:
      "Omkar Samithi brings Karnataka’s devotional, cultural and community life to Muscat.",
    pillarBhakti: "Bhakti",
    pillarBhaktiBody: "Devotional programs, poojas and prayers at the temple.",
    pillarCulture: "Culture",
    pillarCultureBody: "Music, literature, discourse and Karnataka’s traditions.",
    pillarCommunity: "Community",
    pillarCommunityBody: "Bringing families together and supporting one another.",
    remindersOn: "Browser reminder on",
    remindersOff: "Browser reminder off",
    pranaams: "Pranaams · Omkar Samithi",
    sampleDates: "Confirmed dates · TBA = to be announced",
    noUpcoming: "No upcoming programs yet — new dates will be announced here.",
    sampleGallery: "Real photos from our Samithi blog — click to view",
    toggleLanguage: "Toggle Language",
    enableNotifications: "Enable Notifications",
    openMenu: "Open menu",
    themeToLight: "Switch to light mode",
    themeToDark: "Switch to dark mode",
    closeMenu: "Close menu",
    contactEmail: "info@omkarsamithi.com",
    contactEmailAlt: "omkarsamithi@gmail.com",
    notificationsDisabled: "Notifications Disabled",
    permissionDenied: "Please allow notifications in your browser settings",
    contactUs: "Contact Us",
    messageFormTitle: "Send a Message",
    contactMethods: "You may contact us by one of the following methods:",
    emailUs: "By sending email on",
    feedbackForm: "By filling below Form and submitting",
    addToCalendar: "Add to calendar",
    icsDownloaded: "Calendar file downloaded — open it to add the event",
    tbaDate: "Date TBA",
    todayLabel: "Today!",
    tomorrowLabel: "Tomorrow",
    daysToGo: "days to go",
    festivalCalendar: "Festival Calendar",
    festivalNote: "Panchang-based dates, worked out for Muscat — regional variations may apply",
    calPrev: "Previous month",
    calNext: "Next month",
    galleryTitle: "Moments & Memories",
    fromOurGallery: "From Our Gallery",
    viewGallery: "View Gallery",
    lightboxHint: "Swipe or use the arrows to browse · Esc or tap outside to close",
    prevPhoto: "Previous photo",
    nextPhoto: "Next photo",
    closePhoto: "Close photo viewer",
    aboutTitle: "About the Samithi",
    voicesIntro: "The Samithi invites well-known scholars and artists from India.",
    voicesProgramScholars: "Omkar Jnanamrutha",
    voicesProgramArtists: "Omkar Naadamrutha",
    voicesTitle: "Distinguished Voices",
    voicesScholars: "Scholars",
    voicesArtists: "Artists",
    // The people the About copy names. Same facts, kept where they can be
    // seen — the row of names is the Samithi’s cultural credibility.
    voices: [
      { id: "p1", name: "Shatavadhani Ganesh", group: "scholars" },
      { id: "p2", name: "B. M. Hegde", group: "scholars" },
      { id: "p3", name: "Gururaj Karajagi", group: "scholars" },
      { id: "p4", name: "Sulibele Chakravarthy", group: "scholars" },
      { id: "p5", name: "Aarthi V. B.", group: "scholars" },
      { id: "p9", name: "Pavagada Prakash Rao", group: "scholars" },
      { id: "p6", name: "Vidyabhushana", group: "artists" },
      { id: "p7", name: "Puttur Narasimha Nayak", group: "artists" },
      { id: "p8", name: "Sriharsha", group: "artists" },
      { id: "p10", name: "R. K. Padmanabha", group: "artists" },
      { id: "p11", name: "Sangeeta Katti", group: "artists" },
    ],
    aboutWho: "Who We Are",
    aboutIntro:
      "The Oman Karnataka Aradhana Samithi, commonly known as Omkar Samithi, is a cultural organization based in Muscat, Oman. For many years, families of the Karnataka community and others have come together through the Samithi to celebrate festivals, offer prayers and keep our culture and heritage alive far from home. From discourses, devotional music programs, poojas and festival celebrations to organizing the various ceremonies held at the Sri Krishna Temple — every program is an expression of devotion, culture and friendship.",
    aboutAward:
      "In recognition of exceptional contributions to art, culture and heritage, the Samithi also confers the prestigious “Omkara Shree” award.",
    aboutS2H: "Bhakti & Devotion and Karnataka Heritage",
    aboutS2:
      "Yearly poojas, discourses and devotional music programs dedicated to Sri Anjaneya Swami and the temple deity. In Oman, we work to preserve and nurture the culture, literature, art and music of our homeland. Keeping Karnataka’s culture and heritage alive, far from home, is our constant effort.",
    aboutS3H: "Community",
    aboutS3:
      "Bringing families together through selfless service, mutual support and friendship. From organizing the ceremonies held at the Sri Krishna Temple to dedicatedly preparing prasada, the Samithi’s members and volunteers nurture the community with their time, effort and service.",
    supportTitle: "Support the Samithi",
    supportBody:
      "The Samithi runs entirely on the dedicated time and service of its members and volunteers. To offer your help at an upcoming program, write to us — every hand that helps lights a lamp.",
    supportCta: "Write to us",
    fullName: "Full Name",
    fullNamePh: "Your name",
    contactField: "Contact (Oman number, 8 digits)",
    emailLabel: "Email",
    contactPh: "e.g. 9XXXXXXX",
    contactDigits: "The contact number must be exactly 8 digits — no more, no less.",
    requiredFields: "Please fill in your name and contact first",
    errRequired: "This field is required",
    formWait: "One moment — please wait a few seconds and submit again.",
    emailPrepared: "Email prepared with your details — we'll be in touch soon",
    skipToContent: "Skip to content",
    remindToday: "{name} is today",
    remindDay: "{name} is tomorrow",
    remindWeek: "{name} in {days} days",
    remindMoved: "{name} now on {date}",
    remindVideo: "New video: {title}",
    watchTitle: "Watch the Programs",
    watchSub: "The newest videos from every program.",
    shelfAll: "All videos",
    shelfHint: "Tap a program to open its shelf of videos.",
    shelfLoading: "Reading the playlist…",
    stackKicker: "YouTube playlist",
    shelfFail: "The list could not be fetched here — the playlist opens on YouTube instead.",
    alertsTitle: "Notifications",
    alertsEnable: "Enable notifications",
    alertsDisable: "Disable notifications",
    alertsStatusOn: "Notifications are on for this device.",
    alertsInstallHint: "First install the app: browser menu, then Add to Home Screen or Install app. This button appears once it is installed.",
    alertsUnsupported: "This browser cannot receive push notifications.",
    alertsIosInstallHint:
      "iPhone and iPad: tap Share, then Add to Home Screen. Open the app from that new icon and tap the bell again — iOS delivers notifications only inside the installed app, on iOS 16.4 or newer.",
    alertsIosOld:
      "This iPhone's iOS is too old for web notifications — iOS 16.4 or newer is needed.",
    alertsBusy: "One moment…",
    alertsStoreFail: "The browser allowed it but storing the device failed — try once more.",
    /* Charter B (B4): three failures the panel used to be unable to name.
       Before this, a rejected subscription left the button disabled and the
       line reading "One moment…" forever, and a failed database removal was
       reported as success because nothing read the result. Each of these is a
       distinct fact with a distinct remedy, so each gets its own sentence —
       and the two disable cases are deliberately worded apart, because "off in
       this browser" and "off for the sender" are not the same state. */
    alertsEnableFail: "The browser would not start notifications — try once more.",
    alertsDisableFail: "The browser would not switch notifications off — try once more.",
    alertsRemoveFail:
      "Notifications are off in this browser, but the device could not be removed from the list — try once more.",
    closeNotify: "Close",
    remindDismiss: "Dismiss",
    footerLocation: "Muscat, Oman",
    footerOrgLine: "Oman Karnataka Aradhana Samithi · Muscat, Sultanate of Oman",
    footerExplore: "Explore",
    footerConnect: "Connect",
    footerBlog: "Omkar Samithi Blog",
    footerEmail: "Email",
    footerFeedback: "Feedback Form",
    backToTop: "Back to top",
    photoFailed: "Photo unavailable",
    tryAgain: "Try again",
    photoLabel: "Photo",
    loadMore: "Load more photos",
    photoPosition: "Photo {index} of {total}",
    emailOpensNote:
      "Your details go to the Samithi team and are kept private. No payment is taken on this site.",
    formSent: "Thank you! Your details were sent — we'll be in touch soon.",
    formFailed: "Couldn't send — opening your email app instead so nothing is lost.",
    contactSub: "Have a question or suggestion? We would love to hear from you.",
    subjectLabel: "Subject",
    subjectPh: "What is this about?",
    messageLabel: "Message",
    messagePh: "Your message...",
    sendMessage: "Send Message",
    messageRequired: "Please write a message first",
    eventsList: [
      { id: "e1", date: "2026-04-01", day: "1", mon: "APR", title: "Omkar Jnanamrutha", guest: "Smt. Amrutha Naidu", venue: "Sri Krishna Temple, Darsait, Muscat" },
      { id: "e2", date: "2026-10-02", day: "2", mon: "OCT", title: "Omkar Naadamrutha", guest: "Guest TBA", venue: "Sri Krishna Temple, Darsait, Muscat" },
      { id: "e3", date: "2026-12-18", day: "18", mon: "DEC", title: "Sri Anjaneya Pooje", guest: null, venue: "Sri Krishna Temple, Darsait, Muscat" },
    ],
    galleryItems: [
      { id: "g1", src: "/gallery/OJ2026_DSC06494.webp", caption: "Omkar Jnanamrutha 2026 — Sri Krishna Temple, Muscat" },
      { id: "g2", src: "/gallery/imga-sEgru_e_BFHf-5SY.webp", caption: "Omkar Jnanamrutha 2026 — Harikatha by Smt. Amrutha Naidu" },
      { id: "g3", src: "/gallery/imga-sEhySs0wHN7Rj2P-.webp", caption: "Omkar Jnanamrutha 2026 — moments from the celebration" },
      { id: "g4", src: "/gallery/LIR09963.webp", caption: "Omkar Naadamrutha 2024 — an evening of devotional music" },
      { id: "g5", src: "/gallery/Blog-6.webp", caption: "Omkar Naadamrutha 2024 — on stage at Sri Krishna Temple" },
      { id: "g6", src: "/gallery/Blog-10.webp", caption: "Omkar Naadamrutha 2024 — felicitating the artists" },
      { id: "g7", src: "/gallery/F28A5437.webp", caption: "Sri Anjaneya Pooja Mahotsava 2023 — Muscat" },
      { id: "g8", src: "/gallery/F28A4999.webp", caption: "Anjaneya Pooja Mahotsava 2023 — a day of devotion" },
    ],
    // Names and notes only — the dates are computed for the year on screen by
    // src/utils/festivals.js, so this list never needs a yearly update.
    festivalList: [
      { id: "fc1", title: "Makar Sankranti · Pongal", snippet: "The sun enters Capricorn — harvest celebration with sesame and jaggery sweets." },
      { id: "fc2", title: "Vasant Panchami", snippet: "Festival of Goddess Saraswati — arts, learning and the arrival of spring." },
      { id: "fc3", title: "Maha Shivaratri", snippet: "The great night of Shiva — night-long vigil, fasting and abhishekam." },
      { id: "fc4", title: "Holi", snippet: "The festival of colours — joy and the triumph of good over evil." },
      { id: "fc5", title: "Ugadi · Gudi Padwa", snippet: "The Hindu New Year — Chaitra Navratri begins the same day." },
      { id: "fc6", title: "Sri Rama Navami", snippet: "Birthday of Lord Rama, closing the Chaitra Navratri." },
      { id: "fc7", title: "Hanuman Jayanti", snippet: "Birthday of Sri Anjaneya Swamy — our Samithi's adored deity." },
      { id: "fc8", title: "Akshaya Tritiya", snippet: "The most auspicious day for new beginnings and charity." },
      { id: "fc9", title: "Buddha Purnima", snippet: "Birth anniversary of Gautama Buddha." },
      { id: "fc10", title: "Jyeshtha Purnima", snippet: "The full moon of Jyeshtha — Satyanarayan Puja day." },
      { id: "fc11", title: "Jagannath Rath Yatra", snippet: "The grand chariot festival of Puri." },
      { id: "fc12", title: "Guru Purnima", snippet: "A day to honour and remember the gurus." },
      { id: "fc13", title: "Onam", snippet: "Kerala's harvest festival welcoming King Mahabali." },
      { id: "fc14", title: "Raksha Bandhan", snippet: "A festival celebrating the bond of brothers and sisters." },
      { id: "fc15", title: "Sri Krishna Janmashtami", snippet: "Birth of Lord Krishna, celebrated at midnight." },
      { id: "fc16", title: "Ganesh Chaturthi", snippet: "The arrival of Lord Ganesha — ten days of worship." },
      { id: "fc17", title: "Anant Chaturdashi", snippet: "Grand Ganesha visarjan processions." },
      { id: "fc18", title: "Mahalaya Amavasya", snippet: "Remembrance of ancestors — opens the Devi season." },
      { id: "fc19", title: "Sharad Navratri", snippet: "Nine nights of the Divine Mother, beginning with Ghatasthapana." },
      { id: "fc20", title: "Dussehra · Vijayadashami", snippet: "Victory of good over evil — the crowning day of Navratri." },
      { id: "fc21", title: "Karwa Chauth", snippet: "The moonlit fast of married couples." },
      { id: "fc22", title: "Dhanteras", snippet: "The auspicious opening of the Deepavali season." },
      { id: "fc23", title: "Deepavali · Lakshmi Puja", snippet: "The festival of lights — prosperity and light over darkness." },
      { id: "fc24", title: "Govardhan Puja", snippet: "Celebrating Sri Krishna lifting Govardhan hill." },
      { id: "fc25", title: "Bhai Dooj", snippet: "The bond of brothers and sisters, closing the Deepavali season." },
      { id: "fc26", title: "Chhath Puja", snippet: "The sun-worship festival of Bihar and beyond." },
      { id: "fc27", title: "Kartik Purnima", snippet: "Dev Diwali — a million diyas on the ghats." },
      { id: "fc28", title: "Gita Jayanti", snippet: "Commemorating the day of the Bhagavad Gita." },
    ],
  },
  kn: {
    appName: "ಓಂಕಾರ ಸಮಿತಿ",
    appNamePlain: "ಓಂಕಾರ ಸಮಿತಿ",
    tagline: "ಮಸ್ಕತ್, ಓಮನ್ · ಕಾರ್ಯಕ್ರಮಗಳು ಮತ್ತು ಸಮುದಾಯ",
    heroLine:
      "ಮಸ್ಕತ್‌ನಲ್ಲಿ ಕರ್ನಾಟಕದ ಸಂಸ್ಕೃತಿ, ಪರಂಪರೆ ಮತ್ತು ಸಮುದಾಯವನ್ನು ಭಕ್ತಿ, ಸಂಗೀತ ಮತ್ತು ಜ್ಞಾನದ ಮೂಲಕ ಜೀವಂತವಾಗಿರಿಸುತ್ತೇವೆ.",
    heroCtaPrograms: "ಕಾರ್ಯಕ್ರಮಗಳನ್ನು ನೋಡಿ",
    heroCtaAbout: "ಸಮಿತಿಯ ಪರಿಚಯ",
    contentHub: "ಮುಖಪುಟ",
    events: "ಕಾರ್ಯಕ್ರಮಗಳು",
    galleryTab: "ಗ್ಯಾಲರಿ",
    aboutTab: "ಪರಿಚಯ",
    upcomingPrograms: "ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮಗಳು",
    allPrograms: "ಕಾರ್ಯಕ್ರಮಗಳು",
    held: "ನಡೆದಿದೆ",
    nextProgram: "ಮುಂದಿನ ಕಾರ್ಯಕ್ರಮ",
    whenLabel: "ದಿನಾಂಕ",
    whereLabel: "ಸ್ಥಳ",
    viewProgram: "ಕಾರ್ಯಕ್ರಮ ನೋಡಿ",
    getDirections: "ದಾರಿ ತಿಳಿಯಿರಿ",
    morePrograms: "ಇನ್ನಷ್ಟು ಕಾರ್ಯಕ್ರಮಗಳು",
    whatWeDo: "ನಾವು ಏನು ಮಾಡುತ್ತೇವೆ",
    whatWeDoIntro:
      "ಭಕ್ತಿ, ಸಂಸ್ಕೃತಿ ಮತ್ತು ಸಮುದಾಯ — ಮಸ್ಕತ್‌ನಲ್ಲಿ ಕರ್ನಾಟಕದ ಬದುಕನ್ನು ಓಂಕಾರ ಸಮಿತಿ ಜೊತೆಗೂಡಿಸುತ್ತದೆ.",
    pillarBhakti: "ಭಕ್ತಿ",
    pillarBhaktiBody: "ದೇವಸ್ಥಾನದಲ್ಲಿ ನಡೆಯುವ ಭಕ್ತಿ ಕಾರ್ಯಕ್ರಮಗಳು, ಪೂಜೆಗಳು ಮತ್ತು ಪ್ರಾರ್ಥನೆಗಳು.",
    pillarCulture: "ಸಂಸ್ಕೃತಿ",
    pillarCultureBody: "ಸಂಗೀತ, ಸಾಹಿತ್ಯ, ಪ್ರವಚನ ಮತ್ತು ಕರ್ನಾಟಕದ ಪರಂಪರೆ.",
    pillarCommunity: "ಸಮುದಾಯ",
    pillarCommunityBody: "ಕುಟುಂಬಗಳನ್ನು ಒಗ್ಗೂಡಿಸಿ ಪರಸ್ಪರ ಬೆಂಬಲ ನೀಡುವುದು.",
    remindersOn: "ಬ್ರೌಸರ್ ಜ್ಞಾಪನೆ ಆನ್",
    remindersOff: "ಬ್ರೌಸರ್ ಜ್ಞಾಪನೆ ಆಫ್",
    pranaams: "ಪ್ರಣಾಮಗಳು · ಓಂಕಾರ ಸಮಿತಿ",
    sampleDates: "ಖಚಿತವಾದ ದಿನಾಂಕಗಳು · TBA = ಶೀಘ್ರದಲ್ಲಿ ಘೋಷಣೆ",
    noUpcoming: "ಇನ್ನೂ ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮಗಳಿಲ್ಲ — ಹೊಸ ದಿನಾಂಕಗಳನ್ನು ಇಲ್ಲಿ ಘೋಷಿಸಲಾಗುವುದು.",
    sampleGallery: "ನಮ್ಮ ಸಮಿತಿಯ ಬ್ಲಾಗ್‌ನ ಛಾಯಾಚಿತ್ರಗಳು — ನೋಡಲು ಕ್ಲಿಕ್ ಮಾಡಿ",
    toggleLanguage: "ಭಾಷೆ ಬದಲಾಯಿಸಿ",
    enableNotifications: "ಅಧಿಸೂಚನೆಗಳನ್ನು ಆನ್ ಮಾಡಿ",
    openMenu: "ಮೆನು ತೆರೆಯಿರಿ",
    themeToLight: "ಲೈಟ್ ಮೋಡ್‌ಗೆ ಬದಲಿಸಿ",
    themeToDark: "ಡಾರ್ಕ್ ಮೋಡ್‌ಗೆ ಬದಲಿಸಿ",
    closeMenu: "ಮೆನು ಮುಚ್ಚಿರಿ",
    contactEmail: "info@omkarsamithi.com",
    contactEmailAlt: "omkarsamithi@gmail.com",
    notificationsDisabled: "ಅಧಿಸೂಚನೆಗಳು ಆಫ್ ಆಗಿವೆ",
    permissionDenied: "ದಯವಿಟ್ಟು ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಅಧಿಸೂಚನೆಗಳಿಗೆ ಅನುಮತಿ ನೀಡಿ",
    contactUs: "ಸಂಪರ್ಕಿಸಿ",
    messageFormTitle: "ಸಂದೇಶ ಕಳುಹಿಸಿ",
    contactMethods: "ನಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸಲು ಈ ಕೆಳಗಿನ ಮಾರ್ಗಗಳಿವೆ:",
    emailUs: "ಇಮೇಲ್ ಕಳುಹಿಸಿ",
    feedbackForm: "ಕೆಳಗಿನ ಫಾರ್ಮ್ ಭರ್ತಿ ಮಾಡಿ ಕಳುಹಿಸಿ",
    addToCalendar: "ಕ್ಯಾಲೆಂಡರ್‌ಗೆ ಸೇರಿಸಿ",
    icsDownloaded: "ಕ್ಯಾಲೆಂಡರ್ ಫೈಲ್ ಡೌನ್‌ಲೋಡ್ ಆಗಿದೆ — ಸೇರಿಸಲು ಅದನ್ನು ತೆರೆಯಿರಿ",
    tbaDate: "ದಿನಾಂಕ ಪ್ರಕಟವಾಗಿಲ್ಲ",
    todayLabel: "ಇಂದು!",
    skipToContent: "ಮುಖ್ಯ ವಿಷಯಕ್ಕೆ ಹೋಗಿ",
    remindToday: "ಇಂದು {name}",
    remindDay: "ನಾಳೆ {name}",
    remindWeek: "{name}: {days} ದಿನ ಬಾಕಿ",
    remindMoved: "{name} ಈಗ {date}",
    remindVideo: "ಹೊಸ ವಿಡಿಯೋ: {title}",
    watchTitle: "ಕಾರ್ಯಕ್ರಮಗಳನ್ನು ವೀಕ್ಷಿಸಿ",
    watchSub: "ಪ್ರತಿ ಕಾರ್ಯಕ್ರಮದ ಹೊಸ ವೀಡಿಯೊಗಳು.",
    shelfAll: "ಎಲ್ಲಾ ವೀಡಿಯೊಗಳು",
    shelfHint: "ವೀಡಿಯೊಗಳ ಕಡೆ ತೆರೆಯಲು ಒಂದು ಕಾರ್ಯಕ್ರಮವನ್ನು ಒತ್ತಿ.",
    shelfLoading: "ಪ್ಲೇಪಟ್ಟಿಯನ್ನು ಓದಲಾಗುತ್ತಿದೆ…",
    stackKicker: "YouTube ಪ್ಲೇಪಟ್ಟಿ",
    shelfFail: "ಪಟ್ಟಿಯನ್ನು ಇಲ್ಲಿ ತರಲಾಗಲಿಲ್ಲ — ಪ್ಲೇಪಟ್ಟಿ YouTube ನಲ್ಲಿ ತೆರೆವುದು.",
    alertsTitle: "ಸೂಚನೆಗಳು",
    alertsEnable: "ಸೂಚನೆಗಳನ್ನು ಸಕ್ರಿಯಗೊಳಿಸಿ",
    alertsDisable: "ಸೂಚನೆಗಳನ್ನು ನಿಲ್ಲಿಸಿ",
    alertsStatusOn: "ಈ ಸಾಧನದಲ್ಲಿ ಸೂಚನೆಗಳು ಚಾಲೂ ಇವೆ.",
    alertsInstallHint: "ಮೊದಲು ಆ್ಯಪ್ ಸ್ಥಾಪಿಸಿ: ಬ್ರೌಸರ್ ಮೆನು → Add to Home Screen / Install app. ನಂತರ ಈ ಗುಂಡಿ ಕಾಣುತ್ತದೆ.",
    alertsUnsupported: "ಈ ಬ್ರೌಸರ್ ಪುಶ್ ಸೂಚನೆಗಳನ್ನು ಪಡೆಯಲಾರದು.",
    alertsIosInstallHint:
      "ಐಫೋನ್ ಮತ್ತು ಐಪ್ಯಾಡ್: Share ಒತ್ತಿ, ನಂತರ Add to Home Screen ಒತ್ತಿ. ಆ ಹೊಸ ಐಕಾನ್‌ನಿಂದ ಆ್ಯಪ್ ತೆರೆದು ಮತ್ತೆ ಗಂಟೆ ಒತ್ತಿ — ಸ್ಥಾಪಿತ ಆ್ಯಪ್‌ನೊಳಗೆ ಮಾತ್ರ, iOS 16.4 ಅಥವಾ ಹೊಸದರಲ್ಲಿ ಸೂಚನೆಗಳು ಸಿಗುತ್ತವೆ.",
    alertsIosOld:
      "ಈ ಐಫೋನ್‌ನ iOS ವೆಬ್ ಸೂಚನೆಗಳಿಗೆ ತುಂಬಾ ಹಳೆಯದು — iOS 16.4 ಅಥವಾ ಹೊಸದು ಬೇಕು.",
    alertsBusy: "ಒಂದು ಕ್ಷಣ…",
    alertsStoreFail: "ಬ್ರೌಸರ್ ಒಪ್ಪಿದೆ ಆದರೆ ಸಾಧನ ದಾಖಲಾಗಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    /* Charter B (B4): the Kannada halves of the three new failures. They follow
       the vocabulary already in this block — "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ" for "try once
       more", "ನಿಲ್ಲಿಸು" for disable, "ಸಾಧನ" for device — and keep the two
       disable cases worded apart exactly as the English does. NOTE FOR THE
       OWNER: these three sentences are new prose and want a native reader's
       eye before they ship; the rest of this block is yours. */
    alertsEnableFail: "ಬ್ರೌಸರ್ ಸೂಚನೆಗಳನ್ನು ಪ್ರಾರಂಭಿಸಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    alertsDisableFail: "ಬ್ರೌಸರ್ ಸೂಚನೆಗಳನ್ನು ನಿಲ್ಲಿಸಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    alertsRemoveFail:
      "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಸೂಚನೆಗಳು ನಿಂತಿವೆ, ಆದರೆ ಸಾಧನವನ್ನು ಪಟ್ಟಿಯಿಂದ ತೆಗೆಯಲಾಗಲಿಲ್ಲ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    closeNotify: "ಮುಚ್ಚಿ",
    remindDismiss: "ಮುಚ್ಚಿ",
    footerLocation: "ಮಸ್ಕತ್, ಓಮನ್",
    footerOrgLine: "ಓಮನ್ ಕರ್ನಾಟಕ ಆರಾಧನಾ ಸಮಿತಿ · ಮಸ್ಕತ್, ಓಮನ್",
    footerExplore: "ಅನ್ವೇಷಿಸಿ",
    footerConnect: "ಸಂಪರ್ಕ",
    footerBlog: "ಓಂಕಾರ ಸಮಿತಿ ಬ್ಲಾಗ್",
    footerEmail: "ಇಮೇಲ್",
    footerFeedback: "ಪ್ರತಿಕ್ರಿಯೆ ಫಾರ್ಮ್",
    backToTop: "ಮೇಲಕ್ಕೆ ಹೋಗಿ",
    photoFailed: "ಛಾಯಾಚಿತ್ರ ಲಭ್ಯವಿಲ್ಲ",
    tryAgain: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ",
    photoLabel: "ಛಾಯಾಚಿತ್ರ",
    loadMore: "ಇನ್ನಷ್ಟು ಫೋಟೋಗಳು",
    photoPosition: "ಚಿತ್ರ {index} / {total}",
    emailOpensNote:
      "ನಿಮ್ಮ ಮಾಹಿತಿ ಸಮಿತಿಯ ತಂಡಕ್ಕೆ ತಲುಪುತ್ತದೆ; ಅದನ್ನು ಗೌಪ್ಯವಾಗಿ ಇಡಲಾಗುತ್ತದೆ. ಈ ಸೈಟ್‌ನಲ್ಲಿ ಯಾವುದೇ ಪಾವತಿ ಸ್ವೀಕರಿಸುವುದಿಲ್ಲ.",
    formSent: "ಧನ್ಯವಾದಗಳು! ನಿಮ್ಮ ಮಾಹಿತಿ ಕಳುಹಿಸಲಾಗಿದೆ — ಶೀಘ್ರದಲ್ಲಿ ನಿಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸುತ್ತೇವೆ.",
    formFailed: "ಕಳುಹಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ — ಬದಲಾಗಿ ನಿಮ್ಮ ಇಮೇಲ್ ಆ್ಯಪ್ ತೆರೆಯುತ್ತಿದೆ; ಏನೂ ಕಳೆದುಹೋಗುವುದಿಲ್ಲ.",
    tomorrowLabel: "ನಾಳೆ",
    daysToGo: "ದಿನಗಳು ಬಾಕಿ",
    festivalCalendar: "ಹಬ್ಬಗಳ ಕ್ಯಾಲೆಂಡರ್",
    festivalNote: "ದಿನಾಂಕಗಳು ಪಂಚಾಂಗದ ಪ್ರಕಾರ ಮಸ್ಕತ್‌ಗೆ ಲೆಕ್ಕ ಹಾಕಲಾಗಿವೆ — ಪ್ರಾದೇಶಿಕ ವ್ಯತ್ಯಾಸಗಳಿರಬಹುದು",
    calPrev: "ಹಿಂದಿನ ತಿಂಗಳು",
    calNext: "ಮುಂದಿನ ತಿಂಗಳು",
    galleryTitle: "ಕ್ಷಣಗಳು ಮತ್ತು ನೆನಪುಗಳು",
    fromOurGallery: "ನಮ್ಮ ಗ್ಯಾಲರಿಯಿಂದ",
    viewGallery: "ಗ್ಯಾಲರಿ ನೋಡಿ",
    lightboxHint: "ಸ್ವೈಪ್ ಅಥವಾ ಬಾಣಗಳಿಂದ ಬ್ರೌಸ್ ಮಾಡಿ · ಮುಚ್ಚಲು Esc ಅಥವಾ ಹೊರಗೆ ಟ್ಯಾಪ್ ಮಾಡಿ",
    prevPhoto: "ಹಿಂದಿನ ಛಾಯಾಚಿತ್ರ",
    nextPhoto: "ಮುಂದಿನ ಛಾಯಾಚಿತ್ರ",
    closePhoto: "ಛಾಯಾಚಿತ್ರ ವೀಕ್ಷಕವನ್ನು ಮುಚ್ಚಿ",
    aboutTitle: "ಸಮಿತಿಯ ಪರಿಚಯ",
    voicesIntro: "ಭಾರತದ ಪ್ರಸಿದ್ಧ ವಿದ್ವಾಂಸರು ಮತ್ತು ಕಲಾವಿದರನ್ನು ಸಮಿತಿ ಆಹ್ವಾನಿಸುತ್ತದೆ.",
    voicesProgramScholars: "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ",
    voicesProgramArtists: "ಓಂಕಾರ ನಾದಾಮೃತ",
    voicesTitle: "ಗಣ್ಯ ಅತಿಥಿಗಳು",
    voicesScholars: "ವಿದ್ವಾಂಸರು",
    voicesArtists: "ಕಲಾವಿದರು",
    voices: [
      { id: "p1", name: "ಶತಾವಧಾನಿ ಗಣೇಶ್", group: "scholars" },
      { id: "p2", name: "ಬಿ. ಎಂ. ಹೆಗಡೆ", group: "scholars" },
      { id: "p3", name: "ಗುರುರಾಜ್ ಕಾರಜಗಿ", group: "scholars" },
      { id: "p4", name: "ಸುಳಿಬೆಲೆ ಚಕ್ರವರ್ತಿ", group: "scholars" },
      { id: "p5", name: "ಆರತಿ ವಿ. ಬಿ.", group: "scholars" },
      { id: "p9", name: "ಪವಗಡ ಪ್ರಕಾಶ್ ರಾವ್", group: "scholars" },
      { id: "p6", name: "ವಿದ್ಯಾಭೂಷಣ್", group: "artists" },
      { id: "p7", name: "ಪುತ್ತೂರು ನರಸಿಂಹ ನಾಯಕ್", group: "artists" },
      { id: "p8", name: "ಶ್ರೀಹರ್ಷ", group: "artists" },
      { id: "p10", name: "ಆರ್. ಕೆ. ಪದ್ಮನಾಭ", group: "artists" },
      { id: "p11", name: "ಸಂಗೀತಾ ಕಟ್ಟಿ", group: "artists" },
    ],
    aboutWho: "ನಾವು ಯಾರು",
    aboutIntro:
      "ಓಮನ್ ಕರ್ನಾಟಕ ಆರಾಧನಾ ಸಮಿತಿ — ಎಲ್ಲರಿಗೂ ಓಂಕಾರ ಸಮಿತಿ — ಮಸ್ಕತ್‌ನಲ್ಲಿ ನೆಲೆಸಿರುವ ಸಾಂಸ್ಕೃತಿಕ ಸಂಸ್ಥೆ. ವರ್ಷಗಳಿಂದ ಕರ್ನಾಟಕದ ಕುಟುಂಬಗಳು ಮತ್ತು ಇತರರು ಸಮಿತಿಯೊಂದಿಗೆ ಸೇರಿ ಹಬ್ಬಗಳನ್ನು ಆಚರಿಸುತ್ತಾರೆ, ಪ್ರಾರ್ಥನೆ ಸಲ್ಲಿಸುತ್ತಾರೆ ಮತ್ತು ತಾಯ್ನಾಡಿನಿಂದ ದೂರವಿದ್ದರೂ ಸಂಸ್ಕೃತಿ ಹಾಗೂ ಪರಂಪರೆಯನ್ನು ಉಳಿಸಿಕೊಂಡು ಬರುತ್ತಿದ್ದಾರೆ. ಪ್ರವಚನಗಳು, ಭಕ್ತಿ ಸಂಗೀತ ಕಾರ್ಯಕ್ರಮಗಳು, ಪೂಜೆಗಳು ಮತ್ತು ಹಬ್ಬದ ಸಂಭ್ರಮಗಳಿಂದ ಹಿಡಿದು ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನದಲ್ಲಿ ನಡೆಯುವ ಸಮಾರಂಭಗಳ ಆಯೋಜನೆಯವರೆಗೆ — ಪ್ರತಿಯೊಂದೂ ಭಕ್ತಿ, ಸಂಸ್ಕೃತಿ ಮತ್ತು ಸ್ನೇಹದ ಅಭಿವ್ಯಕ್ತಿ.",
    aboutAward:
      "ಕಲೆ, ಸಂಸ್ಕೃತಿ ಮತ್ತು ಪರಂಪರೆಗೆ ಅಸಾಧಾರಣ ಕೊಡುಗೆ ನೀಡಿದವರಿಗೆ ಸಮಿತಿ ಪ್ರತಿಷ್ಠಿತ “ಓಂಕಾರ ಶ್ರೀ” ಪ್ರಶಸ್ತಿಯನ್ನೂ ನೀಡುತ್ತದೆ.",
    aboutS2H: "ಭಕ್ತಿ, ಆರಾಧನೆ ಮತ್ತು ಕರ್ನಾಟಕ ಪರಂಪರೆ",
    aboutS2:
      "ಶ್ರೀ ಆಂಜನೇಯ ಸ್ವಾಮಿ ಮತ್ತು ದೇವಸ್ಥಾನದ ದೈವಕ್ಕೆ ಸಮರ್ಪಿತವಾದ ವಾರ್ಷಿಕ ಪೂಜೆಗಳು, ಪ್ರವಚನಗಳು ಮತ್ತು ಭಕ್ತಿ ಸಂಗೀತ ಕಾರ್ಯಕ್ರಮಗಳು. ಓಮನ್‌ನಲ್ಲಿ ನಾಡಿನ ಸಂಸ್ಕೃತಿ, ಸಾಹಿತ್ಯ, ಕಲೆ ಮತ್ತು ಸಂಗೀತವನ್ನು ಉಳಿಸಿ ಬೆಳೆಸುತ್ತೇವೆ. ತಾಯ್ನಾಡಿನಿಂದ ದೂರವಿದ್ದರೂ ಕರ್ನಾಟಕದ ಸಂಸ್ಕೃತಿ ಮತ್ತು ಪರಂಪರೆಯ ಸೊಗಡನ್ನು ಜೀವಂತವಾಗಿರಿಸುವುದು ನಮ್ಮ ನಿರಂತರ ಪ್ರಯತ್ನ.",
    aboutS3H: "ಸಮುದಾಯ",
    aboutS3:
      "ಸ್ವಯಂಸೇವೆ, ಪರಸ್ಪರ ಬೆಂಬಲ ಮತ್ತು ಸ್ನೇಹದಿಂದ ಕುಟುಂಬಗಳನ್ನು ಒಗ್ಗೂಡಿಸುವುದು. ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನದಲ್ಲಿ ನಡೆಯುವ ಸಮಾರಂಭಗಳ ಆಯೋಜನೆಯಿಂದ ಹಿಡಿದು ಶ್ರದ್ಧೆಯಿಂದ ಪ್ರಸಾದ ತಯಾರಿಸುವವರೆಗೆ — ಸಮಿತಿಯ ಸದಸ್ಯರು ಮತ್ತು ಸ್ವಯಂಸೇವಕರು ತಮ್ಮ ಸಮಯ, ಶ್ರಮ ಮತ್ತು ಸೇವೆಯಿಂದ ಸಮುದಾಯವನ್ನು ಬೆಳೆಸುತ್ತಿದ್ದಾರೆ.",
    supportTitle: "ಸಮಿತಿಗೆ ಬೆಂಬಲ ನೀಡಿ",
    supportBody:
      "ಸಮಿತಿಯ ಕಾರ್ಯ ನಡೆಯುವುದು ಸದಸ್ಯರು ಮತ್ತು ಸ್ವಯಂಸೇವಕರ ಸಮಯ ಮತ್ತು ಸೇವೆಯಿಂದಲೇ. ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮದಲ್ಲಿ ಸಹಾಯ ಮಾಡಲು ನಮಗೆ ಬರೆಯಿರಿ — ಸಹಾಯ ಮಾಡುವ ಪ್ರತಿ ಕೈಯೂ ಒಂದು ದೀಪ ಬೆಳಗುತ್ತದೆ.",
    supportCta: "ನಮಗೆ ಬರೆಯಿರಿ",
    fullName: "ಪೂರ್ಣ ಹೆಸರು",
    fullNamePh: "ನಿಮ್ಮ ಹೆಸರು",
    contactField: "ಸಂಪರ್ಕ (ಓಮನ್ ಸಂಖ್ಯೆ, 8 ಅಂಕಿ)",
    emailLabel: "ಇಮೇಲ್",
    contactPh: "ಉದಾ: 9XXXXXXX",
    contactDigits: "ಸಂಪರ್ಕ ಸಂಖ್ಯೆ ನಿಖರವಾಗಿ 8 ಅಂಕಿಗಳಾಗಿರಬೇಕು — ಹೆಚ್ಚೂ ಕಡಿಮೆಯೂ ಬೇಡ.",
    requiredFields: "ಮೊದಲು ಹೆಸರು ಮತ್ತು ಸಂಪರ್ಕ ಭರ್ತಿ ಮಾಡಿ",
    errRequired: "ಈ ಮಾಹಿತಿ ಅಗತ್ಯವಿದೆ",
    formWait: "ಒಂದು ಕ್ಷಣ — ದಯವಿಟ್ಟು ಕೆಲವು ಸೆಕೆಂಡು ಕಾದು ಮತ್ತೆ ಸಲ್ಲಿಸಿ.",
    emailPrepared: "ನಿಮ್ಮ ವಿವರಗಳೊಂದಿಗೆ ಇಮೇಲ್ ಸಿದ್ಧವಾಗಿದೆ — ಶೀಘ್ರದಲ್ಲಿ ನಿಮ್ಮನ್ನು ಸಂಪರ್ಕಿಸುತ್ತೇವೆ",
    contactSub: "ಪ್ರಶ್ನೆ ಅಥವಾ ಸಲಹೆ ಇದೆಯೇ? ನಿಮ್ಮಿಂದ ಕೇಳಲು ನಮಗೆ ಸಂತೋಷ.",
    subjectLabel: "ವಿಷಯ",
    subjectPh: "ಇದು ಯಾವುದರ ಬಗ್ಗೆ?",
    messageLabel: "ಸಂದೇಶ",
    messagePh: "ನಿಮ್ಮ ಸಂದೇಶ...",
    sendMessage: "ಸಂದೇಶ ಕಳುಹಿಸಿ",
    messageRequired: "ದಯವಿಟ್ಟು ಮೊದಲು ಸಂದೇಶ ಬರೆಯಿರಿ",
    eventsList: [
      { id: "e1", date: "2026-04-01", day: "೧", mon: "ಏಪ್ರಿ", title: "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ", guest: "ಶ್ರೀಮತಿ ಅಮೃತಾ ನಾಯ್ಡು", venue: "ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನ, ದಾರ್ಸೈಟ್, ಮಸ್ಕತ್" },
      { id: "e2", date: "2026-10-02", day: "೨", mon: "ಅಕ್ಟೋ", title: "ಓಂಕಾರ ನಾದಾಮೃತ", guest: "ಅತಿಥಿ — ಶೀಘ್ರದಲ್ಲಿ ಘೋಷಣೆ", venue: "ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನ, ದಾರ್ಸೈಟ್, ಮಸ್ಕತ್" },
      { id: "e3", date: "2026-12-18", day: "೧೮", mon: "ಡಿಸೆಂ", title: "ಶ್ರೀ ಆಂಜನೇಯ ಪೂಜೆ", guest: null, venue: "ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನ, ದಾರ್ಸೈಟ್, ಮಸ್ಕತ್" },
    ],
    galleryItems: [
      { id: "g1", src: "/gallery/OJ2026_DSC06494.webp", caption: "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ ೨೦೨೬ — ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನ, ದಾರ್ಸೈಟ್" },
      { id: "g2", src: "/gallery/imga-sEgru_e_BFHf-5SY.webp", caption: "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ ೨೦೨೬ — ಶ್ರೀಮತಿ ಅಮೃತಾ ನಾಯ್ಡು ಅವರ ಹರಿಕಥೆ" },
      { id: "g3", src: "/gallery/imga-sEhySs0wHN7Rj2P-.webp", caption: "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ ೨೦೨೬ — ಕಾರ್ಯಕ್ರಮದ ಕ್ಷಣಗಳು" },
      { id: "g4", src: "/gallery/LIR09963.webp", caption: "ಓಂಕಾರ ನಾದಾಮೃತ ೨೦೨೪ — ಭಕ್ತಿ ಸಂಗೀತದ ಸಂಜೆ" },
      { id: "g5", src: "/gallery/Blog-6.webp", caption: "ಓಂಕಾರ ನಾದಾಮೃತ ೨೦೨೪ — ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನದ ವೇದಿಕೆಯಲ್ಲಿ" },
      { id: "g6", src: "/gallery/Blog-10.webp", caption: "ಓಂಕಾರ ನಾದಾಮೃತ ೨೦೨೪ — ಕಲಾವಿದರ ಸನ್ಮಾನ" },
      { id: "g7", src: "/gallery/F28A5437.webp", caption: "ಶ್ರೀ ಆಂಜನೇಯ ಪೂಜಾ ಮಹೋತ್ಸವ ೨೦೨೩ — ಮಸ್ಕತ್" },
      { id: "g8", src: "/gallery/F28A4999.webp", caption: "ಆಂಜನೇಯ ಪೂಜಾ ಮಹೋತ್ಸವ ೨೦೨೩ — ಭಕ್ತಿಯ ದಿನ" },
    ],
    // Names and notes only — the dates are computed for the year on screen by
    // src/utils/festivals.js, so this list never needs a yearly update.
    festivalList: [
      { id: "fc1", title: "ಮಕರ ಸಂಕ್ರಾಂತಿ · ಪೊಂಗಲ್", snippet: "ಸೂರ್ಯನು ಮಕರ ರಾಶಿಗೆ ಪ್ರವೇಶಿಸುವ ದಿನ — ಎಳ್ಳು-ಬೆಲ್ಲದ ಹಬ್ಬ." },
      { id: "fc2", title: "ವಸಂತ ಪಂಚಮಿ", snippet: "ಸರಸ್ವತಿ ದೇವಿಯ ಹಬ್ಬ — ಕಲೆ, ವಿದ್ಯೆ ಮತ್ತು ವಸಂತ ಋತುವಿನ ಆಗಮನ." },
      { id: "fc3", title: "ಮಹಾ ಶಿವರಾತ್ರಿ", snippet: "ಶಿವನ ಮಹಾರಾತ್ರಿ — ರಾತ್ರಿ ಜಾಗರಣೆ, ಉಪವಾಸ ಮತ್ತು ಅಭಿಷೇಕ." },
      { id: "fc4", title: "ಹೋಲಿ", snippet: "ಬಣ್ಣಗಳ ಹಬ್ಬ — ಸಂಭ್ರಮ ಮತ್ತು ಒಳಿತಿನ ವಿಜಯ." },
      { id: "fc5", title: "ಯುಗಾದಿ · ಗುಡಿ ಪಾಡ್ವಾ", snippet: "ಹಿಂದೂ ಹೊಸ ವರ್ಷ — ಅಂದೇ ಚೈತ್ರ ನವರಾತ್ರಿ ಆರಂಭ." },
      { id: "fc6", title: "ಶ್ರೀ ರಾಮ ನವಮಿ", snippet: "ಶ್ರೀ ರಾಮನ ಜನ್ಮದಿನ — ಚೈತ್ರ ನವರಾತ್ರಿಯ ಸಮಾರೋಪ." },
      { id: "fc7", title: "ಹನುಮಾನ ಜಯಂತಿ", snippet: "ಶ್ರೀ ಆಂಜನೇಯ ಸ್ವಾಮಿಯ ಜನ್ಮದಿನ — ನಮ್ಮ ಸಮಿತಿಯ ಆರಾಧ್ಯ ದೈವ." },
      { id: "fc8", title: "ಅಕ್ಷಯ ತೃತೀಯ", snippet: "ಹೊಸ ಆರಂಭ ಮತ್ತು ದಾನಕ್ಕೆ ಅತ್ಯಂತ ಶುಭ ದಿನ." },
      { id: "fc9", title: "ಬುದ್ಧ ಪೌರ್ಣಿಮಿ", snippet: "ಗೌತಮ ಬುದ್ಧನ ಜನ್ಮದಿನ." },
      { id: "fc10", title: "ಜ್ಯೇಷ್ಠ ಪೌರ್ಣಿಮಿ", snippet: "ಜ್ಯೇಷ್ಠ ಮಾಸದ ಪೌರ್ಣಿಮಿ — ಸತ್ಯನಾರಾಯಣ ಪೂಜೆಯ ದಿನ." },
      { id: "fc11", title: "ಜಗನ್ನಾಥ ರಥಯಾತ್ರೆ", snippet: "ಪುರಿಯಲ್ಲಿ ನಡೆಯುವ ಜಗನ್ನಾಥನ ರಥಯಾತ್ರೆ." },
      { id: "fc12", title: "ಗುರು ಪೌರ್ಣಿಮಿ", snippet: "ಗುರುಗಳನ್ನು ಗೌರವಿಸಿ ಸ್ಮರಿಸುವ ದಿನ." },
      { id: "fc13", title: "ಓಣಂ", snippet: "ಕೇರಳದ ಹಬ್ಬ — ಮಹಾಬಲಿಯ ಸ್ವಾಗತ." },
      { id: "fc14", title: "ರಕ್ಷಾ ಬಂಧನ", snippet: "ಸಹೋದರ-ಸಹೋದರಿಯರ ಬಾಂಧವ್ಯವನ್ನು ಆಚರಿಸುವ ಹಬ್ಬ." },
      { id: "fc15", title: "ಶ್ರೀ ಕೃಷ್ಣ ಜನ್ಮಾಷ್ಟಮಿ", snippet: "ಶ್ರೀ ಕೃಷ್ಣನ ಜನ್ಮದಿನ — ಮಧ್ಯರಾತ್ರಿ ಆಚರಣೆ." },
      { id: "fc16", title: "ಗಣೇಶ ಚತುರ್ಥಿ", snippet: "ಗಣಪತಿಯ ಆಗಮನ — ಹತ್ತು ದಿನಗಳ ಪೂಜೆ." },
      { id: "fc17", title: "ಅನಂತ ಚತುರ್ದಶಿ", snippet: "ಗಣೇಶ ವಿಗ್ರಹ ವಿಸರ್ಜನೆಯ ಮೆರವಣಿಗೆ." },
      { id: "fc18", title: "ಮಹಾಲಯ ಅಮಾವಾಸ್ಯೆ", snippet: "ಪೂರ್ವಜರ ಸ್ಮರಣೆ — ದೇವಿಯ ಆರಾಧನೆಯ ಋತು ಆರಂಭ." },
      { id: "fc19", title: "ಶರದ ನವರಾತ್ರಿ", snippet: "ಘಟಸ್ಥಾಪನೆಯಿಂದ ಆರಂಭವಾಗುವ ದೇವಿಯ ಒಂಬತ್ತು ರಾತ್ರಿಗಳು." },
      { id: "fc20", title: "ದಸರಾ · ವಿಜಯದಶಮಿ", snippet: "ಕೆಟ್ಟದ್ದರ ಮೇಲೆ ಒಳಿತಿನ ವಿಜಯ — ನವರಾತ್ರಿಯ ಕೊನೆಯ ದಿನ." },
      { id: "fc21", title: "ಕರ್ವಾ ಚೌತ್", snippet: "ಮದುವೆಯಾದ ದಂಪತಿಗಳು ಚಂದ್ರನನ್ನು ನೋಡಿ ಉಪವಾಸ ಆಚರಿಸುವ ಸಂಪ್ರದಾಯ." },
      { id: "fc22", title: "ಧನತೇರಸ್", snippet: "ದೀಪಾವಳಿ ಋತುವಿನ ಶುಭ ಆರಂಭ." },
      { id: "fc23", title: "ದೀಪಾವಳಿ · ಲಕ್ಷ್ಮಿ ಪೂಜೆ", snippet: "ದೀಪಗಳ ಹಬ್ಬ — ಸಮೃದ್ಧಿ ಮತ್ತು ಅಂಧಕಾರದ ಮೇಲೆ ಬೆಳಕಿನ ವಿಜಯ." },
      { id: "fc24", title: "ಗೋವರ್ಧನ ಪೂಜೆ", snippet: "ಶ್ರೀ ಕೃಷ್ಣನು ಗೋವರ್ಧನ ಪರ್ವತವನ್ನು ಎತ್ತಿದ ಸಂಭ್ರಮದ ಸ್ಮರಣೆ." },
      { id: "fc25", title: "ಭೈದೂಜ್", snippet: "ಸಹೋದರ-ಸಹೋದರಿಯರ ಬಾಂಧವ್ಯ — ದೀಪಾವಳಿ ಋತುವಿನ ಸಮಾರೋಪ." },
      { id: "fc26", title: "ಛಠ ಪೂಜೆ", snippet: "ಸೂರ್ಯನ ಆರಾಧನೆಯ ಹಬ್ಬ." },
      { id: "fc27", title: "ಕಾರ್ತಿಕ ಪೌರ್ಣಿಮಿ", snippet: "ದೇವ ದೀಪಾವಳಿ — ಘಾಟ್‌ಗಳಲ್ಲಿ ಲಕ್ಷಾಂತರ ದೀಪಗಳು." },
      { id: "fc28", title: "ಗೀತಾ ಜಯಂತಿ", snippet: "ಭಗವದ್ಗೀತೆಯ ಉಪದೇಶದ ದಿನದ ಸ್ಮರಣೆ." },
    ],
  },
};
```

## `src/copy.js`

```javascript
/* ==========================================================================
   Prototype copy — the short list of strings content.js does not already carry
   --------------------------------------------------------------------------
   Almost everything the redesign says comes from the real `translations` object:
   section titles, labels, form fields, placeholders, flash messages, the About
   prose, the pillar descriptions, the festival caveat. Reusing them is what keeps
   EN/KN parity automatic and guarantees no organisational fact is invented.

   What is left here is only:
     - the hero headline and the brand line specified for this redesign;
     - eyebrows and ledes for compositions that are new (a page header, a
       closing band) and have no existing key;
     - labels describing the prototype itself.

   No events, dates, venues, statistics, achievements or testimonials are added
   anywhere in this file. Every string exists in both languages.
   ========================================================================== */

export const proto = {
  en: {
    brandName: "Omkar Samithi",

    // --- specified for the redesign -------------------------------------
    brandLine:
      "Preserving Karnataka's culture, traditions and community in Muscat — through devotion, music and the arts.",
    heroKicker: "Oman Karnataka Aradhana Samithi · Muscat",
    // Authored line breaks, not measured ones — see ui/Lines.jsx.
    heroTitle: ["A home for Karnataka's", "*culture", "in Muscat"],
    heroCtaA: "Explore Events",
    heroCtaB: "Discover Our Community",
    heroScroll: "Scroll",

    // --- page headers ----------------------------------------------------
    eventsEyebrow: "Programs",
    eventsTitle: ["The year's", "*gatherings"],
    eventsLede:
      "Discourses, devotional music and poojas at the Sri Krishna Temple in Darsait, Muscat. Past programs stay listed — the year is a record, not a countdown.",

    galleryEyebrow: "Gallery",
    galleryTitle: ["Moments,", "*kept"],
    galleryLede:
      "Photographs from Samithi programs. Select any image to view it larger; use the arrow keys to move between them.",

    aboutEyebrow: "About",
    aboutTitle: ["A community,", "*far from home"],
    aboutLede:
      "The Oman Karnataka Aradhana Samithi — to everyone, Omkar Samithi — is a cultural organisation based in Muscat, Oman.",

    // --- home sections that have no existing key -------------------------
    homeNextEyebrow: "What happens next",
    homeWhatEyebrow: "What we do",
    homeWatchEyebrow: "Watch",
    homeGalleryEyebrow: "From our gallery",

    watchNote:
      "Newest videos load from the Samithi's YouTube playlists. Each program opens its own playlist.",
    watchEmpty:
      "This prototype has no YouTube key, so the newest-video thumbnails are not fetched. The playlists below are the real ones.",

    closingEyebrow: "Join us",
    closingTitle: ["Come, be", "*part of it"],
    closingLede:
      "Write to us about an upcoming program, a suggestion, or anything you would like the Samithi to know.",

    // --- prototype furniture ---------------------------------------------
    footerNote:
      "Redesign prototype — not the production site, and connected to no live service.",
    protoFlag: "Prototype",
    themeToLight: "Switch to light theme",
    themeToDark: "Switch to dark theme",
    viewLarger: "View larger",
    contactAnchor: "Contact and enquiries",
  },

  kn: {
    brandName: "ಓಂಕಾರ ಸಮಿತಿ",

    brandLine:
      "ಮಸ್ಕತ್‌ನಲ್ಲಿ ಕರ್ನಾಟಕದ ಸಂಸ್ಕೃತಿ, ಪರಂಪರೆ ಮತ್ತು ಸಮುದಾಯವನ್ನು ಭಕ್ತಿ, ಸಂಗೀತ ಮತ್ತು ಕಲೆಗಳ ಮೂಲಕ ಜೀವಂತವಾಗಿರಿಸುತ್ತೇವೆ.",
    heroKicker: "ಓಮನ್ ಕರ್ನಾಟಕ ಆರಾಧನಾ ಸಮಿತಿ · ಮಸ್ಕತ್",
    heroTitle: ["ಮಸ್ಕತ್‌ನಲ್ಲಿ ಕರ್ನಾಟಕದ", "*ಸಂಸ್ಕೃತಿಗೆ", "ಒಂದು ಮನೆ"],
    heroCtaA: "ಕಾರ್ಯಕ್ರಮಗಳನ್ನು ನೋಡಿ",
    heroCtaB: "ನಮ್ಮ ಸಮುದಾಯವನ್ನು ತಿಳಿಯಿರಿ",
    heroScroll: "ಕೆಳಗೆ ನೋಡಿ",

    eventsEyebrow: "ಕಾರ್ಯಕ್ರಮಗಳು",
    eventsTitle: ["ವರ್ಷದ", "*ಸಮ್ಮಿಲನಗಳು"],
    eventsLede:
      "ಮಸ್ಕತ್‌ನ ದರ್ಸೈಟ್ ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನದಲ್ಲಿ ಪ್ರವಚನ, ಭಕ್ತಿ ಸಂಗೀತ ಮತ್ತು ಪೂಜೆಗಳು. ನಡೆದ ಕಾರ್ಯಕ್ರಮಗಳೂ ಇಲ್ಲಿ ಉಳಿಯುತ್ತವೆ — ಈ ವರ್ಷ ಒಂದು ದಾಖಲೆ.",

    galleryEyebrow: "ಗ್ಯಾಲರಿ",
    galleryTitle: ["ನೆನಪಿನ", "*ಕ್ಷಣಗಳು"],
    galleryLede:
      "ಸಮಿತಿಯ ಕಾರ್ಯಕ್ರಮಗಳ ಛಾಯಾಚಿತ್ರಗಳು. ದೊಡ್ಡದಾಗಿ ನೋಡಲು ಚಿತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ; ಬಾಣದ ಗುಂಡಿಗಳಿಂದ ಚಿತ್ರಗಳ ನಡುವೆ ಹೋಗಬಹುದು.",

    aboutEyebrow: "ಪರಿಚಯ",
    aboutTitle: ["ಊರಿಂದ ದೂರ,", "*ಒಂದು ಸಮುದಾಯ"],
    aboutLede:
      "ಓಮನ್ ಕರ್ನಾಟಕ ಆರಾಧನಾ ಸಮಿತಿ — ಎಲ್ಲರಿಗೂ ಓಂಕಾರ ಸಮಿತಿ — ಮಸ್ಕತ್‌ನಲ್ಲಿ ನೆಲೆಸಿರುವ ಸಾಂಸ್ಕೃತಿಕ ಸಂಸ್ಥೆ.",

    homeNextEyebrow: "ಮುಂದಿನ ಕಾರ್ಯಕ್ರಮ",
    homeWhatEyebrow: "ನಾವು ಏನು ಮಾಡುತ್ತೇವೆ",
    homeWatchEyebrow: "ವೀಕ್ಷಿಸಿ",
    homeGalleryEyebrow: "ನಮ್ಮ ಗ್ಯಾಲರಿಯಿಂದ",

    watchNote:
      "ಸಮಿತಿಯ YouTube ಪ್ಲೇಪಟ್ಟಿಗಳಿಂದ ಹೊಸ ವೀಡಿಯೊಗಳು ಬರುತ್ತವೆ. ಪ್ರತಿ ಕಾರ್ಯಕ್ರಮಕ್ಕೂ ಅದರದ್ದೇ ಪ್ಲೇಪಟ್ಟಿ.",
    watchEmpty:
      "ಈ ಮಾದರಿ ಪುಟದಲ್ಲಿ YouTube ಕೀ ಇಲ್ಲ, ಆದ್ದರಿಂದ ಹೊಸ ವೀಡಿಯೊ ಚಿತ್ರಗಳು ಬರುವುದಿಲ್ಲ. ಕೆಳಗಿನ ಪ್ಲೇಪಟ್ಟಿಗಳು ನಿಜವಾದವು.",

    closingEyebrow: "ಜೊತೆಯಾಗಿ",
    closingTitle: ["ಬನ್ನಿ,", "*ಜೊತೆಯಾಗಿ"],
    closingLede:
      "ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮ, ಸಲಹೆ ಅಥವಾ ಸಮಿತಿಗೆ ತಿಳಿಸಬೇಕಾದ ವಿಷಯಗಳಿಗಾಗಿ ನಮಗೆ ಬರೆಯಿರಿ.",

    footerNote:
      "ಮರುವಿನ್ಯಾಸದ ಮಾದರಿ — ಇದು ನಿಜವಾದ ವೆಬ್‌ಸೈಟ್ ಅಲ್ಲ ಮತ್ತು ಯಾವುದೇ ಲೈವ್ ಸೇವೆಗೆ ಸಂಪರ್ಕವಾಗಿಲ್ಲ.",
    protoFlag: "ಮಾದರಿ",
    themeToLight: "ತಿಳಿ ಥೀಮ್‌ಗೆ ಬದಲಿಸಿ",
    themeToDark: "ಗಾಢ ಥೀಮ್‌ಗೆ ಬದಲಿಸಿ",
    viewLarger: "ದೊಡ್ಡದಾಗಿ ನೋಡಿ",
    contactAnchor: "ಸಂಪರ್ಕ ಮತ್ತು ವಿಚಾರಣೆ",
  },
};

/** The Kannada numeral forms, for dates shown in Kannada. */
export const knDigits = ["೦", "೧", "೨", "೩", "೪", "೫", "೬", "೭", "೮", "೯"];
export const toKnNum = (s) => String(s).replace(/\d/g, (d) => knDigits[Number(d)]);

/* The three real YouTube playlists, from src/utils/youtube.js:132-136. The names
   are the real program names that appear in eventsList; nothing is invented.
   The playlist ID is the only thing needed to build the real link. */
export const PROGRAM_PLAYLISTS = [
  { id: "jnanamrutha", playlistId: "PLXmxYuAwGJsY", nameEn: "Omkar Jnanamrutha", nameKn: "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ" },
  { id: "nadamrutha", playlistId: "PLGceKo2Bb8jM", nameEn: "Omkar Naadamrutha", nameKn: "ಓಂಕಾರ ನಾದಾಮೃತ" },
  { id: "anjaneya", playlistId: "PLGrL6fhBMhelYAFZeTkJxmprHloDEcg01", nameEn: "Sri Anjaneya Pooje", nameKn: "ಶ್ರೀ ಆಂಜನೇಯ ಪೂಜೆ" },
];
export const playlistUrl = (id) => `https://www.youtube.com/playlist?list=${id}`;
```

## `src/gallery-srcset.js`

```javascript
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
```

## `src/hooks/useMotion.js`

```javascript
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

/**
 * The reveal observer.
 *
 * Watches every `[data-reveal]` in the document and adds `.is-in`. Re-runs when
 * `deps` change (a language switch replaces every text node, and a route change
 * replaces the page), so newly mounted elements are picked up.
 *
 * rootMargin is negative at the bottom: an element starts its entrance once it
 * is 10% into the viewport, so the movement is seen rather than missed.
 */
export function useReveal(deps = []) {
  const reduce = usePrefersReducedMotion();

  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll("[data-reveal]:not(.is-in)"));
    if (!nodes.length) return undefined;

    if (reduce || typeof IntersectionObserver === "undefined") {
      // Content must never stay invisible for someone who asked for less motion.
      nodes.forEach((n) => n.classList.add("is-in"));
      return undefined;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.06 }
    );

    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, ...deps]);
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
```

## `src/main.jsx`

```jsx
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/motion.css";
import "./styles/pages.css";
import "./styles/responsive.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

## `src/pages/About.jsx`

```jsx
import { useState } from "react";
import PageHeader from "../components/ui/PageHeader.jsx";
import Lines from "../components/ui/Lines.jsx";
import { gallerySrcSet } from "../gallery-srcset.js";

/* ==========================================================================
   About  (#/about)
   --------------------------------------------------------------------------
   Production renders three things for this tab (App.jsx:756-762): AboutView,
   ContactView and Contact. This page reproduces the same three in the same
   order — the organisation's story, then the message form, then the contact
   methods — because "#/contact" resolves HERE (route.js:38), so a legacy
   Contact deep link must land on a page that actually has contact on it.

   The 11 `voices` entries are names with nothing attributed to them, so they are
   a name roll, not testimonials. content.js records who has been invited; it
   records nothing that any of them said, and inventing endorsements is exactly
   what the brief forbids.
   ========================================================================== */

export default function About({ t, c, lang, voices }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  return (
    <div className="page">
      <PageHeader
        eyebrow={c.aboutEyebrow}
        lines={c.aboutTitle}
        lede={c.aboutLede}
        lang={lang}
        index="04"
      />

      {/* --- the organisation's story, in production's own three blocks --- */}
      <section className="section section-tight">
        <div className="shell shell-text">
          <article className="about-block" data-reveal="up">
            <h2 lang={klang}>{t.aboutWho}</h2>
            {/* The drop capital is suppressed in Kannada by CSS: an enlarged
                initial consonant is not a Kannada convention and would read as a
                typesetting error rather than an ornament. */}
            <div className="prose prose--dropcap" lang={klang}>
              <p>{t.aboutIntro}</p>
            </div>
          </article>

          <div className="about-figure" data-reveal="mask">
            <img
              src="/gallery/F28A4999.webp"
              srcSet={gallerySrcSet("/gallery/F28A4999.webp")}
              sizes="(min-width: 1025px) 62vw, 92vw"
              alt={kn
                ? "ಆಂಜನೇಯ ಪೂಜಾ ಮಹೋತ್ಸವ ೨೦೨೩ — ಭಕ್ತಿಯ ದಿನ"
                : "Anjaneya Pooja Mahotsava 2023 — a day of devotion"}
              loading="lazy"
              decoding="async"
            />
          </div>

          {[
            [t.aboutS2H, t.aboutS2],
            [t.aboutS3H, t.aboutS3],
          ].map(([heading, body], i) => (
            <article className="about-block" key={heading} data-reveal="up" style={{ "--i": i }}>
              <h2 lang={klang}>{heading}</h2>
              <div className="prose" lang={klang}><p>{body}</p></div>
            </article>
          ))}

          {t.aboutAward && (
            <aside className="award" data-reveal="up">
              <span className="award-mark" aria-hidden="true" />
              <p lang={klang}>{t.aboutAward}</p>
            </aside>
          )}
        </div>
      </section>

      {/* --- the people invited, as a name roll --- */}
      <section className="section section-alt">
        <div className="shell">
          <div className="sec-head" data-stagger>
            <div data-reveal="up">
              <p className="eyebrow" lang={klang}>{t.voicesTitle}</p>
              <Lines as="h2" lines={[t.voicesTitle]} lang={klang} />
            </div>
            <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={klang}>{t.voicesIntro}</p>
          </div>

          <div className="names" data-stagger="fast">
            {[
              [t.voicesScholars, voices.filter((v) => v.group === "scholars")],
              [t.voicesArtists, voices.filter((v) => v.group === "artists")],
            ].map(([label, list]) => (
              <div className="name-group" key={label} data-reveal="left">
                <h3 className="label" lang={klang}>{label}</h3>
                <ul>
                  {list.map((v) => <li key={v.id}>{v.name}</li>)}
                </ul>
              </div>
            ))}
          </div>

          <div className="support" data-reveal="up">
            <div>
              <h3 lang={klang}>{t.supportTitle}</h3>
              <p lang={klang}>{t.supportBody}</p>
            </div>
            <a className="btn btn-solid" href={`mailto:${t.contactEmail}`} lang={klang}>
              {t.supportCta}
            </a>
          </div>
        </div>
      </section>

      {/* --- the message form. Local only: see ContactForm. --- */}
      <section className="section" id="contact">
        <div className="shell">
          <div className="contact-grid">
            <div data-stagger>
              <p className="eyebrow" data-reveal="up" lang={klang}>{c.contactAnchor}</p>
              <Lines as="h2" className="contact-title" lines={[t.messageFormTitle]} lang={klang} data-reveal="lines" />
              <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={klang}>{t.contactSub}</p>

              <div className="contact-methods" data-reveal="up" style={{ "--i": 2 }}>
                <h3 className="label" lang={klang}>{t.contactMethods}</h3>
                <a className="contact-mail" href={`mailto:${t.contactEmail}`}>{t.contactEmail}</a>
                <a className="contact-mail contact-mail--alt" href={`mailto:${t.contactEmailAlt}`}>
                  {t.contactEmailAlt}
                </a>
                <p className="contact-where" lang={klang}>{t.footerLocation}</p>
              </div>
            </div>

            <ContactForm t={t} c={c} lang={lang} />
          </div>
        </div>
      </section>
    </div>
  );
}

/**
 * The message form, reproducing production's real fields: a company honeypot,
 * full name, email, subject and message (ContactView.jsx:79-134), with the real
 * labels, placeholders and the real validation message.
 *
 * It performs NO network request. Production posts to an optional endpoint and
 * falls back to a prepared mailto so a message is never lost; this prototype has
 * no endpoint and no credentials, so it validates and reports. Nothing is sent,
 * nothing is stored, and the production messages table is untouched.
 */
function ContactForm({ t, c, lang }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  const [vals, setVals] = useState({ company: "", name: "", email: "", subject: "", message: "" });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);

  const set = (k) => (e) => setVals({ ...vals, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    // The honeypot: a bot fills it, a person never sees it. Production has the
    // same field, and it stays here so the markup matches what the real form does.
    if (vals.company) return;
    if (!vals.message.trim()) {
      setErr(t.messageRequired);
      setOk(false);
      return;
    }
    if (!vals.name.trim() || !vals.email.trim()) {
      setErr(t.errRequired);
      setOk(false);
      return;
    }
    setErr("");
    setOk(true);
  };

  return (
    <form className="form" onSubmit={submit} noValidate data-reveal="right">
      {/* Hidden from people, present for bots — exactly production's honeypot. */}
      <div className="hp" aria-hidden="true">
        <label htmlFor="ct-company">{kn ? "ಕಂಪನಿ" : "Company"}</label>
        <input
          id="ct-company"
          name="company"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={vals.company}
          onChange={set("company")}
        />
      </div>

      <div className="form-field">
        <label htmlFor="ct-name" lang={klang}>{t.fullName}</label>
        <input id="ct-name" name="name" type="text" autoComplete="name"
          placeholder={t.fullNamePh} value={vals.name} onChange={set("name")} lang={klang} />
      </div>

      <div className="form-field">
        <label htmlFor="ct-email" lang={klang}>{t.emailLabel}</label>
        <input id="ct-email" name="email" type="email" autoComplete="email"
          value={vals.email} onChange={set("email")} />
      </div>

      <div className="form-field">
        <label htmlFor="ct-subject" lang={klang}>{t.subjectLabel}</label>
        <input id="ct-subject" name="subject" type="text"
          placeholder={t.subjectPh} value={vals.subject} onChange={set("subject")} lang={klang} />
      </div>

      <div className="form-field">
        <label htmlFor="ct-message" lang={klang}>{t.messageLabel}</label>
        <textarea id="ct-message" name="message" rows="5"
          placeholder={t.messagePh} value={vals.message} onChange={set("message")} lang={klang} />
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-solid" lang={klang}>{t.sendMessage}</button>
        <p className="form-note" lang={klang}>
          {kn
            ? "ಮಾದರಿ ಪುಟ — ಯಾವುದೇ ಸೇವೆಗೆ ಸಂಪರ್ಕವಿಲ್ಲ, ಸಂದೇಶ ಕಳುಹಿಸಲ್ಪಡುವುದಿಲ್ಲ."
            : "Prototype — connected to no service, so nothing is actually sent."}
        </p>
      </div>

      {err && <p className="form-err" role="alert" lang={klang}>{err}</p>}
      {ok && !err && (
        <p className="form-ok" role="status" lang={klang}>
          {kn
            ? "ಪರಿಶೀಲನೆ ಸರಿಯಾಗಿದೆ. ನಿಜವಾದ ತಾಣದಲ್ಲಿ ಇದು ಸಮಿತಿಗೆ ತಲುಪುತ್ತಿತ್ತು."
            : "Validation passed. On the production site this would be delivered to the Samithi."}
        </p>
      )}
    </form>
  );
}
```

## `src/pages/Events.jsx`

```jsx
import { useState } from "react";
import PageHeader from "../components/ui/PageHeader.jsx";
import Lines from "../components/ui/Lines.jsx";
import { gallerySrcSet } from "../gallery-srcset.js";
import { toKnNum } from "../copy.js";

/* ==========================================================================
   Events  (#/events)
   --------------------------------------------------------------------------
   Real data only: the three programs in content.js eventsList, and the 28-entry
   festivalList. Nothing is invented and past/upcoming is not hardcoded — it is
   computed from each real date against today, so the page stays correct as the
   calendar moves.

   Production keeps held programs visible (App.jsx:105 — "the year's RECORD:
   past programs stay, marked Held"). This page does the same: the held group is
   quieted, not hidden.
   ========================================================================== */

const FESTIVAL_FIRST = 9;

export default function Events({ t, c, lang, events, festivals }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dated = events.map((e) => ({ ...e, when: new Date(e.date + "T00:00:00") }));
  const upcoming = dated.filter((e) => e.when >= today).sort((a, b) => a.when - b.when);
  const held = dated.filter((e) => e.when < today).sort((a, b) => b.when - a.when);
  const featured = upcoming[0] || null;
  const rest = upcoming.slice(1);

  const guestText = (e) => {
    if (!e.guest) return kn ? "—" : "—";
    if (/TBA/i.test(e.guest)) return t.tbaDate;
    return e.guest;
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow={c.eventsEyebrow}
        lines={c.eventsTitle}
        lede={c.eventsLede}
        lang={lang}
        index="02"
      />

      <section className="section section-tight">
        <div className="shell">
          {featured ? (
            <>
              <h2 className="list-title" data-reveal="up" lang={klang}>{t.nextProgram}</h2>
              <article className="featured" data-reveal="mask">
                <div className="featured-media">
                  <img
                    src="/gallery/imga-sEgru_e_BFHf-5SY.webp"
                    srcSet={gallerySrcSet("/gallery/imga-sEgru_e_BFHf-5SY.webp")}
                    sizes="(min-width: 1025px) 46vw, 92vw"
                    alt={kn ? "ಹರಿಕಥೆ — ಶ್ರೀಮತಿ ಅಮೃತ ನಾಯ್ಡು" : "Harikatha by Smt. Amrutha Naidu"}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="featured-flag label" lang={klang}>{t.nextProgram}</span>
                </div>
                <div className="featured-body">
                  <div className="date-block tnum">
                    <span className="d" lang={klang}>{kn ? toKnNum(featured.day) : featured.day}</span>
                    <span className="m">{featured.mon} {featured.when.getFullYear()}</span>
                  </div>
                  <h3 lang={klang}>{featured.title}</h3>
                  <div className="facts">
                    <p className="fact"><span className="k" lang={klang}>{t.whenLabel}</span><span className="tnum" lang={klang}>{featured.date}</span></p>
                    <p className="fact"><span className="k" lang={klang}>{t.whereLabel}</span><span lang={klang}>{featured.venue}</span></p>
                    <p className="fact"><span className="k" lang={klang}>{kn ? "ಅತಿಥಿ" : "Guest"}</span><span lang={klang}>{guestText(featured)}</span></p>
                  </div>
                  <div className="featured-actions">
                    <a
                      className="btn btn-solid"
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(featured.venue)}`}
                      target="_blank" rel="noreferrer noopener" lang={klang}
                    >
                      {t.getDirections}
                    </a>
                  </div>
                </div>
              </article>
            </>
          ) : (
            <p className="empty-note" data-reveal="up" lang={klang}>{t.noUpcoming}</p>
          )}

          {rest.length > 0 && (
            <>
              <h2 className="list-title" data-reveal="up" lang={klang}>{t.upcomingPrograms}</h2>
              <div className="event-list" data-stagger>
                {rest.map((e, i) => (
                  <Row key={e.id} e={e} t={t} kn={kn} klang={klang} guestText={guestText} i={i} />
                ))}
              </div>
            </>
          )}

          {held.length > 0 && (
            <>
              <h2 className="list-title" data-reveal="up" lang={klang}>{t.held}</h2>
              <div className="event-list" data-stagger>
                {held.map((e, i) => (
                  <Row key={e.id} e={e} t={t} kn={kn} klang={klang} guestText={guestText} i={i} held />
                ))}
              </div>
            </>
          )}

          <p className="fine-note" data-reveal="up" lang={klang}>{t.sampleDates}</p>
        </div>
      </section>

      <FestivalCalendar t={t} c={c} lang={lang} festivals={festivals} />
    </div>
  );
}

function Row({ e, t, kn, klang, guestText, i, held }) {
  return (
    <article className={held ? "event-row is-held" : "event-row"} data-reveal="up" style={{ "--i": i }}>
      <div className="event-when tnum">
        <span className="d" lang={klang}>{kn ? toKnNum(e.day) : e.day}</span>
        <span className="m">{e.mon}</span>
      </div>
      <div className="event-main">
        <h3 lang={klang}>{e.title}</h3>
        <p className="event-sub" lang={klang}>{e.venue}</p>
        <p className="event-guest" lang={klang}>
          {kn ? "ಅತಿಥಿ" : "Guest"}: {guestText(e)}
        </p>
      </div>
      <div className="event-side">
        <span className={held ? "badge badge-held" : "badge"}>
          <span className="badge-dot" aria-hidden="true" />
          {held ? t.held : <span className="tnum">{e.date}</span>}
        </span>
      </div>
    </article>
  );
}

/* The festival calendar lives on this page rather than the homepage: it is 28
   entries, and the homepage should not have to carry it. */
function FestivalCalendar({ t, c, lang, festivals }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  const [all, setAll] = useState(false);
  const shown = all ? festivals : festivals.slice(0, FESTIVAL_FIRST);

  return (
    <section className="section section-alt" id="festivals">
      <div className="shell">
        <div className="sec-head" data-stagger>
          <div data-reveal="up">
            <p className="eyebrow" lang={klang}>{t.festivalCalendar}</p>
            <Lines as="h2" lines={[t.festivalCalendar]} lang={klang} />
          </div>
          <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={klang}>{t.festivalNote}</p>
        </div>

        <div className="fest" data-stagger="fast">
          {shown.map((f, i) => (
            <div className="fest-item" key={f.id} data-reveal="up" style={{ "--i": i % 3 }}>
              <h3 lang={klang}>{f.title}</h3>
              <p lang={klang}>{f.snippet}</p>
            </div>
          ))}
        </div>

        {festivals.length > FESTIVAL_FIRST && (
          <div className="fest-more">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setAll((v) => !v)}
              aria-expanded={all}
              lang={klang}
            >
              {all
                ? (kn ? "ಕಡಿಮೆ ನೋಡಿ" : "Show fewer")
                : (kn ? "ಪೂರ್ಣ ಕ್ಯಾಲೆಂಡರ್ ನೋಡಿ" : "Show the full calendar")}
              <span className="tnum" aria-hidden="true">
                {all ? "−" : `+${festivals.length - FESTIVAL_FIRST}`}
              </span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
```

## `src/pages/Gallery.jsx`

```jsx
import { useEffect, useRef, useState } from "react";
import PageHeader from "../components/ui/PageHeader.jsx";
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
  const closeRef = useRef(null);
  const lastFocus = useRef(null);

  // Lightbox keyboard model: Escape closes, arrows move, Tab is kept inside, and
  // focus returns to the tile that opened it.
  useEffect(() => {
    if (open < 0) return undefined;
    lastFocus.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(-1);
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

  const item = open >= 0 ? items[open] : null;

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
                onClick={() => setOpen(i)}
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
        className={open >= 0 ? "lightbox is-open" : "lightbox"}
        role="dialog"
        aria-modal="true"
        aria-label={t.galleryTitle}
        aria-hidden={open < 0}
        onClick={(e) => { if (e.target === e.currentTarget) setOpen(-1); }}
      >
        <button
          type="button"
          ref={closeRef}
          className="lightbox-close"
          onClick={() => setOpen(-1)}
          tabIndex={open >= 0 ? 0 : -1}
          lang={klang}
        >
          {kn ? "ಮುಚ್ಚಿ" : "Close"} <span aria-hidden="true">✕</span>
        </button>

        {item && (
          <figure>
            <img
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
```

## `src/pages/Home.jsx`

```jsx
import { useEffect, useRef, useState } from "react";
import Lines from "../components/ui/Lines.jsx";
import { gallerySrcSet, REDESIGN_SIZES } from "../gallery-srcset.js";
import { useParallax, usePrefersReducedMotion, useCoarsePointer } from "../hooks/useMotion.js";
import { PROGRAM_PLAYLISTS, playlistUrl, toKnNum } from "../copy.js";
import { hrefFor } from "../router.js";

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

  return (
    <div className="page">
      <Hero t={t} c={c} lang={lang} next={next} />
      <NextProgram t={t} c={c} lang={lang} next={next} onNavigate={onNavigate} />
      <WhatWeDo t={t} c={c} lang={lang} />
      <Watch t={t} c={c} lang={lang} />
      <GalleryStrip t={t} c={c} lang={lang} gallery={gallery} onNavigate={onNavigate} />
    </div>
  );
}

/* --------------------------------------------------------------------------
   Hero — full viewport, layered, two parallax planes at different rates
   -------------------------------------------------------------------------- */
function Hero({ t, c, lang, next }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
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
      <div className="shell hero-grid">
        <div className="hero-copy hero-stagger">
          <p className="eyebrow" lang={klang}>{c.heroKicker}</p>

          <Lines as="h1" className="hero-title" lines={c.heroTitle} lang={klang} />

          {/* The brand line, verbatim, in both languages. */}
          <p className="hero-sub lede" lang={klang}>{c.brandLine}</p>

          <div className="hero-ctas">
            <a className="btn btn-solid" href={hrefFor("events")} lang={klang}>{c.heroCtaA}</a>
            <a className="btn btn-ghost" href={hrefFor("about")} lang={klang}>{c.heroCtaB}</a>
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
            <img src="/omkar-logo.png" alt="" width="56" height="56" />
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
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  return (
    <section className="section section-alt">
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
            <div className="featured-media">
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
    <section className="section" id="what-we-do">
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

          <div className="sticky-scroll">
            {PILLARS.map((p, i) => (
              <article
                key={p.key}
                className={i === active ? "pillar-block is-active" : "pillar-block"}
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
                <h3 lang={klang}>{t[p.key]}</h3>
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
    <section className="section section-alt">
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
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  // Six tiles, matching production's STRIP_SIZE (src/utils/gallery.js:124).
  const strip = gallery.slice(0, 6);

  return (
    <section className="section">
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
```

## `src/router.js`

```javascript
import { useCallback, useEffect, useState } from "react";

/* ==========================================================================
   Routing
   --------------------------------------------------------------------------
   The production app routes on the FRAGMENT ("#/gallery"), decided in one place
   by src/utils/route.js. This mirrors that contract exactly, because the brief
   is explicit that deep links and browser history must not break:

     TABS                 hub · events · gallery · about      (the real four)
     "#/contact"      →   about      legacy deep link: Contact was merged into
                                     About, and production still resolves it
     "#/donate"       →   hub        retired deep link; falls through rather
                                     than landing on a dead route
     unknown hash     →   hub

   Two differences from production, both deliberate and both out of scope for a
   design prototype:
     - "#/admin" and "?admin=1" are NOT handled. The dashboard is behind Google
       sign-in, and this prototype has no credentials and must not acquire any.
       An "#/admin" link therefore resolves to the hub instead of a dead route.
     - The Supabase auth callback markers ("#access_token=…") are not parsed,
       for the same reason.

   The public tab list and its labels come from the real app:
   Header.jsx lines 21-24 use t.contentHub / t.events / t.galleryTab / t.aboutTab,
   which are "Home", "Events", "Gallery", "About".
   ========================================================================== */

export const TABS = ["hub", "events", "gallery", "about"];

/** Address bar → tab. Same precedence and same aliases as production. */
export function tabFromHash(location = typeof window !== "undefined" ? window.location : null) {
  if (!location) return "hub";

  const hash = location.hash || "";
  const search = location.search || "";

  // "#/gallery" → "gallery". Splitting on the auth markers matches production,
  // so a callback the SDK has not cleaned out of the fragment cannot hijack a
  // real navigation click.
  const h = hash.replace(/^#\/?/, "").split(/[?#&]/)[0];

  if (TABS.includes(h)) return h;
  if (h === "contact") return "about"; // legacy deep link
  if (h === "donate") return "hub";    // retired deep link

  if (new URLSearchParams(search).get("admin") === "1") return "hub";

  return "hub";
}

/** The URL a tab lives at. Written out so nav, footer and page links agree. */
export const hrefFor = (tab) => `#/${tab}`;

/**
 * Fragment routing with real history entries.
 *
 * `push` writes a new hash, so the browser's Back button walks the visitor back
 * through the pages they actually visited — the production app behaves the same
 * way, and a prototype that broke Back would be hiding a regression.
 */
export function useRoute() {
  const [tab, setTabState] = useState(tabFromHash);

  useEffect(() => {
    const onHash = () => setTabState(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = useCallback((next) => {
    const target = TABS.includes(next) ? next : "hub";
    if (tabFromHash() === target) return;
    // Assigning to location.hash creates a history entry; replaceState would
    // silently swallow Back.
    window.location.hash = `/${target}`;
  }, []);

  return [tab, navigate];
}
```

## `src/styles/base.css`

```css
/* ==========================================================================
   Reset, ground, and the typographic system
   --------------------------------------------------------------------------
   Typography is the load-bearing element of this design, so it gets the most
   comment space in the stylesheet. The rules below are not decoration: each one
   fixes a specific way a page otherwise looks unfinished.
   ========================================================================== */

*, *::before, *::after { box-sizing: border-box; }
* { margin: 0; padding: 0; }

html {
  scroll-behavior: smooth;
  /* The nav is fixed, so an in-page anchor would otherwise hide its own target
     underneath it. */
  scroll-padding-top: calc(var(--nav-h) + var(--s-5));
  -webkit-text-size-adjust: 100%;
  /* Stop Chrome/Firefox inflating text in landscape on a short viewport. */
  text-size-adjust: 100%;
}

body {
  position: relative;
  /* svh, not vh: on iOS the collapsed URL bar is part of vh, so a 100vh body is
     taller than the visible viewport and produces a small dead overscroll at the
     bottom of short pages. */
  min-height: 100svh;
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-body);
  font-size: var(--fs-body);
  font-weight: 400;
  line-height: var(--lh-body);
  letter-spacing: var(--ls-body);
  /* Horizontal overflow on a phone is the fastest way a redesign reads as
     broken. Clipped once, at the root, instead of patched per component. */
  overflow-x: hidden;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
  /* Ligatures and real small capitals where the face offers them; oldstyle
     figures OFF, because tabular lining figures are what a date block needs. */
  font-feature-settings: "liga" 1, "kern" 1, "calt" 1;
  font-variant-numeric: lining-nums proportional-nums;
  transition: background-color var(--t-med) var(--ease-out), color var(--t-med) var(--ease-out);
}

#root { position: relative; z-index: 2; }

::selection { background: var(--accent); color: var(--bg-deep); }

a { color: inherit; text-decoration: none; }
img, svg, video { display: block; max-width: 100%; }
button, input, textarea, select { font: inherit; color: inherit; }
ul, ol { list-style: none; }

/* ==========================================================================
   Headings
   --------------------------------------------------------------------------
   Cormorant Garamond is a high-contrast revival. Two consequences drive every
   rule here:

   1. It runs SMALL for its point size, so the display steps are set larger than
      the same optical size in a text face.
   2. Its hairlines disappear when synthesised bold. Weight stays at 300-400 for
      large sizes and only rises to 500-600 below about 24px, where the strokes
      are thick enough to carry it. Emphasis at display size comes from SCALE and
      from the single italic accent word — never from weight.

   Tracking tightens as size grows. That is optical, not arbitrary: at 100px the
   same absolute letter gap reads as a chasm, and at 12px it reads as cramped.
   ========================================================================== */
h1, h2, h3, h4, .display {
  font-family: var(--font-display);
  font-weight: 300;
  color: var(--text);
  /* Balance stops an orphaned last word on a wrapped headline, which is the most
     common single tell of an unart-directed page. */
  text-wrap: balance;
  font-feature-settings: "liga" 1, "dlig" 1, "kern" 1;
}

:root[data-theme="light"] h1,
:root[data-theme="light"] h2,
:root[data-theme="light"] h3,
:root[data-theme="light"] h4,
:root[data-theme="light"] .display { color: var(--ink-display); }

h1 { font-size: var(--fs-hero); line-height: var(--lh-hero); letter-spacing: var(--ls-hero); }
h2 { font-size: var(--fs-h2);   line-height: var(--lh-h2);   letter-spacing: var(--ls-h2); }
h3 { font-size: var(--fs-h3);   line-height: var(--lh-h3);   letter-spacing: var(--ls-h3); }
/* h4 is the smallest heading in the scale, so it is the one place the display
   face goes to 500 unconditionally: at this size Cormorant's hairlines are too
   thin to hold their shape, and synthesised bold is what makes a display serif
   look cheap. Larger headings stay at 300-400 and take their emphasis from scale
   and from a single italic accent word instead. */
h4 { font-size: var(--fs-h4); line-height: 1.24; letter-spacing: -0.004em; font-weight: 500; }

b, strong { font-weight: 600; }

/* A page-level title is the one place the display face goes to 400: it has to
   carry the page alone, without a surrounding composition. */
.page-title { font-weight: 400; }

/* ==========================================================================
   Kannada
   --------------------------------------------------------------------------
   Kannada is set as carefully as English, not fallen back to. Four rules, each
   with a reason:

   1. LINE HEIGHT 1.9 for body. Kannada carries tall vowel signs above and below
      the baseline — ೃ ೂ ೄ — and a Latin 1.72 clips them. This is the single most
      visible defect in a bilingual site that reuses its Latin leading.
   2. TRACKING ALWAYS NORMAL. Letter-spacing pulls conjunct consonants apart from
      their subjoined forms and separates a vowel sign from its syllable. So the
      eyebrows, which get +0.24em in Latin, get none in Kannada.
   3. NO CASE TRANSFORM. text-transform is a no-op on Kannada, but uppercase is
      never applied, so a mixed EN/KN label cannot come out half-tracked.
   4. ITS OWN SERIF. Noto Serif Kannada, not the Latin display face: Cormorant
      has no Kannada glyphs at all, and a device-default fallback is how a phone
      ends up showing boxes.
   ========================================================================== */
[lang="kn"] {
  font-family: var(--font-kn-body);
  line-height: 1.9;
  letter-spacing: normal;
  font-feature-settings: "kern" 1;
}

h1[lang="kn"], h2[lang="kn"], h3[lang="kn"], h4[lang="kn"],
.display[lang="kn"], [lang="kn"] h1, [lang="kn"] h2, [lang="kn"] h3 {
  font-family: var(--font-kn-display);
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: normal;
}

/* Kannada display needs a size bump too — Noto Serif Kannada sits visually
   smaller than Cormorant at the same px, so equal sizes would make the Kannada
   page look a step quieter than the English one. */
h1[lang="kn"] { font-size: calc(var(--fs-hero) * 0.72); line-height: 1.28; }
h2[lang="kn"] { font-size: calc(var(--fs-h2) * 0.78); line-height: 1.34; }
h3[lang="kn"] { font-size: calc(var(--fs-h3) * 0.88); }

/* ==========================================================================
   Layout primitives
   ========================================================================== */
.shell {
  width: 100%;
  max-width: var(--maxw);
  margin-inline: auto;
  padding-inline: var(--gutter);
}
.shell-text { max-width: var(--maxw-text); }

.section { padding-block: var(--section-y); position: relative; }
.section-tight { padding-block: clamp(56px, 7vh, 96px); }

/* ==========================================================================
   The eyebrow
   --------------------------------------------------------------------------
   Set in Jost capitals at 11px with 0.24em tracking — not in a mono face. Using
   the body family for the label keeps the system to two Latin faces, which is
   what stops a page looking like it was assembled from five libraries.
   ========================================================================== */
.eyebrow {
  display: flex;
  align-items: center;
  gap: var(--s-3);
  font-family: var(--font-body);
  font-size: var(--fs-eyebrow);
  font-weight: 500;
  letter-spacing: var(--ls-eyebrow);
  text-transform: uppercase;
  color: var(--accent-text);
  line-height: 1.4;
}
.eyebrow::before {
  content: "";
  width: 28px;
  height: 1px;
  background: currentColor;
  opacity: 0.5;
  flex: none;
}
/* Kannada eyebrows drop the tracking and the case, per rule 2 and 3 above. */
.eyebrow[lang="kn"] {
  font-family: var(--font-kn-body);
  font-size: var(--fs-micro);
  font-weight: 500;
  letter-spacing: normal;
  text-transform: none;
  line-height: 1.7;
}

/* ==========================================================================
   The accent word
   --------------------------------------------------------------------------
   One per heading, never two. Cormorant's italic is a genuinely different
   drawing, not a slanted roman, so this reads as emphasis rather than as a font
   that failed to load.
   ========================================================================== */
.accent-word {
  position: relative;
  font-style: italic;
  font-weight: 400;
  color: var(--accent-text);
}
.accent-word::after {
  content: "";
  position: absolute;
  left: 0.02em; right: 0.02em;
  bottom: 0.04em;
  height: 0.055em;
  min-height: 2px;
  background: var(--accent);
  opacity: 0.4;
  border-radius: 1px;
}

/* ==========================================================================
   Body copy
   ========================================================================== */
.lede {
  font-size: var(--fs-lede);
  font-weight: 300;
  line-height: var(--lh-lede);
  color: var(--text-2);
  /* 60ch is the longest measure that still lets the eye find the next line
     without a saccade miss. Every prose block in the app is capped at it. */
  max-width: 60ch;
}

.prose { max-width: var(--maxw-text); font-size: var(--fs-body); line-height: 1.8; color: var(--text-2); }
.prose p + p { margin-top: 1.15em; }
.prose[lang="kn"] { line-height: 2; }

/* The first paragraph of the About page takes a drop capital. It is set in the
   display face with a float, so it never disturbs the measure of the text
   beside it, and it is suppressed in Kannada, where an enlarged initial
   consonant is not a convention and would look like a typesetting error. */
.prose--dropcap > p:first-of-type::first-letter {
  float: left;
  font-family: var(--font-display);
  font-size: 3.55em;
  font-weight: 400;
  line-height: 0.82;
  padding-right: 0.09em;
  margin-top: 0.06em;
  color: var(--accent-text);
}
.prose--dropcap[lang="kn"] > p:first-of-type::first-letter {
  float: none;
  font-size: inherit;
  font-family: inherit;
  line-height: inherit;
  padding: 0;
  margin: 0;
  color: inherit;
}


.label {
  font-family: var(--font-body);
  font-size: var(--fs-eyebrow);
  font-weight: 500;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--muted);
}
.label[lang="kn"] { font-family: var(--font-kn-body); letter-spacing: normal; text-transform: none; font-size: var(--fs-micro); }

/* Tabular figures wherever numbers align in a column — dates, counts. */
.tnum { font-variant-numeric: lining-nums tabular-nums; }

/* ==========================================================================
   Focus and skip link
   ========================================================================== */
:focus { outline: none; }
:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 3px;
  border-radius: var(--r-xs);
}

.skip-link {
  position: fixed;
  left: var(--s-4);
  top: var(--s-4);
  z-index: 400;
  padding: 11px 20px;
  background: var(--accent);
  color: var(--bg-deep);
  border-radius: var(--r-pill);
  font-weight: 600;
  font-size: var(--fs-small);
  /* Off screen by transform, not by `top`: animating `top` is a layout
     property and would reflow every frame of the reveal. */
  transform: translate3d(0, -180%, 0);
  opacity: 0;
  pointer-events: none;
  transition: transform var(--t-fast) var(--ease-expo), opacity var(--t-fast) var(--ease-out);
}
.skip-link:focus { transform: none; opacity: 1; pointer-events: auto; }
```

## `src/styles/components.css`

```css
/* ==========================================================================
   Shared components
   ========================================================================== */

/* ---- buttons -------------------------------------------------------------
   Three weights, one geometry. The transition list is explicit rather than
   `all`, and no box property is animated, so a hover can never reflow. */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--s-2);
  padding: 14px 30px;
  min-height: 48px;                     /* touch target */
  border: 1px solid transparent;
  border-radius: var(--r-pill);
  font-family: var(--font-body);
  font-size: var(--fs-small);
  font-weight: 500;
  letter-spacing: 0.012em;
  cursor: pointer;
  white-space: nowrap;
  --btn-sweep: rgba(255, 255, 255, 0.16);
  transition:
    transform var(--t-fast) var(--ease-expo),
    background-color var(--t-med) var(--ease-out),
    border-color var(--t-med) var(--ease-out),
    color var(--t-med) var(--ease-out),
    box-shadow var(--t-med) var(--ease-expo);
}

.btn-solid {
  background: var(--accent);
  color: var(--bg-deep);
  --btn-sweep: rgba(255, 255, 255, 0.22);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.2);
}
.btn-solid:hover { transform: translate3d(0, -2px, 0); box-shadow: 0 16px 36px rgba(0, 0, 0, 0.26); }

.btn-ghost {
  border-color: var(--line-strong);
  background: color-mix(in srgb, var(--surface) 55%, transparent);
  color: var(--text);
  --btn-sweep: var(--accent-soft);
}
.btn-ghost:hover { border-color: var(--accent); color: var(--accent-text); transform: translate3d(0, -2px, 0); }

/* ---- the drawn link ------------------------------------------------------ */
.link-arrow {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-size: var(--fs-small);
  font-weight: 500;
  letter-spacing: 0.01em;
  color: var(--accent-text);
  position: relative;
  padding-bottom: 4px;
}
.link-arrow::after {
  content: "";
  position: absolute;
  left: 0; right: 0; bottom: 0;
  height: 1px;
  background: currentColor;
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 0.5s var(--ease-expo);
}
.link-arrow:hover::after, .link-arrow:focus-visible::after { transform: scaleX(1); }
.link-arrow .arw { transition: transform 0.45s var(--ease-expo); }
.link-arrow:hover .arw { transform: translate3d(5px, 0, 0); }

/* ---- navigation ----------------------------------------------------------
   No backdrop-filter. A continuously blurred fixed layer is recomposited on
   every scroll frame — the cost that makes iOS Safari drop frames. A 94% opaque
   ground plus a hairline reads the same for nothing.

   The bar's HEIGHT NEVER CHANGES. Condensing a fixed nav on scroll means
   animating height, which relayouts every child on every frame and shifts the
   drawer's `top` with it. Instead the bar stays at a constant 76px and only its
   ground, hairline and the mark's scale change — all compositor-side, all free.
   A constant height is also what keeps the drawer's inset stable and the page
   free of cumulative layout shift. */
.nav {
  position: fixed;
  inset: 0 0 auto 0;
  z-index: 100;
  height: var(--nav-h);
  display: flex;
  align-items: center;
  border-bottom: 1px solid transparent;
  transition: background-color var(--t-med) var(--ease-out),
    border-color var(--t-med) var(--ease-out);
}
.nav.is-solid {
  background: color-mix(in srgb, var(--bg) 94%, transparent);
  border-bottom-color: var(--line);
}
.nav-inner {
  width: 100%;
  max-width: var(--maxw);
  margin-inline: auto;
  padding-inline: var(--gutter);
  display: flex;
  align-items: center;
  gap: var(--s-6);
}

.brand { display: inline-flex; align-items: center; gap: 12px; margin-right: auto; }
.brand img {
  width: 38px; height: 38px; object-fit: contain; flex: none;
  /* Scaled, never resized: resizing the mark would reflow the wordmark beside
     it on every frame of the scroll transition. */
  transition: transform var(--t-med) var(--ease-expo);
}
.is-solid .brand img { transform: scale(0.86); }
.brand-text { display: flex; flex-direction: column; line-height: 1.18; }
.brand-name {
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 500;
  letter-spacing: 0.045em;
  color: var(--text);
}
:root[data-theme="light"] .brand-name { color: var(--ink-display); }
.brand-sub {
  font-size: 9px;
  font-weight: 500;
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: var(--muted);
}

.nav-tabs { display: flex; align-items: center; gap: clamp(18px, 2.4vw, 36px); }
.nav-link {
  font-size: 13.5px;
  font-weight: 450;
  letter-spacing: 0.022em;
  color: var(--text-2);
  padding-block: 8px;
  transition: color var(--t-fast) var(--ease-out);
}
.nav-link:hover, .nav-link[aria-current="page"] { color: var(--text); }
:root[data-theme="light"] .nav-link[aria-current="page"] { color: var(--ink-display); }

.nav-tools { display: flex; align-items: center; gap: var(--s-2); }

.tool-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 40px;
  min-width: 40px;
  padding-inline: 13px;
  border: 1px solid var(--line);
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--text-2);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: border-color var(--t-fast) var(--ease-out), color var(--t-fast) var(--ease-out),
    background-color var(--t-fast) var(--ease-out);
}
.tool-btn:hover { border-color: var(--line-strong); color: var(--text); background: var(--accent-soft); }
.tool-btn--icon { padding-inline: 0; width: 40px; }
.tool-btn[lang="kn"] { font-family: var(--font-kn-body); letter-spacing: normal; font-size: 12.5px; }
.nav-burger { display: none; }

/* ---- mobile drawer -------------------------------------------------------
   Transform and opacity only. Height is never animated, so opening it cannot
   shift the page. Links stagger in from the left by 40ms each. */
.drawer {
  position: fixed;
  inset: var(--nav-h) 0 auto 0;
  z-index: 99;
  background: var(--bg);
  border-bottom: 1px solid var(--line);
  padding: var(--s-5) var(--gutter) calc(var(--s-6) + env(safe-area-inset-bottom, 0px));
  transform: translate3d(0, -14px, 0);
  opacity: 0;
  visibility: hidden;
  transition: transform var(--t-med) var(--ease-expo), opacity var(--t-med) var(--ease-out),
    visibility 0s linear var(--t-med);
}
.drawer.is-open {
  transform: none; opacity: 1; visibility: visible;
  transition: transform var(--t-med) var(--ease-expo), opacity var(--t-med) var(--ease-out), visibility 0s;
}
.drawer-tabs { display: flex; flex-direction: column; }
.drawer-tabs a {
  display: flex;
  align-items: baseline;
  gap: var(--s-4);
  padding: 15px 0;
  font-family: var(--font-display);
  font-size: 27px;
  font-weight: 400;
  letter-spacing: -0.01em;
  color: var(--text);
  border-bottom: 1px solid var(--line);
  transform: translate3d(-10px, 0, 0);
  opacity: 0;
  transition: transform 0.5s var(--ease-expo), opacity 0.4s var(--ease-out), color var(--t-fast) var(--ease-out);
  transition-delay: calc(var(--i, 0) * 40ms);
}
.drawer.is-open .drawer-tabs a { transform: none; opacity: 1; }
.drawer-tabs a[aria-current="page"] { color: var(--accent-text); }
.drawer-index { font-family: var(--font-body); font-size: 10px; letter-spacing: 0.16em; color: var(--muted); }
.drawer-contact {
  display: inline-flex; align-items: center; gap: 8px;
  margin-top: var(--s-5);
  font-size: var(--fs-small); font-weight: 500; color: var(--accent-text);
}

/* ---- section furniture --------------------------------------------------- */
.section-alt {
  background: color-mix(in srgb, var(--bg-deep) 55%, transparent);
  border-block: 1px solid var(--line);
}

.sec-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 0.72fr);
  gap: var(--s-6);
  align-items: end;
  margin-bottom: clamp(40px, 6vh, 76px);
}
.sec-head h2 { margin-top: var(--s-4); }
.sec-head .lede { padding-bottom: 8px; }
.sec-head-link { padding-bottom: 14px; justify-self: end; }
.sec-head--center { grid-template-columns: minmax(0, 1fr); text-align: center; justify-items: center; }
.sec-head--center .eyebrow { justify-content: center; }

.list-title {
  font-family: var(--font-body);
  font-size: var(--fs-eyebrow);
  font-weight: 500;
  letter-spacing: var(--ls-eyebrow);
  text-transform: uppercase;
  color: var(--accent-text);
  margin-block: clamp(48px, 7vh, 84px) var(--s-4);
  padding-bottom: var(--s-3);
  border-bottom: 1px solid var(--line);
}
.list-title[lang="kn"] { font-family: var(--font-kn-body); letter-spacing: normal; text-transform: none; font-size: var(--fs-micro); }
.list-title:first-child { margin-top: 0; }

.fine-note { margin-top: var(--s-5); font-size: var(--fs-micro); line-height: 1.7; color: var(--muted); max-width: 68ch; }
.fine-note--muted { opacity: 0.82; font-style: italic; }
.empty-note {
  padding: var(--s-6);
  border: 1px dashed var(--line-strong);
  border-radius: var(--r-md);
  color: var(--muted);
  font-size: var(--fs-small);
}

/* ---- featured program ---------------------------------------------------- */
.featured {
  display: grid;
  grid-template-columns: minmax(0, 1.02fr) minmax(0, 0.98fr);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  overflow: hidden;
  background: var(--surface);
  box-shadow: var(--shadow-1), var(--inset-hi);
}
.featured-media { position: relative; min-height: 340px; overflow: hidden; }
.featured-media img {
  width: 100%; height: 100%; object-fit: cover;
  filter: var(--img-filter);
  transition: transform 1.3s var(--ease-expo);
}
.featured:hover .featured-media img { transform: scale(1.04); }
.featured-flag {
  position: absolute; top: var(--s-4); left: var(--s-4); z-index: 2;
  padding: 6px 13px;
  border-radius: var(--r-pill);
  background: var(--accent); color: var(--bg-deep);
  font-size: 9.5px; letter-spacing: 0.17em;
}
.featured-body {
  padding: clamp(26px, 3.6vw, 50px);
  display: flex; flex-direction: column; gap: var(--s-4); justify-content: center;
}
.featured-body h3 { font-size: clamp(28px, 3.2vw, 42px); line-height: 1.08; letter-spacing: -0.02em; }
.featured-actions { display: flex; flex-wrap: wrap; gap: var(--s-3); margin-top: var(--s-4); }

.date-block { display: flex; align-items: baseline; gap: 12px; }
.date-block .d {
  font-family: var(--font-display);
  font-size: 56px; font-weight: 300; line-height: 0.86;
  color: var(--accent-text);
}
.date-block .m { font-size: 11px; font-weight: 500; letter-spacing: 0.2em; text-transform: uppercase; color: var(--muted); }

.facts { display: flex; flex-direction: column; gap: 11px; }
.fact { display: flex; gap: var(--s-4); align-items: baseline; font-size: var(--fs-small); color: var(--text-2); line-height: 1.6; }
.fact .k {
  flex: none; min-width: 62px;
  font-size: 9.5px; font-weight: 500; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted);
}
.fact .k[lang="kn"] { font-family: var(--font-kn-body); letter-spacing: normal; text-transform: none; font-size: 11.5px; }

.badge {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 6px 13px;
  border-radius: var(--r-pill);
  background: var(--accent-soft); color: var(--accent-text);
  font-size: 9.5px; font-weight: 500; letter-spacing: 0.15em; text-transform: uppercase;
}
.badge-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; flex: none; }
.badge-held { background: color-mix(in srgb, var(--muted) 15%, transparent); color: var(--muted); }

/* ---- event rows ---------------------------------------------------------- */
.event-list { display: grid; gap: var(--s-3); }
/* The middle column. `min-width: 0` is load-bearing, not decorative: a grid item
   defaults to `min-width: auto`, so a long venue or guest string would refuse to
   shrink and push the row wider than its container — the usual cause of mobile
   horizontal overflow in a three-column grid. */
.event-main { min-width: 0; }
.event-row {
  display: grid;
  grid-template-columns: 104px minmax(0, 1fr) auto;
  gap: var(--s-6);
  align-items: center;
  padding: var(--s-6);
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: color-mix(in srgb, var(--surface) 48%, transparent);
  transition: border-color var(--t-med) var(--ease-out), background-color var(--t-med) var(--ease-out),
    transform 0.5s var(--ease-expo);
}
.event-row:hover { border-color: var(--line-strong); background: var(--surface); transform: translate3d(5px, 0, 0); }
.event-row h3 { font-size: clamp(21px, 2vw, 27px); font-weight: 400; letter-spacing: -0.012em; line-height: 1.16; }
.event-sub { font-size: 13px; color: var(--text-2); margin-top: 6px; }
.event-guest { font-size: 12.5px; color: var(--muted); margin-top: 3px; }
.event-when { display: flex; flex-direction: column; gap: 3px; }
.event-when .d { font-family: var(--font-display); font-size: 38px; font-weight: 300; line-height: 0.94; color: var(--accent-text); }
.event-when .m { font-size: 9.5px; font-weight: 500; letter-spacing: 0.2em; text-transform: uppercase; color: var(--muted); }
/* Held programs are quieted, never hidden: production keeps them as the year's
   record (App.jsx:105). Opacity is paint-only, so dimming cannot reflow the list. */
.event-row.is-held { opacity: 0.66; }
.event-row.is-held:hover { opacity: 1; }
.event-row.is-held h3 { color: var(--text-2); }
.event-row.is-held .event-when .d { color: var(--muted); }

/* ---- festival grid -------------------------------------------------------
   Hairline-separated cells rather than cards: 28 items would become 28 boxes,
   and 28 boxes is noise. A grid of rules stays calm at any count. */
.fest {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  /* Hairlines are drawn by the ITEMS (top + left) and closed off by the container
     (right + bottom) — deliberately NOT the usual "1px gap over a coloured
     container background" trick. There are 28 festivals, and 28 divides by
     neither 3 (desktop) nor 2 (tablet), so that trick leaves the trailing empty
     cells showing through as solid coloured blocks at the end of the grid.
     With per-item hairlines an unfinished last row is simply open space, at any
     column count, and nothing has to be measured in JS to work it out. */
  border-right: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}
.fest-item {
  padding: var(--s-5) var(--s-5) var(--s-6);
  border-top: 1px solid var(--line);
  border-left: 1px solid var(--line);
  transition: background-color var(--t-med) var(--ease-out);
}
.fest-item:hover { background: color-mix(in srgb, var(--surface) 62%, transparent); }
.fest-item h3 { font-size: 19px; font-weight: 400; margin-bottom: 7px; line-height: 1.28; }
.fest-item p { font-size: 12.5px; line-height: 1.68; color: var(--muted); }
.fest-more { margin-top: var(--s-6); display: flex; justify-content: center; }

/* ---- gallery grid -------------------------------------------------------- */
.gal { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--s-3); }
.gal-item {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
  aspect-ratio: 1 / 1;
  padding: 0;
  cursor: pointer;
  text-align: left;
  font: inherit;
}
.gal-wide { grid-column: span 2; aspect-ratio: 16 / 10; }
.gal-item img {
  width: 100%; height: 100%; object-fit: cover;
  filter: var(--img-filter);
  transition: transform 1.2s var(--ease-expo), filter var(--t-med) var(--ease-out);
}
.gal-item:hover img, .gal-item:focus-visible img { transform: scale(1.055); }
.gal-item::after {
  content: "";
  position: absolute; inset: 0;
  background: linear-gradient(to top, rgba(14, 6, 9, 0.82), transparent 54%);
  opacity: 0;
  transition: opacity var(--t-med) var(--ease-out);
}
.gal-item:hover::after, .gal-item:focus-visible::after { opacity: 1; }
.gal-cap {
  position: absolute; left: var(--s-4); right: var(--s-4); bottom: var(--s-4); z-index: 2;
  font-size: 12.5px; line-height: 1.55; color: rgba(244, 234, 216, 0.95);
  opacity: 0; transform: translate3d(0, 9px, 0);
  transition: opacity var(--t-med) var(--ease-out), transform 0.5s var(--ease-expo);
}
.gal-item:hover .gal-cap, .gal-item:focus-visible .gal-cap { opacity: 1; transform: none; }
/* Hover does not exist on a phone, so the caption is permanently legible there
   rather than being information a touch user never receives. */
@media (hover: none) {
  .gal-item::after { opacity: 1; }
  .gal-cap { opacity: 1; transform: none; }
}

/* ---- lightbox ------------------------------------------------------------ */
.lightbox {
  position: fixed; inset: 0; z-index: 300;
  display: grid; place-items: center;
  padding: var(--s-7) var(--gutter);
  background: rgba(8, 4, 6, 0.95);
  opacity: 0; visibility: hidden;
  transition: opacity var(--t-med) var(--ease-out), visibility 0s linear var(--t-med);
}
.lightbox.is-open { opacity: 1; visibility: visible; transition: opacity var(--t-med) var(--ease-out), visibility 0s; }
.lightbox figure { max-width: 1060px; width: 100%; }
.lightbox img { width: 100%; max-height: 72vh; object-fit: contain; border-radius: var(--r-sm); }
.lightbox figcaption { margin-top: var(--s-4); color: #f4ead8; font-size: var(--fs-small); text-align: center; line-height: 1.6; }
.lb-hint { display: block; margin-top: 10px; color: rgba(244, 234, 216, 0.5); }
.lightbox-close {
  position: absolute; top: var(--s-5); right: var(--gutter);
  height: 46px; min-width: 46px; padding-inline: 18px;
  border: 1px solid rgba(244, 234, 216, 0.26);
  border-radius: var(--r-pill);
  background: transparent; color: #f4ead8;
  font-size: 12.5px; font-weight: 500; cursor: pointer;
  transition: border-color var(--t-fast) var(--ease-out), background-color var(--t-fast) var(--ease-out);
}
.lightbox-close:hover { border-color: rgba(244, 234, 216, 0.6); background: rgba(244, 234, 216, 0.08); }

/* ---- forms --------------------------------------------------------------- */
.form { display: flex; flex-direction: column; gap: var(--s-5); }
.form-field { display: flex; flex-direction: column; gap: 9px; }
.form-field label {
  font-size: 10px; font-weight: 500; letter-spacing: 0.17em; text-transform: uppercase; color: var(--muted);
}
.form-field label[lang="kn"] { font-family: var(--font-kn-body); letter-spacing: normal; text-transform: none; font-size: var(--fs-micro); }
.form-field input, .form-field textarea {
  width: 100%;
  padding: 14px 16px;
  min-height: 48px;
  background: var(--surface);
  border: 1px solid var(--line-strong);
  border-radius: var(--r-sm);
  color: var(--text);
  font-size: var(--fs-small);
  font-weight: 400;
  transition: border-color var(--t-fast) var(--ease-out), box-shadow var(--t-fast) var(--ease-out);
  resize: vertical;
}
.form-field input::placeholder, .form-field textarea::placeholder { color: var(--muted); opacity: 0.72; }
.form-field input:focus, .form-field textarea:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
  outline: none;
}
/* The honeypot is visually removed but present in the DOM, exactly as
   production's is. `display:none` would stop some bots filling it. */
.hp { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
.form-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-4); }
.form-note { font-size: var(--fs-micro); color: var(--muted); max-width: 40ch; line-height: 1.6; }
.form-err { font-size: var(--fs-small); color: var(--terracotta); font-weight: 500; }
.form-ok { font-size: var(--fs-small); color: var(--forest); font-weight: 500; }
:root[data-theme="dark"] .form-ok { color: #7fae92; }

/* ---- footer -------------------------------------------------------------- */
.footer { position: relative; padding-top: clamp(64px, 9vh, 112px); overflow: hidden; }
.footer-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) repeat(3, minmax(0, 1fr));
  gap: clamp(32px, 4.4vw, 64px);
  padding-bottom: clamp(48px, 7vh, 88px);
}
.footer-brand img { width: 52px; height: 52px; object-fit: contain; margin-bottom: var(--s-4); }
.footer-name { font-size: 23px; font-weight: 500; letter-spacing: 0.03em; margin-bottom: 8px; }
.footer-org { font-size: 13px; line-height: 1.75; color: var(--text-2); max-width: 32ch; }
.footer-pranaams { margin-top: var(--s-4); font-size: 12px; color: var(--muted); font-style: italic; }
.footer-col-title { margin-bottom: var(--s-4); color: var(--accent-text); }
.footer-col ul { display: flex; flex-direction: column; gap: 11px; }
.footer-col ul a {
  display: flex; flex-direction: column; gap: 3px;
  font-size: 13.5px; color: var(--text-2);
  transition: color var(--t-fast) var(--ease-out), transform 0.4s var(--ease-expo);
}
.footer-col ul a:hover { color: var(--accent-text); transform: translate3d(3px, 0, 0); }
.footer-mail { font-size: 12.5px; color: var(--muted); overflow-wrap: anywhere; }
.footer-venue { font-size: 13.5px; line-height: 1.75; color: var(--text-2); margin-bottom: var(--s-4); }
/* Sits directly under the venue line, so it takes a small top gap rather than the
   rhythm used between footer columns. */
.footer-directions { margin-top: 2px; }

/* The closing wordmark: one piece of ornament, clipped by its own container so
   it can never become horizontal overflow. */
.footer-wordmark {
  display: flex; flex-direction: column; align-items: center;
  gap: 0;
  line-height: 0.82;
  user-select: none;
  padding-bottom: clamp(8px, 1.6vw, 22px);
  border-top: 1px solid var(--line);
  padding-top: clamp(20px, 3vw, 40px);
}
.footer-wordmark-kn {
  font-family: var(--font-kn-display);
  font-size: clamp(30px, 7.4vw, 96px);
  font-weight: 500;
  color: var(--accent);
  opacity: 0.3;
  line-height: 1.24;
}
.footer-wordmark-en {
  font-family: var(--font-display);
  font-size: clamp(42px, 12.4vw, 176px);
  font-weight: 400;
  letter-spacing: 0.01em;
  color: var(--text);
  opacity: 0.13;
  white-space: nowrap;
}
:root[data-theme="light"] .footer-wordmark-en { color: var(--ink-display); opacity: 0.14; }

.footer-base {
  display: flex; flex-wrap: wrap; gap: var(--s-4);
  align-items: center; justify-content: space-between;
  padding-block: var(--s-5) calc(var(--s-6) + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid var(--line);
  font-size: 12px; color: var(--muted);
}
.footer-proto { max-width: 44ch; line-height: 1.6; }
.to-top {
  border: 0; background: transparent; cursor: pointer;
  font-size: 12px; font-weight: 500; letter-spacing: 0.04em; color: var(--text-2);
  padding: 8px 0;
  transition: color var(--t-fast) var(--ease-out);
}
.to-top:hover { color: var(--accent-text); }

/* ---- prototype ribbon ---------------------------------------------------- */
.proto-flag {
  position: fixed; z-index: 400;
  right: 14px; bottom: 14px;
  padding: 8px 14px;
  border-radius: var(--r-pill);
  background: var(--terracotta); color: #fff8f2;
  font-size: 9.5px; font-weight: 600; letter-spacing: 0.15em; text-transform: uppercase;
  box-shadow: var(--shadow-1);
  pointer-events: none;
}
```

## `src/styles/motion.css`

```css
/* ==========================================================================
   Motion
   --------------------------------------------------------------------------
   One reveal primitive, five variants, and a handful of purposeful effects.
   No animation library, no scroll-jacking, and no unconditional rAF loop.

   Everything animates transform, opacity, clip-path or filter. Nothing here
   animates a box property, so no entrance can reflow the page around it — which
   is also what keeps the layout stable enough to avoid cumulative layout shift.

   RHYTHM. Not everything moves. Roughly one element in three carries an
   entrance; the rest simply exist. A page where every block animates has no
   hierarchy of attention, and reads as nervous rather than composed.
   ========================================================================== */

/* ---- the reveal ----------------------------------------------------------
   `data-reveal` marks an element; the observer adds `.is-in`. Variants are a
   second attribute value, so a component declares its entrance in markup and
   never touches JS timing. */
[data-reveal] {
  opacity: 0;
  transition:
    opacity var(--t-reveal) var(--ease-out),
    transform 1.05s var(--ease-expo),
    clip-path 1.15s var(--ease-expo),
    filter 0.9s var(--ease-out);
}

/* Three directional variants, and every one is used somewhere in the four pages
   — a motion system shipping variants nothing calls is dead code wearing a
   design-system costume.

   `left` and `right` exist for two-column compositions where the direction is
   MEANINGFUL: the pillar copy enters from the right because the sticky image
   plane sits on the left, and the contact form enters from the right to meet the
   About copy. Direction that describes the layout reads as composed; direction
   chosen at random reads as decoration.

   There is deliberately NO blur variant. filter: blur() costs a separate layer
   per element and re-rasterises it for the whole animation. */
[data-reveal="up"]    { transform: translate3d(0, 30px, 0); }
[data-reveal="left"]  { transform: translate3d(-34px, 0, 0); }
[data-reveal="right"] { transform: translate3d(34px, 0, 0); }

/* Image mask: the frame wipes open from the bottom while the photograph inside
   settles from a slight overscale. Two layers moving at different rates is what
   reads as "composed" rather than "faded in". */
/* The line-mask variant must NOT fade its container, or the whole heading
   dissolves while the lines are still rising — two effects fighting. Only the
   inner lines move. */
[data-reveal="lines"] { opacity: 1; transform: none; filter: none; }

[data-reveal="mask"] {
  opacity: 1;
  clip-path: inset(0 0 100% 0);
  transform: none;
}
[data-reveal="mask"] img {
  transform: scale(1.14);
  transition: transform 1.5s var(--ease-expo);
}

[data-reveal].is-in {
  opacity: 1;
  transform: none;
  filter: none;
  clip-path: inset(0 0 0 0);
}
[data-reveal="mask"].is-in img { transform: scale(1); }

/* ---- stagger -------------------------------------------------------------
   The index is a custom property set inline by the component, not an
   :nth-child rule, so a list of any length staggers correctly and a reordered
   list does not need new CSS. */
[data-stagger] > [data-reveal] {
  transition-delay: calc(var(--i, 0) * var(--stagger, 85ms));
}
[data-stagger] { --stagger: 85ms; }
[data-stagger="fast"] { --stagger: 55ms; }

/* ---- line-mask headlines -------------------------------------------------
   The signature text entrance. Each art-directed line sits in a clipped box and
   rises out of it. Lines are authored as an array by the component rather than
   split by measurement, because measuring text to find line breaks needs a
   layout read per resize and gets Kannada wrong; an authored break is both
   cheaper and better art direction.

   The padding/margin pair is what stops the clip cutting descenders and the
   italic overhang on the accent word. */
.lines { display: block; }
.line {
  display: block;
  overflow: hidden;
  padding-bottom: 0.09em;
  margin-bottom: -0.09em;
}
.line-i {
  display: block;
  transform: translate3d(0, 112%, 0);
  transition: transform 1.15s var(--ease-expo);
  transition-delay: calc(var(--i, 0) * 95ms);
}
.lines.is-in .line-i { transform: none; }

/* Kannada lines need more room in the clip box: the tall vowel signs sit above
   and below the baseline and would be cut by a Latin-sized mask. */
[lang="kn"] .line, .line[lang="kn"] { padding-bottom: 0.2em; margin-bottom: -0.2em; }

/* ---- parallax ------------------------------------------------------------
   `--py` is written by useParallax in pixels. Applied to an INNER wrapper so it
   can never collide with a reveal transform on the outer element. */
[data-parallax] {
  transform: translate3d(0, calc(var(--py, 0) * 1px), 0);
  will-change: transform;
}

/* ---- reading progress ----------------------------------------------------
   A hairline under the nav. Scaled, not widened — width would relayout. */
.nav-progress {
  position: absolute;
  left: 0; right: 0; bottom: -1px;
  height: 1px;
  background: linear-gradient(90deg, var(--gold-deep), var(--accent), var(--gold-deep));
  transform: scaleX(var(--p, 0));
  transform-origin: left center;
  opacity: 0.85;
  pointer-events: none;
}

/* ---- page transitions ----------------------------------------------------
   Deliberately fast, because a transition that makes navigation feel delayed is
   worse than no transition at all: 140ms out, 420ms in. The 420ms sits on an
   expo curve, which front-loads nearly all of the travel into the first ~120ms,
   so it reads as immediate and then settles rather than as waiting.

   NO BLUR. These run on <main> — the largest layer on the page — and a filter on
   a layer that size is re-rasterised for the entire animation. On a phone that
   is the difference between a transition and a stutter, and opacity plus a small
   rise already reads as a page change. Only opacity and transform animate, so
   both directions stay compositor-side. */
@keyframes page-in {
  from { opacity: 0; transform: translate3d(0, 14px, 0); }
  to   { opacity: 1; transform: none; }
}
@keyframes page-out {
  from { opacity: 1; transform: none; }
  to   { opacity: 0; transform: translate3d(0, -8px, 0); }
}
/* The incoming page is the `.page` div, which remounts on every route change;
   the outgoing one is <main>, which stays mounted across the swap and carries
   `.is-leaving`. Keeping the exit on the parent means one layer animates out
   instead of every section animating out separately. */
.page { animation: page-in 0.42s var(--ease-expo) both; }
.main.is-leaving { animation: page-out 0.14s var(--ease-out) both; }

/* ---- hero entrance -------------------------------------------------------
   Runs once on load, not on an observer: the hero is above the fold, so waiting
   for an intersection would only delay the first impression. */
@keyframes hero-rise {
  from { opacity: 0; transform: translate3d(0, 30px, 0); }
  to   { opacity: 1; transform: none; }
}
.hero-stagger > * { animation: hero-rise 1s var(--ease-expo) both; }
.hero-stagger > *:nth-child(1) { animation-delay: 0.08s; }
.hero-stagger > *:nth-child(2) { animation-delay: 0.18s; }
.hero-stagger > *:nth-child(3) { animation-delay: 0.28s; }
.hero-stagger > *:nth-child(4) { animation-delay: 0.38s; }
.hero-stagger > *:nth-child(5) { animation-delay: 0.48s; }
.hero-stagger > *:nth-child(6) { animation-delay: 0.58s; }

@keyframes hero-frame {
  from { opacity: 0; transform: translate3d(0, 26px, 0) scale(0.985); clip-path: inset(0 0 100% 0); }
  to   { opacity: 1; transform: none; clip-path: inset(0 0 0 0); }
}
.hero-visual { animation: hero-frame 1.3s var(--ease-expo) 0.3s both; }

@keyframes hero-img {
  from { transform: scale(1.18); }
  to   { transform: scale(1); }
}
.hero-frame img { animation: hero-img 1.9s var(--ease-expo) 0.35s both; }

/* The accent word's rule draws itself after the headline has landed. */
@keyframes rule-draw {
  from { transform: scaleX(0); }
  to   { transform: scaleX(1); }
}
.accent-word::after {
  transform-origin: left center;
  animation: rule-draw 1.2s var(--ease-expo) 0.95s both;
}

/* ---- button micro-interaction --------------------------------------------
   A fill that sweeps in from the left on hover. It is a pseudo-element scaled
   on the X axis, so the button's own box never changes and neighbouring layout
   cannot shift. */
.btn { position: relative; overflow: hidden; isolation: isolate; }
.btn::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--btn-sweep, rgba(255, 255, 255, 0.16));
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 0.5s var(--ease-expo);
}
.btn:hover::before, .btn:focus-visible::before { transform: scaleX(1); }
.btn:active { transform: scale(0.985); }

/* ---- nav underline indicator --------------------------------------------- */
.nav-link { position: relative; }
.nav-link::after {
  content: "";
  position: absolute;
  left: 0; right: 0; bottom: -2px;
  height: 1px;
  background: var(--accent);
  transform: scaleX(0);
  transform-origin: left center;
  transition: transform 0.45s var(--ease-expo);
}
.nav-link:hover::after { transform: scaleX(0.5); }
.nav-link[aria-current="page"]::after { transform: scaleX(1); }

/* ---- card hover ---------------------------------------------------------- */
.card-lift {
  transition:
    transform 0.5s var(--ease-expo),
    border-color var(--t-med) var(--ease-out),
    box-shadow 0.5s var(--ease-expo),
    background-color var(--t-med) var(--ease-out);
}
.card-lift:hover { transform: translate3d(0, -5px, 0); box-shadow: var(--shadow-2); }

/* ---- the ambient ground --------------------------------------------------
   Two fixed layers. Neither is animated: a moving full-screen layer would be
   recomposited every frame for no gain. */
.ground-wash, .ground-grain { position: fixed; inset: 0; pointer-events: none; }
.ground-wash { z-index: 0; background: var(--ambient); }
.ground-grain {
  z-index: 1;
  opacity: var(--grain-opacity);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .7 0 0 0 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  background-size: 180px 180px;
}

/* ==========================================================================
   Reduced motion — everything above, switched off at the source
   ========================================================================== */
@media (prefers-reduced-motion: reduce) {
  /* Reveals must land on their END state, not stay at opacity 0. This is the
     single most important rule in the file: a reduced-motion visitor must never
     be shown a blank page. */
  [data-reveal], [data-reveal].is-in {
    opacity: 1 !important;
    transform: none !important;
    filter: none !important;
    clip-path: none !important;
    transition: none !important;
  }
  [data-reveal="mask"] img,
  [data-reveal="mask"].is-in img { transform: none !important; transition: none !important; }

  .line-i { transform: none !important; transition: none !important; }
  .lines.is-in .line-i { transform: none !important; }

  [data-parallax] { transform: none !important; }

  .page, .main.is-leaving,
  .hero-stagger > *, .hero-visual, .hero-frame img {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
    filter: none !important;
    clip-path: none !important;
  }
  .accent-word::after { animation: none !important; transform: scaleX(1) !important; }

  .nav-progress { transition: none !important; }

  /* The scroll hint's 100% keyframe is opacity 0, so the blanket
     animation-duration override at the end of this block would leave it
     invisible. Pin it to a static hairline instead — the affordance should still
     be present, it should simply not move. */
  .hero-scroll-line {
    animation: none !important;
    transform: scaleY(1) !important;
    opacity: 0.55 !important;
  }

  html { scroll-behavior: auto; }

  *, *::before, *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
```

## `src/styles/pages.css`

```css
/* ==========================================================================
   Page-level compositions
   ========================================================================== */

.main { position: relative; }
/* The page-transition animations themselves live in motion.css, next to the
   keyframes they use. */

/* ==========================================================================
   Homepage hero — a full-viewport, layered composition
   --------------------------------------------------------------------------
   Two parallax planes at different rates: the photograph, and the plaque
   carrying the real mark. Two planes moving apart is what reads as depth; one
   plane moving reads as a mistake.
   ========================================================================== */
.hero {
  position: relative;
  min-height: 100svh;      /* svh, not vh: on iOS the URL bar is part of vh and
                              would push the hero's bottom out of sight */
  display: flex;
  align-items: center;
  padding-top: calc(var(--nav-h) + clamp(24px, 5vh, 64px));
  padding-bottom: clamp(64px, 10vh, 120px);
}
.hero-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.94fr) minmax(0, 1.06fr);
  gap: clamp(36px, 5.4vw, 88px);
  align-items: center;
}
.hero-copy { max-width: 640px; }

.hero-title { margin-block: var(--s-5) var(--s-6); }
/* Kannada needs more air in the clip box, and less negative tracking — its
   conjuncts are wider than Latin letters and tightening them collides. */
.hero-title[lang="kn"] { letter-spacing: normal; line-height: 1.3; }

.hero-sub { max-width: 52ch; }
.hero-ctas { display: flex; flex-wrap: wrap; gap: var(--s-3); margin-top: var(--s-7); }

.hero-meta {
  display: flex; flex-wrap: wrap; gap: var(--s-6) clamp(32px, 5vw, 72px);
  margin-top: clamp(40px, 7vh, 80px);
  padding-top: var(--s-5);
  border-top: 1px solid var(--line);
}
.hero-meta div { display: flex; flex-direction: column; gap: 5px; }
.hero-meta dt {
  font-size: 9.5px; font-weight: 500; letter-spacing: 0.19em;
  text-transform: uppercase; color: var(--muted);
}
.hero-meta dt[lang="kn"] { font-family: var(--font-kn-body); letter-spacing: normal; text-transform: none; font-size: 11.5px; }
.hero-meta dd { font-family: var(--font-display); font-size: 21px; font-weight: 400; line-height: 1.24; color: var(--text); }
:root[data-theme="light"] .hero-meta dd { color: var(--ink-display); }
.hero-meta-sub { font-family: var(--font-body); font-size: 12px; font-weight: 400; color: var(--muted); letter-spacing: 0.02em; }

.hero-visual { position: relative; }
.hero-frame {
  position: relative;
  aspect-ratio: 4 / 5;
  max-height: 78svh;
  border-radius: var(--r-lg);
  overflow: hidden;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-2), var(--inset-hi);
  background: var(--surface);
}
.hero-frame-inner { position: absolute; inset: -8% 0; }
.hero-frame-inner img { width: 100%; height: 100%; object-fit: cover; filter: var(--img-filter); }
.hero-frame::after {
  content: "";
  position: absolute; inset: 0; z-index: 1;
  background: linear-gradient(to top, rgba(14, 6, 9, 0.74) 0%, rgba(14, 6, 9, 0.1) 40%, transparent 66%);
  pointer-events: none;
}
:root[data-theme="light"] .hero-frame::after {
  background: linear-gradient(to top, rgba(47, 42, 39, 0.62) 0%, rgba(47, 42, 39, 0.06) 38%, transparent 64%);
}
.hero-caption {
  position: absolute; left: var(--s-5); right: var(--s-5); bottom: var(--s-5); z-index: 2;
  font-size: 10px; font-weight: 500; letter-spacing: 0.16em; text-transform: uppercase;
  color: rgba(244, 234, 216, 0.88);
}
.hero-caption[lang="kn"], .hero-caption span[lang="kn"] { font-family: var(--font-kn-body); letter-spacing: normal; text-transform: none; font-size: 12px; }

/* The mark on its plaque. The real logo file, never a text approximation. It
   hangs off the frame's left edge, which is what ties the two columns together
   instead of leaving them as separate objects. */
.hero-plaque {
  position: absolute; z-index: 3;
  left: calc(-1 * clamp(18px, 3.2vw, 46px));
  bottom: clamp(32px, 8vw, 92px);
  display: flex; align-items: center; gap: var(--s-4);
  padding: 15px 24px 15px 15px;
  border-radius: var(--r-md);
  border: 1px solid var(--line-strong);
  background: color-mix(in srgb, var(--surface) 95%, transparent);
  box-shadow: var(--shadow-2), var(--inset-hi);
}
.hero-plaque img { width: 56px; height: 56px; object-fit: contain; flex: none; }
.hero-plaque span { display: flex; flex-direction: column; line-height: 1.3; }
.hero-plaque b {
  font-family: var(--font-display); font-size: 19px; font-weight: 500;
  letter-spacing: 0.03em; color: var(--text);
}
:root[data-theme="light"] .hero-plaque b { color: var(--ink-display); }
.hero-plaque small { font-size: 9px; font-weight: 500; letter-spacing: 0.18em; text-transform: uppercase; color: var(--muted); }
.hero-plaque small[lang="kn"] { font-family: var(--font-kn-body); letter-spacing: normal; text-transform: none; font-size: 11px; }

.hero-scroll {
  position: absolute; left: 50%; bottom: var(--s-5);
  transform: translateX(-50%);
  display: flex; flex-direction: column; align-items: center; gap: 10px;
  font-size: 9px; font-weight: 500; letter-spacing: 0.24em; text-transform: uppercase;
  color: var(--muted);
}
.hero-scroll-line {
  width: 1px; height: 44px;
  background: linear-gradient(to bottom, transparent, var(--accent));
  transform-origin: top center;
  animation: scroll-hint 2.6s var(--ease-in-out) infinite;
}
@keyframes scroll-hint {
  0%   { transform: scaleY(0); opacity: 0; }
  35%  { transform: scaleY(1); opacity: 0.9; }
  70%  { transform: scaleY(1); opacity: 0.35; }
  100% { transform: scaleY(0); opacity: 0; }
}

/* ==========================================================================
   Inner-page header
   --------------------------------------------------------------------------
   About half a viewport, not a full one. A visitor who clicked "Gallery" came
   for photographs; a full-height header on every inner page is exactly the
   padding that makes a site feel like it is stalling.
   ========================================================================== */
.page-head {
  position: relative;
  padding-top: calc(var(--nav-h) + clamp(48px, 9vh, 104px));
  padding-bottom: clamp(40px, 6vh, 72px);
  border-bottom: 1px solid var(--line);
}
.page-head-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--s-6);
  align-items: end;
}
.page-head h1 { font-size: clamp(40px, 6.4vw, 92px); margin-block: var(--s-5) var(--s-5); }
.page-head-index {
  font-family: var(--font-display);
  font-size: clamp(48px, 7vw, 104px);
  font-weight: 300;
  line-height: 0.8;
  color: var(--accent);
  opacity: 0.22;
}

/* ==========================================================================
   The sticky split — one layered composition, used once
   ========================================================================== */
.sticky-split {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
  gap: clamp(32px, 5vw, 80px);
  align-items: start;
}
.sticky-plane {
  position: sticky;
  top: calc(var(--nav-h) + var(--s-6));
  /* One viewport of travel, no more: a sticky element that outstays the section
     it belongs to is what makes sticky feel broken. */
  align-self: start;
}
.sticky-stack { position: relative; aspect-ratio: 4 / 5; }
.sticky-frame {
  position: absolute; inset: 0;
  border-radius: var(--r-lg);
  overflow: hidden;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-1), var(--inset-hi);
  background: var(--surface);
  /* The swap between planes is opacity plus a small scale — never display, so
     there is no layout jump and no reflow as you scroll. */
  opacity: 0;
  transform: scale(1.05);
  transition: opacity 0.85s var(--ease-out), transform 1.1s var(--ease-expo);
  pointer-events: none;
}
.sticky-frame.is-active { opacity: 1; transform: scale(1); pointer-events: auto; }
.sticky-frame img { width: 100%; height: 100%; object-fit: cover; filter: var(--img-filter); }
.sticky-frame::after {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(to top, rgba(14, 6, 9, 0.78), transparent 52%);
}
.sticky-frame figcaption {
  position: absolute; left: var(--s-5); right: var(--s-5); bottom: var(--s-5); z-index: 2;
  font-size: 10px; font-weight: 500; letter-spacing: 0.15em; text-transform: uppercase;
  color: rgba(244, 234, 216, 0.88);
}
.sticky-frame figcaption[lang="kn"] { font-family: var(--font-kn-body); letter-spacing: normal; text-transform: none; font-size: 12px; }

.sticky-scroll { display: flex; flex-direction: column; gap: clamp(56px, 12vh, 148px); padding-block: clamp(24px, 5vh, 64px); }
.pillar-block {
  padding-top: var(--s-5);
  border-top: 1px solid var(--line);
  max-width: 46ch;
  transition: border-color 0.6s var(--ease-out), opacity 0.6s var(--ease-out);
  opacity: 0.46;
}
.pillar-block.is-active { border-top-color: var(--accent); opacity: 1; }
.pillar-index { display: block; font-size: 10px; font-weight: 500; letter-spacing: 0.2em; color: var(--muted); margin-bottom: var(--s-4); }
/* The inline figure is a narrow-screen device only; on desktop the sticky plane
   carries the photograph and this is hidden outright. */
.pillar-figure { display: none; }
.pillar-block h3 { font-size: clamp(30px, 3.6vw, 46px); font-weight: 300; letter-spacing: -0.02em; margin-bottom: var(--s-4); }
.pillar-block p { font-size: var(--fs-body); line-height: 1.78; color: var(--text-2); }

/* ==========================================================================
   Watch — the three real playlists
   ========================================================================== */
.stacks { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s-4); }
.stack {
  display: flex; flex-direction: column; gap: var(--s-4);
  padding: clamp(24px, 3vw, 38px);
  min-height: 220px;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: color-mix(in srgb, var(--surface) 52%, transparent);
}
.stack:hover { border-color: var(--line-strong); }
.stack-kicker { color: var(--accent-text); }
.stack-name {
  font-size: clamp(24px, 2.4vw, 32px); font-weight: 400;
  letter-spacing: -0.014em; line-height: 1.16;
  color: var(--text);
  margin-top: auto;
}
:root[data-theme="light"] .stack-name { color: var(--ink-display); }
.stack-go { display: inline-flex; align-items: center; gap: 9px; color: var(--accent-text); }
.stack-go .label { color: inherit; }
.stack-go svg { transition: transform 0.45s var(--ease-expo); }
.stack:hover .stack-go svg { transform: scale(1.22); }

/* ==========================================================================
   Homepage gallery strip — a 2fr/1fr teaser
   ========================================================================== */
.strip { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s-3); }
.strip-lead { grid-column: span 2; grid-row: span 2; }
.strip-tile {
  position: relative; overflow: hidden;
  border: 1px solid var(--line); border-radius: var(--r-md);
  background: var(--surface);
  aspect-ratio: 4 / 3;
  padding: 0; cursor: pointer; text-align: left; font: inherit;
}
.strip-lead { aspect-ratio: auto; }
.strip-tile img {
  width: 100%; height: 100%; object-fit: cover; filter: var(--img-filter);
  transition: transform 1.2s var(--ease-expo);
}
.strip-tile:hover img, .strip-tile:focus-visible img { transform: scale(1.05); }
.strip-tile::after {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(to top, rgba(14, 6, 9, 0.8), transparent 52%);
  opacity: 0; transition: opacity var(--t-med) var(--ease-out);
}
.strip-tile:hover::after, .strip-tile:focus-visible::after { opacity: 1; }
.strip-cap {
  position: absolute; left: var(--s-4); right: var(--s-4); bottom: var(--s-4); z-index: 2;
  font-size: 12px; line-height: 1.5; color: rgba(244, 234, 216, 0.94);
  opacity: 0; transform: translate3d(0, 8px, 0);
  transition: opacity var(--t-med) var(--ease-out), transform 0.5s var(--ease-expo);
}
.strip-tile:hover .strip-cap, .strip-tile:focus-visible .strip-cap { opacity: 1; transform: none; }
@media (hover: none) {
  .strip-tile::after { opacity: 1; }
  .strip-cap { opacity: 1; transform: none; }
}

/* ==========================================================================
   About
   ========================================================================== */
.about-block { margin-bottom: clamp(40px, 6vh, 72px); }
.about-block h2 { font-size: var(--fs-h3); font-weight: 400; margin-bottom: var(--s-4); }
.about-figure {
  margin-block: clamp(40px, 6vh, 72px);
  border-radius: var(--r-lg);
  overflow: hidden;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-1), var(--inset-hi);
  aspect-ratio: 21 / 9;
}
.about-figure img { width: 100%; height: 100%; object-fit: cover; filter: var(--img-filter); }

.award {
  position: relative;
  margin-top: clamp(40px, 6vh, 64px);
  padding: var(--s-6) var(--s-6) var(--s-6) clamp(28px, 4vw, 44px);
  border: 1px solid var(--line-strong);
  border-radius: var(--r-md);
  background: linear-gradient(140deg, var(--accent-soft), transparent 62%);
}
.award p { font-family: var(--font-display); font-size: clamp(19px, 2vw, 25px); font-weight: 400; line-height: 1.5; color: var(--text); }
:root[data-theme="light"] .award p { color: var(--ink-display); }
.award-mark {
  position: absolute; left: 0; top: var(--s-5); bottom: var(--s-5);
  width: 2px; background: var(--accent); border-radius: 2px;
}

.names { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: clamp(32px, 5vw, 72px); }
.name-group h3 { color: var(--accent-text); margin-bottom: var(--s-4); }
.name-group li {
  padding: 13px 0;
  border-bottom: 1px solid var(--line);
  font-family: var(--font-display);
  font-size: 20px; font-weight: 400; letter-spacing: -0.006em;
  color: var(--text);
  transition: color var(--t-fast) var(--ease-out), transform 0.5s var(--ease-expo);
}
:root[data-theme="light"] .name-group li { color: var(--ink-display); }
.name-group li:hover { color: var(--accent-text); transform: translate3d(7px, 0, 0); }

.support {
  display: flex; flex-wrap: wrap; gap: var(--s-6);
  align-items: center; justify-content: space-between;
  margin-top: clamp(56px, 8vh, 96px);
  padding: clamp(28px, 4vw, 48px);
  border: 1px solid var(--line-strong);
  border-radius: var(--r-lg);
  background: color-mix(in srgb, var(--surface) 58%, transparent);
}
.support h3 { font-size: var(--fs-h3); font-weight: 400; margin-bottom: var(--s-3); }
.support p { font-size: var(--fs-small); line-height: 1.8; color: var(--text-2); max-width: 58ch; }
.support > div { min-width: min(100%, 320px); }

.contact-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: clamp(36px, 5.4vw, 84px);
  align-items: start;
}
.contact-title { margin-block: var(--s-4) var(--s-5); }
.contact-methods { margin-top: clamp(40px, 6vh, 64px); padding-top: var(--s-5); border-top: 1px solid var(--line); }
.contact-methods h3 { color: var(--accent-text); margin-bottom: var(--s-4); }
.contact-mail {
  display: block;
  font-family: var(--font-display);
  font-size: clamp(20px, 2.2vw, 28px);
  font-weight: 400;
  color: var(--text);
  padding-block: 6px;
  overflow-wrap: anywhere;
  transition: color var(--t-fast) var(--ease-out);
}
:root[data-theme="light"] .contact-mail { color: var(--ink-display); }
.contact-mail:hover { color: var(--accent-text); }
.contact-mail--alt { font-size: clamp(16px, 1.6vw, 20px); color: var(--text-2); }
.contact-where { margin-top: var(--s-4); font-size: var(--fs-small); color: var(--muted); }
```

## `src/styles/responsive.css`

```css
/* ==========================================================================
   Responsive
   --------------------------------------------------------------------------
   Every breakpoint is chosen from what actually breaks, and each rule says why.
   Checked across 360 / 390 / 430 / 768 / 1024 / 1440 / 1920.

   The mobile composition is designed, not shrunk: the hero becomes a vertical
   sequence, the sticky split gives up its sticky plane (a full-width sticky
   image on a phone hides the copy it is supposed to illustrate), and event rows
   put their action on its own line so the touch target stays honest.
   ========================================================================== */

/* ---- 1240px: the hero's two columns run out of room ----------------------
   A 640px text measure and a 4:5 panel cannot both fit, so the composition
   stacks. The plaque stays mounted on the image down to 1025px, because that
   overlap is what ties the two columns together. */
@media (max-width: 1240px) {
  .hero-grid { grid-template-columns: minmax(0, 1fr); gap: var(--s-8); }
  .hero-copy { max-width: 720px; }
  .hero { min-height: auto; padding-bottom: clamp(56px, 8vh, 96px); }
  .hero-frame { aspect-ratio: 16 / 11; max-height: 560px; }
  /* The scroll hint only makes sense when the hero owns the viewport. */
  .hero-scroll { display: none; }
  .sec-head { grid-template-columns: minmax(0, 1fr); gap: var(--s-4); align-items: start; }
  .sec-head-link { justify-self: start; padding-bottom: 0; }
}

/* ---- 1024px: navigation collapses to the drawer -------------------------- */
@media (max-width: 1024px) {
  .nav-tabs { display: none; }
  .nav-burger { display: inline-flex; }

  /* Sticky is switched OFF, not merely narrowed. On a phone-width column a
     sticky image occupies most of the viewport and hides the very copy it is
     supposed to illustrate, so the planes become a normal sequence. */
  .sticky-split { grid-template-columns: minmax(0, 1fr); gap: var(--s-6); }
  .sticky-plane { position: static; }
  .sticky-stack { aspect-ratio: 16 / 10; }
  /* Without sticky there is nothing to swap between, so all three frames would
     stack on top of each other. They become a plain sequence instead. */
  .sticky-frame {
    position: relative;
    opacity: 1; transform: none; pointer-events: auto;
    aspect-ratio: 16 / 10;
    margin-bottom: var(--s-5);
  }
  .pillar-block { opacity: 1; }
  .sticky-scroll { gap: var(--s-6); padding-block: 0; }
  /* Below this width the section becomes a plain sequence: each pillar block
     shows its own inline figure, and the sticky plane is removed from the layout
     (and therefore from the accessibility tree) rather than left stacked. */
  .sticky-split { display: block; }
  .sticky-plane { display: none; }
  .pillar-figure {
    display: block;
    margin-bottom: var(--s-5);
    aspect-ratio: 16 / 10;
    border-radius: var(--r-md);
    overflow: hidden;
    border: 1px solid var(--line);
    box-shadow: var(--shadow-1), var(--inset-hi);
  }
  .pillar-figure img { width: 100%; height: 100%; object-fit: cover; filter: var(--img-filter); }
  /* The hairline rule between pillars stays — it is what separates them once the
     sticky device is gone. */
  .pillar-block { position: relative; padding-top: var(--s-5); border-top: 1px solid var(--line); }

  .featured { grid-template-columns: minmax(0, 1fr); }
  .featured-media { min-height: 240px; aspect-ratio: 16 / 9; }
  /* The three playlists stay in three columns down to 769px rather than going to
     two: three items in two columns strands the third card on a row of its own
     with an empty cell beside it. Three columns at 760px gives ~220px cards,
     which is enough for a kicker, a playlist name and a link; below that they go
     straight to one column. */
  .gal { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .gal-wide { grid-column: auto; aspect-ratio: 1 / 1; }
  .strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .strip-lead { grid-column: span 2; grid-row: auto; aspect-ratio: 16 / 9; }
  /* A full-width lead followed by five singles is an odd count in two columns,
     which strands the last tile beside an empty cell. Letting the closing tile
     take the full width fills the row and gives the strip a proper ending
     instead of a ragged one. */
  .strip-tile:last-child { grid-column: span 2; aspect-ratio: 16 / 9; }
  .contact-grid { grid-template-columns: minmax(0, 1fr); gap: var(--s-7); }
  .footer-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-6); }
  .page-head-index { display: none; }
}

/* ---- 768px: phones in landscape, small tablets --------------------------- */
@media (max-width: 768px) {
  :root { --nav-h: 64px; --section-y: clamp(72px, 10vh, 108px); --fs-body: 16.5px; }

  .hero { padding-top: calc(var(--nav-h) + 28px); }
  /* A phone hero is a vertical composition: eyebrow → headline → brand line →
     CTAs → facts → image. The headline drops to a scale at which the authored
     line breaks still hold without a widow. */
  .hero-title { font-size: clamp(40px, 11vw, 60px); line-height: 1; letter-spacing: -0.024em; }
  .hero-frame { aspect-ratio: 4 / 3; }
  /* The plaque would collide with the caption at this width, so it stops
     overlapping and becomes a standalone mark under the image. */
  .hero-plaque { position: static; margin-top: var(--s-4); width: fit-content; }
  /* The plaque is a parallax plane while it is absolutely positioned. Once it
     joins the normal flow a translate would drag it across the copy below, so
     the parallax is pinned off here. This rule is class+attribute, so it beats
     the bare `[data-parallax]` selector in motion.css regardless of order. */
  .hero-plaque[data-parallax] { transform: none; }
  .hero-meta { gap: var(--s-5) var(--s-6); margin-top: var(--s-6); }
  .hero-meta dd { font-size: 18px; }

  .page-head h1 { font-size: clamp(34px, 9.4vw, 52px); }

  .fest { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .stacks { grid-template-columns: minmax(0, 1fr); }
  .stack { min-height: 0; }
  .names { grid-template-columns: minmax(0, 1fr); gap: var(--s-7); }
  .about-figure { aspect-ratio: 16 / 9; }

  /* Date leads, details follow, action drops to its own full-width line. */
  .event-row { grid-template-columns: 84px minmax(0, 1fr); gap: var(--s-5); padding: var(--s-5); }
  .event-side { grid-column: 1 / -1; }
  .event-when .d { font-size: 32px; }
  .date-block .d { font-size: 46px; }

  .support { flex-direction: column; align-items: stretch; }
  .support .btn { width: 100%; }
}

/* ---- 520px: small phones -------------------------------------------------
   CTAs stack full width, the footer becomes one column, and the last two
   horizontal-overflow risks get explicit treatment. */
@media (max-width: 520px) {
  .hero-ctas, .featured-actions, .form-actions { flex-direction: column; align-items: stretch; }
  .hero-ctas .btn, .featured-actions .btn, .form-actions .btn { width: 100%; }
  /* A full-width button with `white-space: nowrap` overflows the viewport as soon
     as the label is long — and the Kannada labels are consistently longer than
     the English ones. Let them wrap to two lines instead. */
  .btn { white-space: normal; text-align: center; }
  .form-note { max-width: none; }
  .hero-meta { flex-direction: column; gap: var(--s-4); }
  .footer-grid { grid-template-columns: minmax(0, 1fr); gap: var(--s-6); }
  .footer-base { flex-direction: column; align-items: flex-start; gap: var(--s-3); }
  /* A long unbroken token — an email address, a venue string — is the classic
     source of mobile overflow. Break it inside its container. */
  .footer-col ul a, .footer-mail, .fact, .contact-mail, .event-sub { overflow-wrap: anywhere; }
  .event-row { grid-template-columns: minmax(0, 1fr); gap: var(--s-4); }
  .event-when { flex-direction: row; align-items: baseline; gap: 10px; }
  .event-side { grid-column: auto; }
  .lightbox { padding: var(--s-5) var(--s-4); }
  .lightbox-close { top: var(--s-4); right: var(--s-4); height: 44px; min-width: 44px; padding-inline: 14px; }
  .lightbox img { max-height: 60vh; }
  .gal { gap: var(--s-2); }
  .strip { gap: var(--s-2); }
}

/* ---- 380px: the narrowest target ----------------------------------------- */
@media (max-width: 380px) {
  :root { --gutter: 18px; }
  .hero-title { font-size: clamp(34px, 9.6vw, 44px); }
  .page-head h1 { font-size: clamp(30px, 8.6vw, 40px); }
  /* The tagline would wrap and push the bar's contents, so it goes. */
  .brand-sub { display: none; }
  .brand-name { font-size: 17px; }
  .hero-plaque { padding: 12px 16px 12px 12px; }
  .hero-plaque img { width: 46px; height: 46px; }
  .hero-plaque b { font-size: 17px; }
  .sec-head h2, .list-title { font-size: clamp(26px, 8vw, 34px); }
  .fest { grid-template-columns: minmax(0, 1fr); }
  .name-group li { font-size: 18px; }
}

/* ---- very wide screens: 1440 / 1920 --------------------------------------
   The column is capped and centred. Type scales with vw only up to a ceiling,
   so a 1920px display does not get absurdly large text — the extra width
   becomes margin instead. */
@media (min-width: 1600px) {
  :root { --maxw: 1360px; --gutter: 72px; }
}

/* ---- short viewports: a phone held sideways ------------------------------ */
@media (max-height: 620px) and (orientation: landscape) {
  :root { --section-y: 64px; --nav-h: 60px; }
  .hero { min-height: auto; padding-top: calc(var(--nav-h) + 24px); }
  .hero-frame { aspect-ratio: 16 / 8; max-height: 320px; }
  .page-head { padding-top: calc(var(--nav-h) + 32px); }
  .sticky-frame, .sticky-stack { aspect-ratio: 16 / 9; }
}

/* ---- safe areas: notched phones ------------------------------------------
   The nav and the footer are the two places content can sit under a notch or a
   home indicator. */
@supports (padding: env(safe-area-inset-top)) {
  .nav-inner { padding-top: env(safe-area-inset-top); }
  .nav { height: calc(var(--nav-h) + env(safe-area-inset-top)); }
  .drawer { inset: calc(var(--nav-h) + env(safe-area-inset-top)) 0 auto 0; }
  .hero, .page-head { padding-top: calc(var(--nav-h) + env(safe-area-inset-top) + var(--s-6)); }
}
```

## `src/styles/tokens.css`

```css
/* ==========================================================================
   Omkar Samithi — redesign prototype · design tokens
   --------------------------------------------------------------------------
   Every colour, face, space, duration and easing resolves here. Nothing
   downstream hardcodes a value, so a refinement round changes one file.
   ========================================================================== */

:root {
  /* ---- faces ---------------------------------------------------------- */
  --font-display: "Cormorant Garamond", "Noto Serif Kannada", Georgia, serif;
  --font-body: "Jost", "Noto Sans Kannada", system-ui, -apple-system, sans-serif;

  /* Kannada is never set in the Latin display face: Cormorant has no Kannada
     glyphs, and letting it fall through to a device serif is how a phone ends
     up rendering boxes. */
  --font-kn-display: "Noto Serif Kannada", "Noto Sans Kannada", serif;
  --font-kn-body: "Noto Sans Kannada", "Noto Serif Kannada", sans-serif;

  /* ---- type scale ------------------------------------------------------
     One modular ratio (~1.25) from 11px to the hero, each step clamped so it
     scales with the viewport but never past a ceiling. Cormorant runs small for
     its point size, so the display steps are set roughly 10% larger than the
     same optical size in a text face would be. */
  --fs-eyebrow: 11px;
  --fs-micro: 12.5px;
  --fs-small: 14.5px;
  --fs-body: 17px;
  --fs-lede: clamp(18px, 1.45vw, 22px);
  --fs-h4: clamp(19px, 1.7vw, 23px);
  --fs-h3: clamp(24px, 2.5vw, 34px);
  --fs-h2: clamp(36px, 4.8vw, 64px);
  --fs-hero: clamp(50px, 8.4vw, 124px);

  /* Per-step leading and tracking. Large display type needs TIGHTER tracking
     and looser leading; small capitals need the opposite. Setting these as
     pairs is what stops a scale from looking like one font at seven sizes. */
  --lh-hero: 0.94;   --ls-hero: -0.022em;
  --lh-h2: 1.02;     --ls-h2: -0.016em;
  --lh-h3: 1.16;     --ls-h3: -0.008em;
  --lh-body: 1.72;   --ls-body: 0.002em;
  --lh-lede: 1.62;   --ls-lede: 0;
  --ls-eyebrow: 0.24em;

  /* ---- space ----------------------------------------------------------- */
  --s-1: 4px;   --s-2: 8px;   --s-3: 12px;  --s-4: 16px;  --s-5: 24px;
  --s-6: 32px;  --s-7: 48px;  --s-8: 72px;  --s-9: 112px; --s-10: 160px;

  /* ---- layout ---------------------------------------------------------- */
  --maxw: 1280px;
  --maxw-text: 68ch;
  --gutter: clamp(20px, 4.4vw, 64px);
  --section-y: clamp(96px, 13vh, 176px);
  --nav-h: 76px;

  /* ---- shape ----------------------------------------------------------- */
  --r-xs: 3px;
  --r-sm: 6px;
  --r-md: 12px;
  --r-lg: 20px;
  --r-pill: 999px;

  /* ---- motion ---------------------------------------------------------- */
  --ease-expo: cubic-bezier(0.16, 1, 0.3, 1);   /* entrances: fast out, long settle */
  --ease-out: cubic-bezier(0.22, 0.61, 0.36, 1);
  --ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --t-fast: 0.2s;
  --t-med: 0.4s;
  --t-slow: 0.72s;
  --t-reveal: 1s;

  /* ---- elevation ------------------------------------------------------- */
  --shadow-1: 0 1px 2px rgba(0, 0, 0, 0.22), 0 10px 26px rgba(0, 0, 0, 0.16);
  --shadow-2: 0 12px 34px rgba(0, 0, 0, 0.28), 0 40px 90px rgba(0, 0, 0, 0.24);
  --inset-hi: inset 0 1px 0 rgba(255, 255, 255, 0.055);
}

/* ==========================================================================
   DARK — the existing brand, refined
   ========================================================================== */
:root,
:root[data-theme="dark"] {
  color-scheme: dark;

  --bg: #14090e;
  --bg-deep: #0e0609;
  --surface: #1d0f15;
  --surface-2: #27141c;
  --surface-3: #331b25;

  --text: #f4ead8;
  --text-2: #cdbba4;
  --muted: #9d8b76;

  --gold: #c9972c;
  --gold-bright: #e8b84b;
  --gold-deep: #8a6416;

  /* Decoration and text are separate tokens. On this ground the bright metal is
     10.43:1, so the dark theme can use one value for both. */
  --accent: var(--gold-bright);
  --accent-text: var(--gold-bright);
  --accent-soft: rgba(232, 184, 75, 0.13);

  --terracotta: #c2705a;
  --forest: #4f7a63;

  --line: rgba(201, 151, 44, 0.13);
  --line-strong: rgba(201, 151, 44, 0.3);
  --focus-ring: var(--gold-bright);

  --ambient:
    radial-gradient(ellipse 66% 46% at 84% 4%, rgba(201, 151, 44, 0.075), transparent 66%),
    radial-gradient(ellipse 56% 42% at 4% 58%, rgba(122, 46, 62, 0.1), transparent 70%),
    radial-gradient(ellipse 50% 38% at 72% 98%, rgba(79, 122, 99, 0.05), transparent 72%);
  --grain-opacity: 0.038;
  --img-filter: saturate(0.95) contrast(1.04) brightness(0.98);
}

/* ==========================================================================
   LIGHT — ivory, forest green ink, muted gold
   ========================================================================== */
:root[data-theme="light"] {
  color-scheme: light;

  --bg: #f7f4ec;
  --bg-deep: #efeade;
  --surface: #fffdf8;
  --surface-2: #f2ede1;
  --surface-3: #e8e1d2;

  --text: #2f2a27;
  --text-2: #4b4440;
  --muted: #6e655e;

  --gold: #b58b49;
  --gold-bright: #c9972c;
  --gold-deep: #8a6416;

  /* Deep forest green is the ink for display type on ivory. It is what makes
     this theme read as a cultural institution rather than a landing page. */
  --ink-display: #203a32;

  --accent: var(--gold);
  /* Muted gold on ivory is about 2.9:1 — under the 3:1 AA floor for large text,
     so the TEXT accent deepens while borders and fills keep the bright metal. */
  --accent-text: #8a6416;
  --accent-soft: rgba(181, 139, 73, 0.12);

  --terracotta: #a64f3e;
  --forest: #203a32;

  --line: rgba(32, 58, 50, 0.13);
  --line-strong: rgba(32, 58, 50, 0.28);
  --focus-ring: #8a6416;

  --ambient:
    radial-gradient(ellipse 62% 44% at 86% 4%, rgba(181, 139, 73, 0.11), transparent 64%),
    radial-gradient(ellipse 54% 40% at 4% 56%, rgba(32, 58, 50, 0.07), transparent 70%),
    radial-gradient(ellipse 48% 36% at 74% 98%, rgba(166, 79, 62, 0.06), transparent 72%);
  --grain-opacity: 0.03;
  --img-filter: saturate(1.03) contrast(1.01);

  --shadow-1: 0 1px 2px rgba(47, 42, 39, 0.06), 0 10px 26px rgba(47, 42, 39, 0.07);
  --shadow-2: 0 12px 34px rgba(47, 42, 39, 0.1), 0 40px 90px rgba(47, 42, 39, 0.09);
  --inset-hi: inset 0 1px 0 rgba(255, 255, 255, 0.72);
}
```

## `index.html`

```html
<!DOCTYPE html>
<html lang="en" data-theme="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#14090E" />
    <title>Omkar Samithi — Redesign Prototype</title>
    <meta name="description" content="Design prototype: the Oman Karnataka Aradhana Samithi, Muscat — devotion, music and the arts of Karnataka." />
    <link rel="icon" href="/icon-192.png" />
    <!-- PROTOTYPE. No service worker is registered here, deliberately, so this
         preview can never touch the installed PWA or its omkar-cache-v5 cache. -->
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <!-- Two Latin families, not four.
         Cormorant Garamond : display. A Garamond revival — humanist, bookish,
           high-contrast, with a real italic. It reads as an institution that has
           existed for decades, which is the truth here, and its classical
           proportion sits naturally beside a devotional subject.
         Jost : body, navigation, labels. A geometric sans with even colour, so it
           disappears at 16px and turns into clean tracked capitals at 11px.
         The previous pairing (Fraunces + Manrope + IBM Plex Mono) was the weak
         point: Fraunces' soft "wonk" serifs read as contemporary-editorial rather
         than institutional, Manrope's rounded terminals leaned startup, and a
         third mono family was one face too many. Dropping the mono and setting
         the eyebrows in Jost capitals is what makes the system feel designed
         rather than assembled.
         Kannada gets its own serif/sans pair from the same Noto superfamily, so
         the two scripts share proportion and colour. -->
    <!-- The request below is trimmed to the weights the design actually uses.
         Audited, not guessed: font-weight appears in the CSS as 300, 400, 450,
         500 and 600 only.

           Cormorant Garamond  300 (large numerals, pillar headings), 400 (the
                               display default), 500 (headings under ~24px, the
                               brand name), italic 400 (the single accent word).
                               It is a STATIC family, so each weight is its own
                               file and 600/700 would be dead downloads.
           Jost                requested as a VARIABLE range 400..600, because
                               .nav-link uses 450 — a weight that only exists on
                               a variable axis. Asking for static 400 and 500
                               would silently snap 450 to 400.
           Noto * Kannada      variable 400..600, one file each. Kannada needs no
                               italic: it has no italic convention, and slanting
                               it would be a typesetting error rather than a style.

         That is 4 static Cormorant faces plus 4 variable families, down from 23
         static instances — roughly a third of the font payload for the same
         rendered result. -->
    <link
      href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,400&family=Jost:ital,wght@0,400..600;1,400&family=Noto+Serif+Kannada:wght@400..600&family=Noto+Sans+Kannada:wght@400..600&display=swap"
      rel="stylesheet"
    />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

## `vite.config.js`

```javascript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Prototype-only server config. Binds 0.0.0.0 and accepts any Host header so
// the sandbox preview proxy can reach it. This file never leaves the prototype.
export default defineConfig({
  plugins: [react()],
  server: {
    // The validation harness writes files into _harness/. Ignoring it means
    // generating a report can never reload the preview someone is looking at.
    watch: { ignored: ["**/_harness/**", "**/dist/**"] }, host: "0.0.0.0", port: 5173, strictPort: true, allowedHosts: true },
  preview: { host: "0.0.0.0", port: 5173, allowedHosts: true },
  build: { outDir: "dist" },
});
```

## `package.json`

```json
{
  "name": "omkar-redesign-prototype",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "description": "ISOLATED design prototype. Not the production app. No Supabase, no service worker, no deploy.",
  "scripts": { "dev": "vite", "build": "vite build", "preview": "vite preview" },
  "dependencies": { "react": "^19.2.7", "react-dom": "^19.2.7" },
  "devDependencies": { "@vitejs/plugin-react": "^6.0.3", "vite": "^8.1.4" }
}
```
