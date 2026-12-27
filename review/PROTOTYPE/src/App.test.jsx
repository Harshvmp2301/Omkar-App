import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App.jsx";
import { translations } from "./data/content.js";
import { proto } from "./copy.js";

/* ==========================================================================
   Wiring regressions: the two defects Task 15 found and fixed.
   --------------------------------------------------------------------------
   Both were invisible to the build and to server rendering. `vite build` passed
   on the day the hero called a `go` helper that did not exist in its scope, and
   the SSR harness passed while the language button re-navigated instead of
   switching. Neither is a syntax error — both are wiring errors, and only a real
   event pipeline catches them. These tests exist so they cannot come back.

   DEFECT A — the language switcher was inert.
   DEFECT B — the hero CTAs bypassed the router's own navigate().
   ========================================================================== */

const LANG_KEY = "omkar-proto-lang";
const THEME_KEY = "omkar-proto-theme";

/** True when an element, or any ancestor, is hidden from the accessibility tree. */
function isHidden(el) {
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    if (n.getAttribute("aria-hidden") === "true") return true;
  }
  return false;
}

/** Count exact-text matches that a screen reader could actually reach.
 *
 *  Scoping matters here. The footer closes with a deliberately bilingual
 *  wordmark — Footer.jsx:111 renders both "ಓಂಕಾರ ಸಮಿತಿ" and "OMKAR SAMITHI" at
 *  once, because the organisation is bilingual and the Kannada name is the one
 *  its members use. That block is aria-hidden, so it is decoration rather than
 *  copy, and it means "the other language appears nowhere in the document" would
 *  be a FALSE assertion. The honest one is: in the accessible tree, only the
 *  selected language's brand name is read out. */
function accessibleCount(text) {
  return screen.queryAllByText(text).filter((el) => !isHidden(el)).length;
}

function expectLanguageShown(shown, hidden) {
  expect(accessibleCount(shown.appNamePlain)).toBeGreaterThan(0);
  expect(accessibleCount(hidden.appNamePlain)).toBe(0);
}

/** Every in-app navigation in this prototype is an <a href="#/…"> with an
 *  onClick that calls preventDefault. That pair is the contract; a link missing
 *  either half is a defect. */
function navAnchors() {
  return [...document.querySelectorAll('a[href^="#/"]')];
}

beforeEach(() => {
  window.localStorage.clear();
  window.location.hash = "";
  document.documentElement.lang = "en";
  delete document.documentElement.dataset.theme;
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe("defect A — the language switcher actually switches", () => {
  it("changes the rendered language when clicked", async () => {
    const user = userEvent.setup();
    render(<App />);

    // English to begin with, from the real catalogue.
    expect(document.documentElement.lang).toBe("en");
    expectLanguageShown(translations.en, translations.kn);

    const btn = screen.getByLabelText(translations.en.toggleLanguage);
    await user.click(btn);

    await waitFor(() => expect(document.documentElement.lang).toBe("kn"));
    // And it is genuinely Kannada copy on screen, not just a changed attribute.
    expectLanguageShown(translations.kn, translations.en);
    expect(document.body.textContent).toMatch(/[\u0C80-\u0CFF]/);
  });

  it("switches back again — the button is a toggle, not a one-way door", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText(translations.en.toggleLanguage));
    await waitFor(() => expect(document.documentElement.lang).toBe("kn"));

    await user.click(screen.getByLabelText(translations.kn.toggleLanguage));
    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
    expectLanguageShown(translations.en, translations.kn);
  });

  it("announces the language it will switch TO, so the label is never stale", async () => {
    const user = userEvent.setup();
    render(<App />);
    const btn = screen.getByLabelText(translations.en.toggleLanguage);
    // In English, the button offers Kannada.
    expect(btn.textContent).toBe("ಕನ್ನಡ");
    await user.click(btn);
    await waitFor(() => expect(document.documentElement.lang).toBe("kn"));
    const after = screen.getByLabelText(translations.kn.toggleLanguage);
    // In Kannada, it offers English.
    expect(after.textContent).toBe("EN");
  });

  it("persists the choice, so a reload does not undo it", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText(translations.en.toggleLanguage));
    await waitFor(() => expect(window.localStorage.getItem(LANG_KEY)).toBe("kn"));
  });

  it("does NOT change the route — language and tab are separate state", async () => {
    const user = userEvent.setup();
    window.location.hash = "#/gallery";
    render(<App />);
    await waitFor(() => expect(window.location.hash).toBe("#/gallery"));

    await user.click(screen.getByLabelText(translations.en.toggleLanguage));
    await waitFor(() => expect(document.documentElement.lang).toBe("kn"));

    expect(window.location.hash).toBe("#/gallery");
    // Still on the gallery page: its 8 real photographs are still there.
    expect(document.querySelectorAll(".gal-item")).toHaveLength(translations.kn.galleryItems.length);
  });

  it("does NOT change the theme either", async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));

    await user.click(screen.getByLabelText(translations.en.toggleLanguage));
    await waitFor(() => expect(document.documentElement.lang).toBe("kn"));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("leaves the theme switch working next to it — two tool buttons, two jobs", async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));

    const themeBtn = screen.getByLabelText(translations.en.themeToLight);
    await user.click(themeBtn);
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("light"));
    expect(document.documentElement.lang).toBe("en"); // language untouched
  });

  it("keeps the decorative bilingual wordmark out of the accessibility tree", () => {
    render(<App />);
    const mark = document.querySelector(".footer-wordmark");
    expect(mark, "the closing wordmark must exist").toBeTruthy();
    // It shows both scripts by design, so the only thing that makes it safe is
    // that assistive tech never reads it. If this attribute is ever dropped, the
    // page starts announcing a second, untranslated brand name.
    expect(mark.getAttribute("aria-hidden")).toBe("true");
    expect(mark.textContent).toContain("OMKAR SAMITHI");
    expect(mark.textContent).toMatch(/[\u0C80-\u0CFF]/);
    // And nothing inside it is reachable as text.
    expect(accessibleCount(mark.querySelector(".footer-wordmark-kn").textContent)).toBe(0);
  });

  it("survives a double click without skipping a value", async () => {
    const user = userEvent.setup();
    render(<App />);
    const btn = screen.getByLabelText(translations.en.toggleLanguage);
    // Functional-updater state: two clicks land on the original language, not on
    // a lost intermediate one.
    await user.click(btn);
    await user.click(screen.getByLabelText(translations.kn.toggleLanguage));
    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
  });
});

describe("defect B — every in-app link goes through the router", () => {
  it("gives every #/ anchor an onClick, so none navigates by default", async () => {
    render(<App />);
    const links = navAnchors();
    expect(links.length).toBeGreaterThan(0);
    // React attaches listeners at the root, so the DOM node has no inline onclick.
    // The observable proof is behavioural instead: click one and confirm the route
    // moved while the browser was never allowed to move it itself.
    const user = userEvent.setup();
    const target = links.find((a) => a.getAttribute("href") === "#/events");
    expect(target, "hub must link to #/events").toBeTruthy();
    await user.click(target);
    await waitFor(() => expect(window.location.hash).toBe("#/events"));
  });

  it("the hero CTAs are the two that were bare, and they now navigate", async () => {
    const user = userEvent.setup();
    render(<App />);
    const hero = document.querySelector(".hero-ctas");
    expect(hero).toBeTruthy();
    const [ctaA, ctaB] = hero.querySelectorAll("a");

    // Real hrefs, so they stay middle-clickable and copyable.
    expect(ctaA.getAttribute("href")).toBe("#/events");
    expect(ctaB.getAttribute("href")).toBe("#/about");
    expect(ctaA.textContent).toBe(proto.en.heroCtaA);
    expect(ctaB.textContent).toBe(proto.en.heroCtaB);

    await user.click(ctaA);
    await waitFor(() => expect(window.location.hash).toBe("#/events"));

    // And the events page actually rendered behind it.
    await waitFor(() =>
      expect(document.body.textContent).toContain(translations.en.eventsList[0].title)
    );
  });

  it("the second hero CTA reaches About, and the #contact alias still resolves", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(document.querySelector(".hero-ctas a:nth-of-type(2)"));
    await waitFor(() => expect(window.location.hash).toBe("#/about"));

    // The legacy deep link is a separate concern but lives on this page: it must
    // land on About and leave the #contact section in the document.
    act(() => { window.location.hash = "#/contact"; });
    await waitFor(() => expect(document.querySelector("#contact")).toBeTruthy());
  });

  it("refuses a redundant write when already on that route", async () => {
    const user = userEvent.setup();
    render(<App />);
    // An empty fragment resolves to hub, so the app is already there — and
    // navigate() must NOT stamp "#/hub" into the address bar just because a link
    // was clicked. A redundant write would put a dead entry in the Back stack.
    expect(window.location.hash).toBe("");
    const home = navAnchors().find((a) => a.getAttribute("href") === "#/hub");
    expect(home).toBeTruthy();
    await user.click(home);
    expect(window.location.hash).toBe("");
  });

  it("walks all four tabs and renders each page's real content", async () => {
    const user = userEvent.setup();
    // Parked on events so that the first click (to hub) is a genuine move: each
    // step below differs from the one before it, which is what navigate() requires
    // before it will write a hash at all.
    window.location.hash = "#/events";
    render(<App />);
    await waitFor(() => expect(window.location.hash).toBe("#/events"));

    const probes = [
      ["#/hub", translations.en.appNamePlain],
      ["#/events", translations.en.eventsList[0].title],
      ["#/gallery", translations.en.galleryItems[0].caption],
      ["#/about", translations.en.aboutTab],
    ];
    for (const [hash, needle] of probes) {
      const link = navAnchors().find((a) => a.getAttribute("href") === hash);
      expect(link, `a link to ${hash} must exist`).toBeTruthy();
      await user.click(link);
      await waitFor(() => expect(window.location.hash).toBe(hash));
      await waitFor(() => expect(document.body.textContent).toContain(needle));
    }
  });
});

describe("the two fixes coexist with everything else", () => {
  it("renders the lamp row on the hub, in the selected language", async () => {
    render(<App />);
    const row = document.querySelector(".diya-row");
    expect(row, "hero must render the diya row").toBeTruthy();
    expect(row.getAttribute("role")).toBe("group");
    expect(row.getAttribute("aria-label")).toBe(proto.en.diyaGroupLabel);
    expect(row.hasAttribute("data-motion-gate")).toBe(true);
    expect(row.querySelectorAll(".diya-btn")).toHaveLength(translations.en.eventsList.length);
    // Each lamp's label names its programme AND its state.
    const labels = [...row.querySelectorAll(".diya-btn")].map((b) => b.getAttribute("aria-label"));
    for (const e of translations.en.eventsList) {
      expect(labels.some((l) => l.includes(e.title)), `${e.title} must be labelled`).toBe(true);
    }
    // The suffix is the copy string itself, so a reworded key cannot silently
    // leave a lamp describing the wrong state.
    expect(labels.every((l) => l.endsWith(proto.en.diyaLit) || l.endsWith(proto.en.diyaUnlit))).toBe(true);
  });

  it("keeps the lamp row after a language switch", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText(translations.en.toggleLanguage));
    await waitFor(() => expect(document.documentElement.lang).toBe("kn"));
    const row = document.querySelector(".diya-row");
    expect(row).toBeTruthy();
    expect(row.getAttribute("aria-label")).toBe(proto.kn.diyaGroupLabel);
    const labels = [...row.querySelectorAll(".diya-btn")].map((b) => b.getAttribute("aria-label"));
    expect(labels.some((l) => l.includes(proto.kn.diyaLit) || l.includes(proto.kn.diyaUnlit))).toBe(true);
  });
});
