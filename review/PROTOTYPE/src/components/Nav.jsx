import { useEffect, useRef, useState } from "react";
import { TABS, hrefFor } from "../router.js";
import { useScrolled, useScrollProgress, useSlideIndicator } from "../hooks/useMotion.js";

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
export default function Nav({ t, c, lang, tab, onNavigate, onLang, theme, onTheme }) {
  const solid = useScrolled(28);
  const progress = useScrollProgress();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef(null);
  const tabsRef = useRef(null);

  /* §5D's sliding-highlight nav indicator. `tab` and `lang` are the deps: a
     route change moves the highlight, and a language change re-measures it,
     because "ಮುಖಪುಟ" and "Home" are not the same width. It is aria-hidden
     decoration — `aria-current="page"` on the link is what assistive tech
     reads, and a second announcement of the same fact would be noise. */
  useSlideIndicator(tabsRef, ".nav-link", "aria-current", "page", [tab, lang]);

  const labels = {
    hub: t.contentHub,
    events: t.events,
    gallery: t.galleryTab,
    about: t.aboutTab,
  };

  // A route change closes the drawer; so does Escape, which also returns focus
  // to the button that opened it.
  useEffect(() => setOpen(false), [tab]);

  /* §5B BOTTOM SHEET. Two of its three requirements were missing.

     Scroll lock. Without it the page behind the sheet still scrolls — on touch
     the gesture starts on the backdrop and the content slides away underneath a
     menu that is supposed to be modal. `overflow: hidden` on <html> is the cheap
     lock; the `paddingRight` compensation stops the scrollbar gutter collapsing
     and shifting every fixed element sideways by 15px for the life of the sheet,
     which is exactly the horizontal jump §8 checks for.

     Focus trap. Escape and focus-restore were already here, but Tab walked
     straight out of the sheet into the page behind it, so a keyboard user could
     end up operating content they cannot see. Tab now cycles within the sheet,
     and focus moves into it on open rather than waiting for the first press. */
  useEffect(() => {
    if (!open) return undefined;
    const de = document.documentElement;
    const prevOverflow = de.style.overflow;
    const prevPad = de.style.paddingRight;
    const gap = window.innerWidth - de.clientWidth;
    de.style.overflow = "hidden";
    if (gap > 0) de.style.paddingRight = `${gap}px`;

    const sheet = document.getElementById("nav-drawer");
    const focusables = () =>
      sheet
        ? Array.from(
            sheet.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'),
          ).filter((el) => el.offsetWidth > 0 || el.offsetHeight > 0)
        : [];

    const first = focusables()[0];
    if (first) first.focus();

    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (!items.length) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === firstEl || !sheet.contains(active))) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && (active === lastEl || !sheet.contains(active))) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      de.style.overflow = prevOverflow;
      de.style.paddingRight = prevPad;
    };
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

          <nav className="nav-tabs" ref={tabsRef} aria-label="Primary">
            <span className="nav-indicator" aria-hidden="true" />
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
            {/* DEFECT FIX. This called `onNavigate(tab)` — it re-navigated to the
                route the visitor was already on and never touched the language,
                so the switcher was inert. It now calls `onLang`, which App wires
                to the language setter. Route and theme are separate state and
                are left alone, so switching language preserves both. */}
            <button
              type="button"
              className="tool-btn"
              onClick={onLang}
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
      <div
          id="nav-drawer"
          className={open ? "drawer is-open" : "drawer"}
          role="dialog"
          aria-modal={open || undefined}
          aria-label={t.appName}
          aria-hidden={!open}
        >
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
