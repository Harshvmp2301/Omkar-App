import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import App from "../../src/App.jsx";
import { translations } from "../../src/data/content.js";
import { loadEvents } from "../../src/utils/events.js";

/**
 * Round 83 — the footer's "Get Directions" link follows the LIVE program list.
 *
 * It used to read `t.eventsList[0]?.venue`: the first entry of the CURATED
 * fallback, which is the April program whatever the dashboard says. So the day a
 * program is held somewhere else and entered through the dashboard, the footer
 * would have sent visitors to the old address. It went unnoticed because every
 * curated row names the same temple.
 *
 * The only way to see the difference in a test is to make the live list disagree
 * with the curated one, so `loadEvents` is mocked at the module seam App uses.
 * Nothing else is mocked: the rest of App renders for real, and the shared
 * network blocker stays silent because the loader never runs.
 *
 * happy-dom limits: there is no layout, so nothing here proves the link is
 * visible or that Google Maps accepts the query. What is proved is which venue
 * the href is built from.
 */

const t = translations.en;

vi.mock("../../src/utils/events.js", async (importOriginal) => {
  // Keep every other export real — upcomingEvents, sortedByDate and rollDates
  // are the functions under test as much as the link is. Only the loader, which
  // would otherwise fall back to the curated list, is replaced.
  const actual = await importOriginal();
  return { ...actual, loadEvents: vi.fn() };
});

const TEMPLE = "Sri Krishna Temple, Darsait, Muscat";
const HALL = "Shivaji Nagar Community Hall, Muscat";

/** A row shape identical to what mergeEvents hands App. */
const row = (id, date, day, mon, title, venue) => ({
  id,
  date,
  day,
  mon,
  title,
  guest: null,
  venue,
  time: "",
});

/** 15 October 2026: the April and October programs are past, November is ahead. */
const TODAY = new Date("2026-10-15T09:00:00.000Z");

const directionsLink = () => screen.getByRole("link", { name: t.getDirections });
const hrefOf = () => directionsLink().getAttribute("href");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(TODAY);
});

describe("round 83 — the directions link reads the loaded list, not the curated one", () => {
  it("points at the venue of the NEXT program", async () => {
    vi.mocked(loadEvents).mockResolvedValue([
      row("e1", "2026-04-01", "1", "APR", "Omkar Jnanamrutha", TEMPLE),
      row("live", "2026-11-20", "20", "NOV", "Autumn Utsava", HALL),
    ]);

    render(<App />);

    await waitFor(() => expect(hrefOf()).toContain(encodeURIComponent(HALL)));

    // THE fix. Before it the href was built from the curated April row, so it
    // named the temple even though the next program is at the hall.
    expect(hrefOf()).not.toContain(encodeURIComponent(TEMPLE));
    expect(hrefOf()).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
  });

  it("falls back to the loaded list's own first row when nothing is ahead", async () => {
    // After the last dated program of the year `programs` is empty, so the link
    // must not go blank: the merged list still knows the venue.
    vi.mocked(loadEvents).mockResolvedValue([
      row("e1", "2026-04-01", "1", "APR", "Omkar Jnanamrutha", HALL),
      row("e2", "2026-09-02", "2", "SEP", "Omkar Naadamrutha", HALL),
    ]);

    render(<App />);

    await waitFor(() => expect(hrefOf()).toContain(encodeURIComponent(HALL)));
  });

  it("still names the temple when the database is unreachable", async () => {
    // The real loader resolves to the curated list when Supabase is not
    // configured, so a visitor offline or during an outage keeps a working link.
    vi.mocked(loadEvents).mockResolvedValue(t.eventsList);

    render(<App />);

    await waitFor(() => expect(hrefOf()).toContain(encodeURIComponent(TEMPLE)));
  });

  it("never renders an empty href, whatever the list holds", async () => {
    vi.mocked(loadEvents).mockResolvedValue([]);

    render(<App />);

    // programs and events are both empty, so the chain ends at footerLocation.
    await waitFor(() => expect(hrefOf()).toContain(encodeURIComponent(t.footerLocation)));
    expect(hrefOf()).not.toBe("");
  });

  it("survives a row whose venue is missing", async () => {
    vi.mocked(loadEvents).mockResolvedValue([
      row("live", "2026-11-20", "20", "NOV", "Autumn Utsava", ""),
      row("e1", "2026-04-01", "1", "APR", "Omkar Jnanamrutha", TEMPLE),
    ]);

    render(<App />);

    // An empty venue is falsy, so the chain moves on rather than producing a
    // maps link with no query — directionsUrl returns "" for an empty string.
    await waitFor(() => expect(hrefOf()).not.toBe(""));
    expect(hrefOf()).toContain(encodeURIComponent(t.footerLocation));
  });

  it("is one link, in the footer, and it opens outside the app", async () => {
    vi.mocked(loadEvents).mockResolvedValue(t.eventsList);

    render(<App />);
    await waitFor(() => expect(loadEvents).toHaveBeenCalled());

    const link = directionsLink();
    expect(link).toHaveAttribute("target", "_blank");
    // rel must drop the referrer AND the reverse-tabnabbing handle.
    expect(link.getAttribute("rel")).toContain("noreferrer");
    expect(link.closest("footer")).not.toBeNull();
  });
});
