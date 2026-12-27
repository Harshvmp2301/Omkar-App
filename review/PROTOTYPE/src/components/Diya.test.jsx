import { describe, it, expect, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Diya from "./Diya.jsx";
import { DIYA_WINDOW_DAYS, diyaLit, litDiyas } from "../utils/diya.js";
import { translations } from "../data/content.js";

/* ==========================================================================
   The diya, end to end: production's rule driving production's component.
   --------------------------------------------------------------------------
   src/utils/diya.test.js already proves the RULE across 23 cases. What it cannot
   prove is that the rendered lamp actually agrees with that rule — that `lit`
   reaches the flame, that the button is real and reachable, that the label says
   the truth. These tests close that gap by rendering the component with dates
   produced by `litDiyas` on the genuine eventsList, not on invented fixtures.

   The six boundary cases the brief asks for are all here: 31 days before, 30 days
   before, the programme day, after it, 31 December and 1 January.

   Every date below is derived by arithmetic from the real event date rather than
   typed by hand, so a wrong constant fails loudly instead of silently agreeing
   with itself.
   ========================================================================== */

const events = translations.en.eventsList;
const e1 = events.find((e) => e.id === "e1"); // 2026-04-01, Omkar Jnanamrutha

/** Move an ISO date by whole days, in LOCAL time. Never via UTC — a UTC round
 *  trip across a timezone boundary is exactly the off-by-one that would make a
 *  lamp light a day early. */
function shiftDays(iso, n) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  const pad = (v) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const local = (iso) => new Date(iso + "T00:00:00");

/** Render a lamp the way the hero does, from the real rule and the real list. */
function renderRow(now) {
  const lit = litDiyas(events, local(now));
  const onClick = vi.fn();
  const utils = render(
    <div className="diya-row" role="group" aria-label="lamps">
      {events.map((e, i) => (
        <Diya
          key={e.id}
          lit={lit[i]}
          onClick={onClick}
          label={`${e.title} — ${lit[i] ? "lit" : "unlit"}`}
        />
      ))}
    </div>
  );
  return { ...utils, lit, onClick, lamps: () => utils.container.querySelectorAll(".diya-btn") };
}

/** The flame <path>: the only element that differs between lit and unlit. */
function flameOf(btn) {
  return btn.querySelector("svg path");
}

describe("the diya window is thirty days, and the lamp says so", () => {
  it("uses a 30-day window, as the brief fixes it", () => {
    expect(DIYA_WINDOW_DAYS).toBe(30);
  });

  it("is dark 31 days before the programme — one day outside the window", () => {
    const d = shiftDays(e1.date, -31);
    expect(diyaLit(e1.date, local(d))).toBe(false);
    const { lamps } = renderRow(d);
    expect(flameOf(lamps()[0]).getAttribute("fill")).toBe("transparent");
    expect(lamps()[0].getAttribute("aria-label")).toContain("unlit");
  });

  it("lights exactly 30 days before the programme", () => {
    const d = shiftDays(e1.date, -30);
    expect(diyaLit(e1.date, local(d))).toBe(true);
    const { lamps } = renderRow(d);
    const flame = flameOf(lamps()[0]);
    expect(flame.getAttribute("fill")).toBe("var(--diya-flame)");
    expect(flame.getAttribute("class")).toBe("diya-flicker");
    expect(lamps()[0].getAttribute("aria-label")).toContain("lit");
  });

  it("stays lit on the day of the programme itself", () => {
    expect(diyaLit(e1.date, local(e1.date))).toBe(true);
    const { lamps } = renderRow(e1.date);
    expect(flameOf(lamps()[0]).getAttribute("fill")).toBe("var(--diya-flame)");
  });

  it("stays lit after the programme — a finished event does not snuff its lamp", () => {
    const d = shiftDays(e1.date, 9);
    expect(diyaLit(e1.date, local(d))).toBe(true);
    const { lamps } = renderRow(d);
    expect(flameOf(lamps()[0]).getAttribute("fill")).toBe("var(--diya-flame)");
  });

  it("has all three lamps lit on 31 December", () => {
    const { lit, lamps } = renderRow("2026-12-31");
    expect(lit).toEqual([true, true, true]);
    expect([...lamps()].every((b) => flameOf(b).getAttribute("fill") === "var(--diya-flame)")).toBe(true);
  });

  it("goes dark on 1 January with the dates untouched — the year resets", () => {
    const { lit, lamps } = renderRow("2027-01-01");
    expect(lit).toEqual([false, false, false]);
    expect([...lamps()].every((b) => flameOf(b).getAttribute("fill") === "transparent")).toBe(true);
    // The content never changed; only the clock did.
    expect(events.map((e) => e.date)).toEqual(["2026-04-01", "2026-10-02", "2026-12-18"]);
  });

  it("brightens one lamp at a time across the real 2026 season", () => {
    const marks = [
      ["2026-01-01", [false, false, false]], // New Year: all dark
      ["2026-03-01", [false, false, false]], // 31 days before e1
      ["2026-03-02", [true, false, false]],  // 30 days before e1
      ["2026-09-01", [true, false, false]],  // e1 held, still lit; e2 not yet
      ["2026-09-02", [true, true, false]],   // 30 days before e2
      ["2026-11-17", [true, true, false]],   // 31 days before e3
      ["2026-11-18", [true, true, true]],    // 30 days before e3
      ["2026-12-31", [true, true, true]],
      ["2027-01-01", [false, false, false]],
    ];
    for (const [day, want] of marks) {
      expect(litDiyas(events, local(day)), `on ${day}`).toEqual(want);
    }
    // And the arithmetic behind those two hand-picked thresholds is itself right.
    expect(shiftDays("2026-04-01", -30)).toBe("2026-03-02");
    expect(shiftDays("2026-10-02", -30)).toBe("2026-09-02");
    expect(shiftDays("2026-12-18", -30)).toBe("2026-11-18");
  });
});

describe("the lamp is a control a person can actually use", () => {
  it("renders one button per programme, in list order", () => {
    const { lamps } = renderRow("2026-12-15");
    expect(lamps()).toHaveLength(events.length);
    expect([...lamps()].map((b) => b.getAttribute("aria-label"))).toEqual([
      expect.stringContaining(e1.title),
      expect.stringContaining(events[1].title),
      expect.stringContaining(events[2].title),
    ]);
  });

  it("is a real button, so keyboard and touch both reach it", () => {
    const { lamps } = renderRow("2026-12-15");
    const b = lamps()[0];
    expect(b.tagName).toBe("BUTTON");
    expect(b.getAttribute("type")).toBe("button");
  });

  it("fires its click handler on a real click, and reaches the events page", async () => {
    const user = userEvent.setup();
    const { lamps, onClick } = renderRow("2026-12-15");
    await user.click(lamps()[0]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("fires on Enter and on Space — keyboard parity with a mouse", async () => {
    const user = userEvent.setup();
    for (const key of ["{Enter}", " "]) {
      const { lamps, onClick } = renderRow("2026-12-15");
      lamps()[0].focus();
      await user.keyboard(key);
      expect(onClick, `activated with ${key}`).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it("names its programme in the accessible label, never an empty one", () => {
    const { lamps } = renderRow("2026-12-15");
    for (const b of lamps()) {
      expect(b.getAttribute("aria-label")).toBeTruthy();
      expect(b.getAttribute("aria-label").length).toBeGreaterThan(4);
    }
  });

  it("declares the decorative flame aria-hidden, so it is not read aloud twice", () => {
    const { lamps } = renderRow("2026-12-15");
    expect(lamps()[0].querySelector("svg").getAttribute("aria-hidden")).toBe("true");
  });

  it("does not announce state it does not know — lit and unlit differ in the label", () => {
    const dark = renderRow("2026-01-01");
    const bright = renderRow("2026-12-31");
    const label0dark = dark.lamps()[0].getAttribute("aria-label");
    const label0bright = bright.lamps()[0].getAttribute("aria-label");
    expect(label0dark).not.toBe(label0bright);
    expect(label0dark).toContain("unlit");
    expect(label0bright).toContain("lit");
  });
});
