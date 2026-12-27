import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, act, waitFor } from "@testing-library/react";
import Events from "./Events.jsx";
import { translations } from "../data/content.js";
import { proto } from "../copy.js";
import { festivalsForYear } from "../utils/festivals.js";

/* ==========================================================================
   The Events page: the .ics download and the computed festival calendar.
   --------------------------------------------------------------------------
   Two properties matter more than any other here, and both are about NOT making
   things up:

     1. The .ics entry must stay a whole-day event. eventsList carries a date and
        no time, so nothing may invent a start hour or a duration — a fabricated
        7pm would land in somebody's real calendar as a fact about the Samithi.

     2. The festival dates must be computed, not typed. If the panchang returns no
        answer for a rule, the row says so; it is never filled with a plausible
        date.

   The clock is pinned. "Today" decides which programs are upcoming and which are
   held, so without a fixed date these tests would quietly change meaning in
   January and could start passing for the wrong reason.
   ========================================================================== */

const NOW = new Date("2026-06-15T12:00:00"); // mid-year: e1 held, e2 + e3 upcoming

const t = translations.en;
const c = proto.en;
const events = t.eventsList;
const festivals = t.festivalList;

/** Capture what downloadIcs actually builds, without touching the filesystem. */
let captured = null;
let clickedAnchor = null;
const origCreate = URL.createObjectURL;
const origRevoke = URL.revokeObjectURL;

async function icsText() {
  expect(captured, "a Blob must have been created").toBeTruthy();
  return await captured.text();
}

function renderEvents(lang = "en") {
  const tr = translations[lang];
  const cp = proto[lang];
  const onNavigate = vi.fn();
  const utils = render(
    <Events t={tr} c={cp} lang={lang} events={tr.eventsList} festivals={tr.festivalList} onNavigate={onNavigate} />
  );
  return { ...utils, onNavigate, tr, cp };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], now: NOW });
  captured = null;
  clickedAnchor = null;
  URL.createObjectURL = (blob) => {
    captured = blob;
    return "blob:omkar-test";
  };
  URL.revokeObjectURL = () => {};
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  URL.createObjectURL = origCreate;
  URL.revokeObjectURL = origRevoke;
});

describe("the page is built from the real programme list", () => {
  it("shows all three real programmes, none invented", () => {
    renderEvents();
    for (const e of events) {
      expect(screen.getAllByText(e.title).length, `${e.title} must appear`).toBeGreaterThan(0);
    }
    // Every rendered <h3> that looks like a programme title is a real one.
    const headings = [...document.querySelectorAll(".event-row h3, .featured-body h3")].map((h) => h.textContent);
    expect(headings.length).toBe(events.length);
    for (const h of headings) expect(events.some((e) => e.title === h)).toBe(true);
  });

  it("splits held from upcoming by the pinned clock, not by a hardcoded list", () => {
    renderEvents();
    // 2026-06-15: e1 (April) is over; e2 (October) and e3 (December) are ahead.
    // Twice by design: the section heading and the flag on the featured card.
    expect(screen.getAllByText(t.nextProgram)).toHaveLength(2);
    const featured = document.querySelector(".featured-body h3");
    expect(featured.textContent).toBe(events.find((e) => e.id === "e2").title);
    // Twice again: the "Held" section heading and the badge on the held row.
    expect(screen.getAllByText(t.held)).toHaveLength(2);
    const heldTitles = [...document.querySelectorAll('.event-row[data-held="true"] h3')].map((h) => h.textContent);
    expect(heldTitles).toEqual([events.find((e) => e.id === "e1").title]);
  });

  it("marks a held programme as held instead of hiding it — the year is a record", () => {
    renderEvents();
    const held = document.querySelector('.event-row[data-held="true"]');
    expect(held).toBeTruthy();
    expect(held.textContent).toContain(t.held);
    // And it still offers the calendar download: a past programme is worth keeping.
    expect(held.querySelector(".ics-btn")).toBeTruthy();
  });

  it("reports the real venue, and does not use a past programme's venue as 'next'", () => {
    renderEvents();
    expect(screen.getAllByText(events[0].venue).length).toBeGreaterThan(0);
    const featuredVenue = document.querySelector(".featured-body .facts");
    expect(featuredVenue.textContent).toContain(events.find((e) => e.id === "e2").venue);
  });
});

describe("Scene 5 — the Past / Upcoming segmented control", () => {
  const seg = () => document.querySelector(".seg");
  const btns = () => [...document.querySelectorAll(".seg-btn")];
  const panels = () => [...document.querySelectorAll(".seg-panel")];
  const upcomingBtn = () => document.getElementById("seg-upcoming");
  const heldBtn = () => document.getElementById("seg-held");

  it("offers the two real labels, with exactly one pressed", () => {
    renderEvents();
    // Both labels are production's own keys — nothing was invented to name a filter.
    expect(btns().map((b) => b.textContent)).toEqual([t.upcomingPrograms, t.held]);
    expect(btns().map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    expect(seg().getAttribute("role")).toBe("group");
    expect(seg().getAttribute("aria-label")).toBe(t.allPrograms);
    // The pill is moving decoration: a screen reader must not be told about it.
    expect(document.querySelector(".seg-pill").getAttribute("aria-hidden")).toBe("true");
    // Each panel is named by its own segment, so the association survives the
    // removal of the two duplicate headings.
    expect(panels().map((p) => p.getAttribute("aria-labelledby"))).toEqual(["seg-upcoming", "seg-held"]);
  });

  it("keeps every programme in the document — a held programme is the year's record", () => {
    renderEvents();
    expect(panels()).toHaveLength(2);
    expect(panels()[0].hidden).toBe(false);
    expect(panels()[1].hidden).toBe(true);
    // Hidden, not unmounted: all three real programmes are still in the DOM, so a
    // server render carries the whole year and nothing is reachable only by click.
    for (const e of events) {
      expect(screen.getAllByText(e.title).length, `${e.title} must still be in the document`).toBeGreaterThan(0);
    }
    expect(document.querySelectorAll('.event-row[data-held="true"]')).toHaveLength(1);
  });

  it("switches which group is shown, and switches back, without touching the data", () => {
    renderEvents();
    fireEvent.click(heldBtn());
    expect(panels()[0].hidden).toBe(true);
    expect(panels()[1].hidden).toBe(false);
    expect(heldBtn().getAttribute("aria-pressed")).toBe("true");
    expect(upcomingBtn().getAttribute("aria-pressed")).toBe("false");
    // The held row itself is unchanged by the filter: still marked held, still
    // offering the calendar download. A past programme is worth keeping.
    const held = document.querySelector('.event-row[data-held="true"]');
    expect(held.textContent).toContain(t.held);
    expect(held.querySelector(".ics-btn")).toBeTruthy();

    fireEvent.click(upcomingBtn());
    expect(panels()[0].hidden).toBe(false);
    expect(panels()[1].hidden).toBe(true);
    expect(upcomingBtn().getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".featured")).toBeTruthy();
  });

  it("does not offer a filter with only one answer", () => {
    // Nothing held yet: a two-option control would offer a choice with a single
    // possible answer, and a one-option control is not a control.
    render(
      <Events t={t} c={c} lang="en" events={[events[1], events[2]]} festivals={festivals} onNavigate={vi.fn()} />
    );
    expect(document.querySelector(".seg")).toBeNull();
    expect(document.querySelector(".featured")).toBeTruthy();
    expect(screen.getAllByText(events[1].title).length).toBeGreaterThan(0);
  });

  it("renders the control and both labels in Kannada", () => {
    renderEvents("kn");
    const kn = translations.kn;
    expect(btns().map((b) => b.textContent)).toEqual([kn.upcomingPrograms, kn.held]);
    expect(btns().every((b) => b.getAttribute("lang") === "kn")).toBe(true);
    expect(panels()[1].hidden).toBe(true);
  });
});

describe("the .ics download never invents a time", () => {
  it("offers a calendar control for every programme", () => {
    renderEvents();
    const btns = [...document.querySelectorAll(".ics-btn")];
    expect(btns).toHaveLength(events.length);
    for (const b of btns) {
      expect(b.tagName).toBe("BUTTON");
      expect(b.getAttribute("type")).toBe("button");
      expect(b.textContent).toContain(t.addToCalendar);
    }
  });

  it("builds a whole-day VEVENT for a programme that has a date but no time", async () => {
    renderEvents();
    const e2 = events.find((e) => e.id === "e2");
    const btn = [...document.querySelectorAll(".ics-btn")].find((b) =>
      b.closest("article")?.textContent.includes(e2.title)
    );
    expect(btn, "the button for e2 must exist").toBeTruthy();

    fireEvent.click(btn);

    const text = await icsText();
    expect(text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    // VALUE=DATE is the all-day form. A timed entry would read DTSTART:20261002T…
    expect(text).toContain("DTSTART;VALUE=DATE:20261002\r\n");
    expect(text).toContain("DTEND;VALUE=DATE:20261003\r\n");
    expect(text).not.toMatch(/DTSTART:\d{8}T/);
    expect(text).not.toMatch(/DTEND:\d{8}T/);
    // No duration was invented either.
    expect(text).not.toContain("DURATION:");
  });

  it("carries the real title and venue, and nothing else", async () => {
    renderEvents();
    const e3 = events.find((e) => e.id === "e3");
    fireEvent.click(
      [...document.querySelectorAll(".ics-btn")].find((b) =>
        b.closest("article")?.textContent.includes(e3.title) ||
        document.querySelector(".featured-body h3")?.textContent === e3.title
      ) ?? document.querySelector(".featured-actions .ics-btn")
    );
    const text = await icsText();
    expect(text).toContain(`SUMMARY:${e3.title}`);
    // escapeICS backslash-escapes commas and semicolons, because an unescaped one
    // would split the value into extra iCalendar properties and corrupt the entry.
    // The venue has two commas, so this is a real escaping case, not a trivial one.
    expect(e3.venue.split(", ")).toHaveLength(3);
    expect(text).toContain("LOCATION:Sri Krishna Temple\\, Darsait\\, Muscat");
    expect(text).not.toContain(`LOCATION:${e3.venue}`);
    // e3 has no guest at all, so nothing is written for one.
    expect(text).not.toContain("DESCRIPTION:");
    expect(text).toContain("UID:20261218-sri-anjaneya-pooje@omkarsamithi");
  });

  it("adds the guest as a description only when there is a real guest", async () => {
    renderEvents();
    // e2's guest is a TBA placeholder, e1 has a named guest.
    const e1 = events.find((e) => e.id === "e1");
    fireEvent.click(
      [...document.querySelectorAll(".ics-btn")].find((b) => b.closest("article")?.textContent.includes(e1.title))
    );
    const withGuest = await icsText();
    expect(withGuest).toContain(`DESCRIPTION:Guest: ${e1.guest}`);

    captured = null;
    const e2 = events.find((e) => e.id === "e2");
    fireEvent.click(
      [...document.querySelectorAll(".ics-btn")].find((b) => b.closest("article")?.textContent.includes(e2.title))
    );
    const tba = await icsText();
    // "Guest TBA" is not a guest. It must not be written into a calendar file.
    expect(tba).not.toContain("DESCRIPTION:");
    expect(tba).not.toMatch(/TBA/i);
  });

  it("confirms the download in the visitor's language, then stops saying so", () => {
    renderEvents();
    fireEvent.click(document.querySelector(".ics-btn"));
    // Queried synchronously on purpose: fireEvent is already wrapped in act, and
    // testing-library's findBy* helpers poll with real timers, which never advance
    // under vi.useFakeTimers and would hang the test.
    const flash = document.querySelector(".ics-flash");
    expect(flash, "the confirmation must appear").toBeTruthy();
    expect(flash.textContent).toContain(t.icsDownloaded);

    // role="status" rather than "alert": a confirmation should not interrupt.
    expect(flash.getAttribute("role")).toBe("status");

    act(() => { vi.advanceTimersByTime(5000); });
    expect(document.querySelector(".ics-flash"), "the message must clear itself").toBeNull();
  });

  it("says so honestly when the file could not be created", () => {
    // Force the download path to fail: no Blob URL means downloadIcs returns false.
    URL.createObjectURL = () => { throw new Error("denied"); };
    renderEvents();
    fireEvent.click(document.querySelector(".ics-btn"));
    const flash = document.querySelector(".ics-flash");
    expect(flash, "a failure must still be reported").toBeTruthy();
    expect(flash.textContent).toContain(c.icsFailed);
    // It must NOT claim success.
    expect(flash.textContent).not.toContain(t.icsDownloaded);
  });

  it("names the file after the programme, so three downloads do not collide", async () => {
    renderEvents();
    const names = [];
    const orig = document.createElement.bind(document);
    document.createElement = (tag) => {
      const el = orig(tag);
      // Intercept the anchor's click so nothing is actually written to disk.
      if (tag === "a") el.click = () => { names.push(el.download); clickedAnchor = el; };
      return el;
    };
    for (const b of document.querySelectorAll(".ics-btn")) fireEvent.click(b);
    expect(names).toHaveLength(events.length);
    expect(new Set(names).size).toBe(events.length, "filenames must be distinct");
    for (const n of names) expect(n).toMatch(/^omkar-.+\.ics$/);
    document.createElement = orig;
  });
});

describe("the festival calendar computes its dates", () => {
  it("renders festivals from the real 28-entry catalogue", () => {
    renderEvents();
    const items = [...document.querySelectorAll(".fest-item")];
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThanOrEqual(festivals.length);
    // Every rendered festival is a real one from content.js.
    for (const el of items) {
      const title = el.querySelector("h3").textContent;
      expect(festivals.some((f) => f.title === title), `"${title}" must be real`).toBe(true);
    }
  });

  it("shows the disclaimer, so a computed date is never read as a fixed one", () => {
    renderEvents();
    expect(screen.getByText(t.festivalNote)).toBeTruthy();
  });

  it("matches what the engine returns for the current year", () => {
    renderEvents();
    const year = NOW.getFullYear();
    const expected = festivalsForYear(festivals, year);
    const rendered = [...document.querySelectorAll(".fest-item")].map((el) => ({
      title: el.querySelector("h3").textContent,
      date: el.querySelector(".fest-date")?.textContent ?? "",
    }));
    // The page opens collapsed, so compare against the same slice.
    for (let i = 0; i < rendered.length; i++) {
      expect(rendered[i].title).toBe(expected[i].title);
      if (expected[i].date) {
        // "14 JAN 2026": no leading zero on the day, year at the end.
        const day = String(Number(expected[i].date.slice(8, 10)));
        expect(rendered[i].date.startsWith(day + " ")).toBe(true);
        expect(rendered[i].date.endsWith(expected[i].date.slice(0, 4))).toBe(true);
      }
    }
  });

  it("expands to the whole catalogue and collapses again", () => {
    renderEvents();
    const more = [...document.querySelectorAll(".fest-more button")];
    expect(more.length, "the full list is longer than the preview").toBe(1);
    const btn = more[0];
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(document.querySelectorAll(".fest-item")).toHaveLength(9);

    fireEvent.click(btn);
    expect(document.querySelectorAll(".fest-item")).toHaveLength(festivals.length);
    expect(btn.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(btn);
    expect(document.querySelectorAll(".fest-item")).toHaveLength(9);
  });

  it("pages the year, and the dates really move with it", () => {
    renderEvents();
    const before = [...document.querySelectorAll(".fest-item .fest-date")].map((e) => e.textContent);
    const [prev, next] = document.querySelectorAll(".year-btn");
    expect(prev.getAttribute("aria-label")).toBe(c.yearPrev);
    expect(next.getAttribute("aria-label")).toBe(c.yearNext);
    expect(document.querySelector(".year-value").textContent).toBe("2026");

    fireEvent.click(next);
    expect(document.querySelector(".year-value").textContent).toBe("2027");
    const after = [...document.querySelectorAll(".fest-item .fest-date")].map((e) => e.textContent);
    // Same festivals, different year: the labels must differ, and say 2027.
    expect(after).not.toEqual(before);
    expect(after.every((d) => d.endsWith("2027"))).toBe(true);
    // And they agree with the engine.
    const engine = festivalsForYear(festivals, 2027);
    expect(engine.every((f) => f.date && f.date.startsWith("2027"))).toBe(true);

    fireEvent.click(prev);
    expect(document.querySelector(".year-value").textContent).toBe("2026");
  });

  it("every festival resolves for the years a visitor can page through", () => {
    renderEvents();
    for (const year of [2025, 2026, 2027, 2028]) {
      const list = festivalsForYear(festivals, year);
      expect(list).toHaveLength(festivals.length);
      const missing = list.filter((f) => !f.date);
      expect(missing.map((f) => f.id), `${year} must date every festival`).toEqual([]);
    }
    // Which also means the "no computed date" copy stays unused in practice —
    // it exists for the case where a rule genuinely has no answer.
    expect(document.querySelector(".fest-date--none")).toBeNull();
    expect(c.festDateNone).toBeTruthy();
  });

  it("renders the Kannada catalogue with Kannada digits and month names", () => {
    renderEvents("kn");
    const dates = [...document.querySelectorAll(".fest-item .fest-date")].map((e) => e.textContent);
    expect(dates.length).toBeGreaterThan(0);
    // Kannada digits ೦-೯ must appear; ASCII digits must not.
    expect(dates.some((d) => /[\u0CE6-\u0CEF]/.test(d))).toBe(true);
    expect(dates.every((d) => !/[0-9]/.test(d))).toBe(true);
    expect(document.querySelector(".year-value").textContent).toMatch(/^[\u0CE6-\u0CEF]+$/);
    expect(screen.getByText(translations.kn.festivalNote)).toBeTruthy();
  });

  it("gives both languages the same festival on the same day", () => {
    const en = festivalsForYear(translations.en.festivalList, 2026).map((f) => f.date);
    const kn = festivalsForYear(translations.kn.festivalList, 2026).map((f) => f.date);
    expect(en).toEqual(kn);
    expect(en.every(Boolean)).toBe(true);
  });
});
