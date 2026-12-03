import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../src/App.jsx";
import { translations } from "../../src/data/content.js";

/**
 * Round 81 P1 — the language switch, clicked, through the real App.
 *
 * This is the smallest real boundary that can answer the question. The button
 * lives in Header, but the things a language change must actually do —
 * `<html lang>`, the document title, the stored preference, the Kannada
 * webfont, and every visible string — are owned by App. Testing Header alone
 * would only prove that a callback fires, which is the kind of assertion the
 * round's rules forbid.
 *
 * Nothing here is mocked. There is no Supabase configuration in a test run, so
 * every loader resolves to its curated fallback WITHOUT issuing a request, and
 * the shared network blocker stays silent. `#/admin` is never routed to, so the
 * lazily imported dashboard is never fetched.
 *
 * The clock is pinned (Date only — timers stay real, so nothing sleeps) to keep
 * the "upcoming programs" list identical on every run and every calendar day.
 */

const en = translations.en;
const kn = translations.kn;

/** 15 October 2026: e1 and e2 have been held, e3 (18 December) is ahead. */
const TODAY = new Date("2026-10-15T09:00:00.000Z");

const langButton = () =>
  screen.getByRole("button", {
    name: document.documentElement.lang === "kn" ? kn.toggleLanguage : en.toggleLanguage,
  });

/* The header's desktop tab bar. Scoped deliberately: "Events", "Gallery" and
   "About" are ALSO the accessible names of three buttons in the footer's
   Explore column, so an unscoped getByRole("button", { name: "Events" }) finds
   two elements and throws. Both do the same job, but a test must say which one
   it pressed. (Logged as an accessibility observation in the round report —
   the two landmarks do disambiguate them for a screen-reader user.) */
const primaryNav = () => screen.getByRole("navigation", { name: "Primary" });
const tabButton = (label) => within(primaryNav()).getByRole("button", { name: label });
/* The toast is read by class, and this is the one place in the tier that does
   so deliberately: App renders three different `role="status"` elements (the
   toast, the reminder strip and an in-tab push line), so a role query is
   ambiguous. `.toast` is the component's own contract for "the thing flash()
   put on screen", not a styling detail. */
const toast = () => document.querySelector(".toast");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(TODAY);
});

describe("round 81 — switching language is one click, and it reaches the document", () => {
  it("opens in English, and says so to the document and the tab", async () => {
    render(<App />);

    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(document.title).toBe(`${en.contentHub} · ${en.appNamePlain} · Muscat`);
    expect(await screen.findByRole("button", { name: en.heroCtaPrograms })).toBeInTheDocument();
  });

  it("flips every visible string, the document language and the tab title", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("button", { name: en.heroCtaPrograms });

    await user.click(langButton());

    expect(document.documentElement).toHaveAttribute("lang", "kn");
    expect(document.title).toBe(`${kn.contentHub} · ${kn.appNamePlain} · Muscat`);
    expect(screen.getByRole("button", { name: kn.heroCtaPrograms })).toBeInTheDocument();
    // queryByRole, not getByRole: getByRole THROWS when the element is absent,
    // so `expect(getByRole(...)).toBeNull()` can never pass — it fails with
    // "unable to find" whether or not the old language is really gone.
    expect(screen.queryByRole("button", { name: en.heroCtaPrograms })).toBeNull();
    // The header's own controls follow, including the theme button's promise.
    expect(screen.getByRole("button", { name: kn.openMenu })).toBeInTheDocument();
    expect(toast()).toHaveTextContent("ಭಾಷೆ ಬದಲಾಗಿದೆ");
  });

  it("stores the choice, so the next visit opens in Kannada", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("button", { name: en.heroCtaPrograms });
    expect(window.localStorage.getItem("omkar:lang")).toBe('"en"');

    await user.click(langButton());

    // JSON-encoded, because useLocalStorage is the store — and index.html's
    // Kannada-font boot script parses exactly this key.
    expect(window.localStorage.getItem("omkar:lang")).toBe('"kn"');
  });

  it("a returning visitor is met in the language they left", async () => {
    window.localStorage.setItem("omkar:lang", '"kn"');

    render(<App />);

    expect(document.documentElement).toHaveAttribute("lang", "kn");
    expect(document.title).toBe(`${kn.contentHub} · ${kn.appNamePlain} · Muscat`);
    expect(await screen.findByRole("button", { name: kn.heroCtaPrograms })).toBeInTheDocument();
  });

  it("loads the Kannada webfont when Kannada is chosen, and only then", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("button", { name: en.heroCtaPrograms });
    // In the shipped page the font link exists only if the boot script found a
    // stored "kn"; an English first visit must not pay for it.
    expect(document.getElementById("kn-fonts")).toBeNull();

    await user.click(langButton());

    const link = document.getElementById("kn-fonts");
    expect(link).not.toBeNull();
    expect(link.tagName).toBe("LINK");
    expect(link).toHaveAttribute("rel", "stylesheet");
    expect(link.getAttribute("href")).toContain("Noto+Sans+Kannada");
  });

  it("switches back, and does not add a second font link", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("omkar:lang", '"kn"');
    render(<App />);
    await screen.findByRole("button", { name: kn.heroCtaPrograms });
    const first = document.getElementById("kn-fonts");
    expect(first).not.toBeNull();

    await user.click(langButton());

    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(screen.getByRole("button", { name: en.heroCtaPrograms })).toBeInTheDocument();
    expect(document.getElementById("kn-fonts")).toBe(first);
    expect(document.querySelectorAll("#kn-fonts")).toHaveLength(1);
  });

  it("keeps the visitor on the tab they were reading", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(tabButton(en.events));
    expect(
      within(screen.getByRole("main")).getByRole("heading", { name: en.allPrograms }),
    ).toBeInTheDocument();

    await user.click(langButton());

    // Same tab, same scroll position's substitute: the heading is now Kannada,
    // and the address bar still says where the visitor was.
    expect(
      within(screen.getByRole("main")).getByRole("heading", { name: kn.allPrograms }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe("#/events");
  });
});
