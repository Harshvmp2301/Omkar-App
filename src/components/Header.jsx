import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { Globe, Bell, BellRing, Menu, X, Sun, Moon } from "lucide-react";
import useFocusTrap from "../hooks/useFocusTrap.js";
import { getPushSubscription, pushSupported } from "../utils/push.js";

const Header = forwardRef(function Header(
  {
    t,
    lang,
    tab,
    onTab,
    onToggleLang,
    bellOpen,
    onBell,
    slotRef,
    progressRef,
  },
  ref
) {
  const tabs = [
    { id: "hub", label: t.contentHub },
    { id: "events", label: t.events },
    { id: "gallery", label: t.galleryTab },
    { id: "about", label: t.aboutTab },
  ];

  // Round-10 / audit A1: below 768px the tabs collapse into a focus-
  // trapped drawer. Lang + bell stay visible — they're used every visit.
  const [menuOpen, setMenuOpen] = useState(false);
  /* The compact dropdown animates OUT as well as in, growing from the button
     on open and shrinking back on close. React unmounts the panel on close,
     which would kill any exit animation, so the panel stays mounted for one
     short closing phase and then unmounts. Under reduced motion the phase is
     skipped entirely — show/hide is instant, as specified. */
  const [menuClosing, setMenuClosing] = useState(false);
  const closeTimer = useRef(0);
  const beginClose = useCallback(() => {
    setMenuOpen(false);
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setMenuClosing(false);
      return;
    }
    setMenuClosing(true);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setMenuClosing(false), 150);
  }, []);
  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  /* Round 51: the open drawer used to be announced to the stylesheet through
     :has(.nav-drawer), which on Safari restyles the WHOLE document whenever
     anything inside it changes style — including the scroll loop's per-frame
     transform writes, which is exactly when the logo is flying. One class on
     <html> says the same thing for free; the cleanup covers unmount. */
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("drawer-open", menuOpen);
    if (!menuOpen) return () => root.classList.remove("drawer-open");

    /* Round 82 (S6): the lock can cost the visitor their place. Making the
       document unscrollable is exactly the change that makes an engine clamp a
       scroll offset it can no longer represent, so the page behind the menu can
       come back at the top — the "it jumped" half of the same report. The
       offset is taken at open and put back at close, in THIS effect, so there
       is still one mechanism and one owner of the drawer's lifecycle rather
       than a second scroll-lock competing with the class above.

       It is put back only when it was actually lost, so where the engine
       preserved the position (desktop Chrome does) this does nothing at all. */
    const openedAtScroll = window.scrollY || 0;
    return () => {
      root.classList.remove("drawer-open");
      if ((window.scrollY || 0) === openedAtScroll) return;
      // `html { scroll-behavior: smooth }` governs programmatic scrolls too, so
      // "instant" is not a preference here: without it, closing the menu would
      // GLIDE the page back instead of simply never having moved it.
      try {
        window.scrollTo({ top: openedAtScroll, left: 0, behavior: "instant" });
      } catch {
        // An engine whose ScrollBehavior enum predates "instant" rejects the
        // whole options dictionary. Gliding beats throwing in a cleanup.
        window.scrollTo(0, openedAtScroll);
      }
    };
  }, [menuOpen]);
  const menuBtnRef = useRef(null);
  const drawerRef = useRef(null);
  // The row for the page the visitor is on. Opening the menu focuses THIS row
  // instead of the first one, so the focused row and the active row are the
  // same row — one underline, not two.
  const activeTabRef = useRef(null);
  const closeMenu = beginClose;
  useFocusTrap(drawerRef, menuOpen, {
    onEscape: closeMenu,
    restoreRef: menuBtnRef,
    initialFocus: activeTabRef,
  });

  // Crossing into desktop while the drawer is open → snap it shut.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => {
      if (!mq.matches) return;
      // Crossing to laptop width the phone menu ceases to exist: drop any
      // closing phase too, so nothing is left mounted for even a frame.
      if (closeTimer.current) clearTimeout(closeTimer.current);
      setMenuClosing(false);
      setMenuOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Tap outside the drawer (or its button) closes it.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => {
      if (drawerRef.current?.contains(e.target) || menuBtnRef.current?.contains(e.target)) return;
      beginClose(); // the page stays: let the panel shrink back to the button
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menuOpen, beginClose]);

  /* Charter B (B7): hold the page still behind the open drawer WITHOUT taking
     pinch-zoom away — which is exactly what the stylesheet's old
     `html.drawer-open { touch-action: none }` did. That rule removed every
     touch gesture on the document, zoom included, for as long as the menu was
     open. The CSS half of this change is in styles.css, where the two
     alternatives that were considered and rejected are written down.

     Three rules, each with a reason that is easy to lose:

     1. Two or more fingers down is a pinch, so it is let through untouched.
        That is the whole point of the batch.
     2. A touch that BEGAN inside the drawer is the drawer's own scroll, and the
        drawer must stay scrollable on a viewport too short for five rows.
        `event.target` is the element the touch started on, which keeps this
        check stable for the whole gesture instead of flickering per frame as
        the finger crosses child elements.
     3. The bell panel stands the lock down. It is a second modal with its own
        scrim and focus trap; the bell that opens it lives in this header and
        stays visible above the drawer, so both can be open at once — and a lock
        scoped to the drawer would make that panel unscrollable. Standing down
        restores exactly the behaviour the bell panel has always had on its own,
        so it is not a new hole.

     `passive: false` is not a detail. Browsers install document-level touch
     listeners as passive by default, and a passive listener's preventDefault is
     ignored with a console warning — so omitting it would leave a lock that
     looks implemented, passes every test that reads this file, and does nothing
     at all on a phone.

     WHAT CANNOT BE VERIFIED HERE: happy-dom dispatches events but has no
     gesture pipeline, no viewport panning and no pinch. The tests prove this
     listener is registered non-passively, that it prevents a single-finger move
     outside the drawer, that it does not prevent a two-finger move or one that
     began inside the drawer, and that it is removed on close. Whether iOS
     Safari consequently holds the page still WHILE STILL ALLOWING ZOOM is a
     physical-device question and is reported as outstanding, not claimed. */
  useEffect(() => {
    if (!menuOpen || bellOpen) return undefined;
    const onTouchMove = (event) => {
      if (event.touches && event.touches.length > 1) return;
      if (drawerRef.current?.contains(event.target)) return;
      event.preventDefault();
    };
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => document.removeEventListener("touchmove", onTouchMove);
  }, [menuOpen, bellOpen]);

  // Theme: OS preference decides the first visit (index.html sets
  // data-theme pre-paint); the toggle pins a choice in localStorage and
  // otherwise the app follows live system changes — no excuses mode.
  const [theme, setTheme] = useState(
    () => document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark"
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => {
      if (window.localStorage.getItem("omkar_theme")) return; // user pinned a mode
      const next = mq.matches ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      setTheme(next);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem("omkar_theme", next);
    } catch {
      /* private mode — session-only choice */
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "light" ? "#FAF7F2" : "#170B10");
    setTheme(next);
  };

  const goTo = (id) => {
    // Navigate AND close in one action — and close it INSTANTLY: the page is
    // leaving, so an exit animation would only compete with the route
    // transition for the same frames and read as a pause before the new view.
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setMenuClosing(false);
    setMenuOpen(false);
    onTab(id);
  };

  /* Round 35: the bell wears its state. A device that already enabled
     notifications gets the ringing bell (BellRing — the bell with the two
     sound waves); everyone else gets the plain bell. The panel and the
     admin panel dispatch "omkar:pushchange" whenever a subscription is
     created or deleted in this window, so the icon flips the moment the
     tap happens — no reload, no second source of truth. */
  const [pushOn, setPushOn] = useState(false);
  useEffect(() => {
    let alive = true;
    const read = () => {
      if (!pushSupported()) {
        if (alive) setPushOn(false);
        return;
      }
      getPushSubscription()
        .then((sub) => {
          if (alive) setPushOn(Boolean(sub));
        })
        .catch(() => {
          if (alive) setPushOn(false);
        });
    };
    read();
    window.addEventListener("omkar:pushchange", read);
    return () => {
      alive = false;
      window.removeEventListener("omkar:pushchange", read);
    };
  }, []);

  const tabButtons = () =>
    tabs.map((tb) => (
      <button
        key={tb.id}
        type="button"
        className={`tab-btn ${tab === tb.id ? "active" : ""}`}
        onClick={() => goTo(tb.id)}
        aria-current={tab === tb.id ? "page" : undefined}
        ref={
          tab === tb.id
            ? (el) => {
                activeTabRef.current = el;
              }
            : undefined
        }
      >
        {tb.label}
      </button>
    ));

  return (
    <header className="header" ref={ref}>
      <div className="header-left">
        {/* Invisible slot reserving the logo's final resting place in the navbar.
            The ONE logo element (rendered at page level, fixed-positioned) flies
            into it — see App.jsx. */}
        <span className="logo-slot" ref={slotRef} aria-hidden="true" />
        <div className="wordmark display" aria-hidden="true">
          {t.appName}
        </div>
      </div>
      <nav className="tabs tabs--desktop" aria-label="Primary">
        {tabButtons()}
      </nav>
      <div className="header-actions">
        <button
          type="button"
          className="lang-btn"
          onClick={toggleTheme}
          title={theme === "light" ? t.themeToDark : t.themeToLight}
          aria-label={theme === "light" ? t.themeToDark : t.themeToLight}
        >
          {theme === "light" ? (
            <Moon size={14} aria-hidden="true" />
          ) : (
            <Sun size={14} aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          className="lang-btn"
          onClick={onToggleLang}
          title={t.toggleLanguage}
          aria-label={t.toggleLanguage}
        >
          <Globe size={14} aria-hidden="true" /> {lang === "en" ? "ಕನ್ನಡ" : "English"}
        </button>
        {/* Round 34: the bell IS the notifications door — one tap, one
            meaning. It opens the panel; nothing local fires any more. */}
        <button
          type="button"
          className={`notif-btn ${bellOpen ? "active" : ""} ${pushOn ? "on" : ""}`}
          onClick={onBell}
          title={pushOn ? t.alertsStatusOn : t.alertsTitle}
          aria-label={pushOn ? t.alertsStatusOn : t.alertsTitle}
          aria-expanded={bellOpen}
          aria-haspopup="dialog"
        >
          {/* Round 35: enabled = the ringing bell, plain = not yet. */}
          {pushOn ? <BellRing size={14} aria-hidden="true" /> : <Bell size={14} aria-hidden="true" />}
        </button>
        <button
          ref={menuBtnRef}
          type="button"
          className="menu-btn"
          aria-expanded={menuOpen}
          aria-controls="nav-drawer"
          aria-label={menuOpen ? t.closeMenu : t.openMenu}
          onClick={() => {
            if (menuOpen) {
              beginClose();
            } else {
              if (closeTimer.current) clearTimeout(closeTimer.current);
              setMenuClosing(false);
              setMenuOpen(true);
            }
          }}
        >
          {menuOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
        </button>
      </div>

      {/* Mobile dropdown: focus-trapped, Escape/tap-outside close, and it grows
          out of the menu button that opened it. During the closing phase it
          stays mounted but leaves the accessibility tree and ignores pointers. */}
      {(menuOpen || menuClosing) && (
        <nav
          className={`nav-drawer${menuOpen ? "" : " nav-drawer--closing"}`}
          id="nav-drawer"
          ref={drawerRef}
          aria-label={t.appName}
          aria-hidden={menuOpen ? undefined : true}
        >
          <div className="nav-drawer-tabs">{tabButtons()}</div>
        </nav>
      )}

      {/* Scroll progress: a 1px gold hairline whose transform is written
          directly by App's existing rAF scroll loop. No custom property, no
          extra listener — one composited write on one leaf element. */}
      <span className="scroll-progress" ref={progressRef} aria-hidden="true" />
    </header>
  );
});

export default Header;
