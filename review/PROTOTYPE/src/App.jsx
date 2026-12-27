import { useEffect, useRef, useState } from "react";
import { translations } from "./data/content.js";
import { proto } from "./copy.js";
import { useRoute, TABS } from "./router.js";
import { useReveal, useMotionGates, usePrefersReducedMotion } from "./hooks/useMotion.js";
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

  /* ---- a footer link that targets a SECTION, not a page ------------------
     The router cannot express this: location.hash IS the route, so "#/about"
     has no room left for "#contact". And the target page is not even mounted
     yet — the swap is deliberately delayed by LEAVE_MS so the outgoing page can
     finish its exit — so no number of frames waited inside the footer can know
     when the section exists. The footer's first attempt did exactly that and
     failed in a real browser: the route changed and the visitor was left at the
     top of the page, 1574px short of the calendar they clicked for.

     So the request is handed here, where the swap is owned, and kept in a REF.
     A ref rather than state on purpose: clearing state inside this effect would
     re-run it with the anchor gone, and the plain-navigation branch below would
     then scrollTo(0,0) and undo the smooth scroll it had just started.

     `html { scroll-padding-top: calc(var(--nav-h) + var(--s-5)) }` in base.css
     keeps the landed section clear of the fixed nav. */
  const anchorRef = useRef(null);
  const anchorTimer = useRef(0);

  const honourAnchor = () => {
    const id = anchorRef.current;
    anchorRef.current = null;
    window.clearTimeout(anchorTimer.current);
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;                    // never scroll to nothing
    // Smooth, unlike a plain tab change, because this is a request to go
    // somewhere on a page — and instant when the visitor has asked for less
    // motion. Both honour the same preference the rest of the app reads.
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  const jumpTo = (route, id) => {
    anchorRef.current = id;
    window.clearTimeout(anchorTimer.current);
    // Fail-safe, the same shape as the thread's: if the section never appears,
    // stop holding the request so the next navigation behaves normally instead
    // of silently swallowing its scroll-to-top.
    anchorTimer.current = window.setTimeout(() => { anchorRef.current = null; }, 1200);
    if (route === shown) { honourAnchor(); return; }   // already on that page
    navigate(route);
  };

  // A new page starts at its top. Production does the same (App.jsx:139 — "Tabs
  // are separate pages: keeping the old scroll position would land the visitor
  // halfway down a page they have not seen").
  useEffect(() => {
    if (anchorRef.current) { honourAnchor(); return; }   // this swap was requested
    // Instant, never smooth: a smooth scroll on every navigation makes tab
    // changes feel slow, and on the route you just came from it animates past
    // content the visitor has already seen.
    //
    // DEFECT FIX: `window.scrollTo(0, 0)` does NOT mean instant. base.css sets
    // `html { scroll-behavior: smooth }`, and an argument-less scrollTo inherits
    // the CSS value — so this comment described one behaviour while the browser
    // performed the other. Measured from the bottom of About: y ran 2221 → 929 → 0
    // over roughly a second, gliding past a page the visitor had just left.
    // `behavior: "instant"` is the explicit override (CSSOM View; Chrome 97+,
    // Firefox 96+, Safari 15.4+), and it is what makes the comment true.
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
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
  // Same dependency list, different job: this one keeps observing so that
  // forever-running animations stop when their section leaves the screen.
  useMotionGates([shown, lang]);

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

  const props = { t, c, lang, onNavigate: navigate, onJump: jumpTo };

  return (
    <>
      <span className="ground-wash" aria-hidden="true" />
      <span className="ground-grain" aria-hidden="true" />

      <Nav
        {...props}
        tab={tab}
        theme={theme}
        onTheme={() => setTheme((v) => (v === "dark" ? "light" : "dark"))}
        /* DEFECT FIX: `onLang` was never passed, so Nav had nothing to call even
           once its button was corrected. Language is functional-updater state, so
           a double click cannot skip a value, and neither `tab` nor `theme` is
           read or written here — switching language cannot change the route. */
        onLang={() => setLang((v) => (v === "en" ? "kn" : "en"))}
      />

      <main id="main" className={leaving ? "main is-leaving" : "main"}>
        {shown === "hub" && <Home {...props} events={events} gallery={gallery} />}
        {shown === "events" && <Events {...props} events={events} festivals={festivals} />}
        {shown === "gallery" && <Gallery {...props} items={gallery} />}
        {shown === "about" && <About {...props} voices={voices} />}
      </main>

      <Footer {...props} venue={venue} threaded={shown === "hub"} />

      {/* Small, fixed, and clearly not part of the design, so this preview can
          never be mistaken for the production site. */}
      <div className="proto-flag" aria-hidden="true">{c.protoFlag}</div>
    </>
  );
}

export { TABS };
