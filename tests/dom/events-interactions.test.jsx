import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../src/App.jsx";
import { translations } from "../../src/data/content.js";

/**
 * Round 81 P1 — the Events page: the year's record, its reminder bells and its
 * calendar downloads, driven through the real App.
 *
 * THE CLOCK IS PINNED, and that is load-bearing rather than cosmetic. The
 * curated list carries real 2026 dates (e1 1 April, e2 2 October, e3
 * 18 December), so which rows are "Held" and which still carry controls
 * depends on the day the suite runs. Left alone, this file would have started
 * failing on 19 December 2026. Only `Date` is faked — timers stay real, so
 * nothing in here sleeps.
 *
 * At 15 October 2026: e1 and e2 are history, e3 is 64 days ahead.
 *
 * SAFETY: `downloadIcs` builds a Blob, calls `URL.createObjectURL` and clicks a
 * temporary `<a download>`. `createObjectURL` is stubbed, so no blob URL is
 * minted and no download can start; the real `icsLines`/`Blob` work still runs,
 * which is the part worth knowing about. No file is written by this suite.
 */

const t = translations.en;

/** 15 October 2026 — e1 and e2 held, e3 (18 December) ahead. */
const TODAY = new Date("2026-10-15T09:00:00.000Z");

const FUTURE = t.eventsList.find((e) => e.id === "e3");
const HELD = t.eventsList.find((e) => e.id === "e1");

/* Scoped to <main>: the footer's Explore column has buttons whose accessible
   names are also "Events", "Gallery" and "About". */
const main = () => within(screen.getByRole("main"));
const primaryNav = () => screen.getByRole("navigation", { name: "Primary" });
/* The toast is read by class because App renders three role="status" elements
   (toast, reminder strip, in-tab push line) and a role query is ambiguous. */
const toast = () => document.querySelector(".toast");

const openEvents = async (user) => {
  await user.click(within(primaryNav()).getByRole("button", { name: t.events }));
  await main().findByRole("heading", { name: t.allPrograms });
};
/** The program row a title belongs to — controls are asserted inside it. */
const rowFor = (title) => main().getByText(title).closest(".event-row");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(TODAY);
});

describe("round 81 — the year's record reads correctly on a fixed day", () => {
  it("marks a held program as held, and takes its controls away", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openEvents(user);

    expect(main().getByText(HELD.title)).toBeInTheDocument();
    const row = rowFor(HELD.title);
    expect(within(row).getByText(t.held)).toBeInTheDocument();
    // A program that has happened cannot be reminded about or added to a
    // calendar — the whole actions block is gone, not merely dimmed.
    expect(within(row).queryByRole("button")).toBeNull();
  });

  it("gives a program still ahead its bell and its calendar button", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openEvents(user);

    const row = rowFor(FUTURE.title);
    expect(within(row).getByRole("button", { name: t.remindersOff })).toBeInTheDocument();
    expect(
      within(row).getByRole("button", { name: `${t.addToCalendar}: ${FUTURE.title}` }),
    ).toBeInTheDocument();
    expect(within(row).queryByText(t.held)).toBeNull();
  });
});

describe("round 81 — a reminder bell is a toggle the visitor can see and trust", () => {
  it("presses on click, says so to a screen reader, and confirms out loud", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openEvents(user);
    const row = rowFor(FUTURE.title);
    const bell = within(row).getByRole("button", { name: t.remindersOff });
    expect(bell).toHaveAttribute("aria-pressed", "false");

    await user.click(bell);

    const pressed = within(row).getByRole("button", { name: t.remindersOn });
    expect(pressed).toHaveAttribute("aria-pressed", "true");
    expect(toast()).toHaveTextContent(`${t.remindersOn} — ${FUTURE.title}`);
  });

  it("stores the choice, so a returning visitor is still reminded", async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await openEvents(user);
    await user.click(
      within(rowFor(FUTURE.title)).getByRole("button", { name: t.remindersOff }),
    );
    // useLocalStorage is the store, so the value is JSON under the app's key.
    expect(window.localStorage.getItem("omkar:notify")).toBe(JSON.stringify({ e3: true }));

    // A reload is a fresh App over the same storage.
    first.unmount();
    render(<App />);
    await openEvents(user);

    const row = rowFor(FUTURE.title);
    expect(within(row).getByRole("button", { name: t.remindersOn })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("un-presses on a second click, and says that too", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openEvents(user);
    const row = rowFor(FUTURE.title);
    await user.click(within(row).getByRole("button", { name: t.remindersOff }));
    expect(window.localStorage.getItem("omkar:notify")).toBe(JSON.stringify({ e3: true }));

    await user.click(within(row).getByRole("button", { name: t.remindersOn }));

    expect(within(row).getByRole("button", { name: t.remindersOff })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(window.localStorage.getItem("omkar:notify")).toBe(JSON.stringify({ e3: false }));
    expect(toast()).toHaveTextContent(`${t.remindersOff} — ${FUTURE.title}`);
  });
});

describe("round 81 — the calendar download starts, and no file is written here", () => {
  it("builds a calendar file and tells the visitor what to do with it", async () => {
    // Spied, not replaced: `URL` stays the real constructor (downloadIcs needs
    // none of it, but other code may), while the two statics that could mint a
    // blob URL and later revoke it are inert. The anchor's click() still runs,
    // against a URL that resolves to nothing.
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:omkar-test");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<App />);
    await openEvents(user);
    const row = rowFor(FUTURE.title);

    await user.click(
      within(row).getByRole("button", { name: `${t.addToCalendar}: ${FUTURE.title}` }),
    );

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toContain("text/calendar");
    expect(toast()).toHaveTextContent(t.icsDownloaded);
  });
});
