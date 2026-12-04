import { describe, expect, it, vi, beforeEach } from "vitest";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../src/App.jsx";
import { translations } from "../../src/data/content.js";

/**
 * Round 82 (S2) — the scroll-reveal, and what happens to content that arrives
 * after the first paint.
 *
 * THE DEFECT. The reveal scan ran once, in a layout effect keyed on the view and
 * the language, so it only ever saw a view's first render. An element carrying
 * `.reveal` that mounted LATER was never observed — and an unobserved `.reveal`
 * keeps `opacity: 0`, which is invisible content, not a missing animation. The
 * trigger is dated, not hypothetical: `NextProgram` returns null until
 * `nextEvent()` finds a date, it is seeded from the curated list whose last
 * entry is 2026-12-18, and the stored events resolve afterwards. From the day
 * after that date the homepage's feature card mounts after the scan has run, and
 * stays invisible until the visitor changes tab or language.
 *
 * HOW THIS IS TESTED, and the limit of it. The IntersectionObserver is replaced
 * with a recorder, because happy-dom's own implementation never invokes its
 * callback — so "an element that enters the viewport becomes visible" CANNOT be
 * tested here, and is not claimed. What is tested is the contract the effect
 * actually owns: which elements it hands to an observer, when, whether it hands
 * a late one over at all, whether it stops watching a revealed one, and whether
 * both observers are disconnected. The MutationObserver is the REAL happy-dom
 * one, and the late element is inserted by a REAL React state change, so the
 * path under test is the same one NextProgram will take.
 *
 * happy-dom has no layout and no cascade: nothing here proves an element is
 * genuinely on screen, and nothing here proves WebKit delivers an intersection
 * callback during a transform animation. That remains a real-browser question.
 */

const en = translations.en;

/** 15 October 2026: the curated list still has a program ahead of it. */
const TODAY = new Date("2026-10-15T09:00:00.000Z");

/**
 * A recorder standing in for IntersectionObserver. It keeps every element handed
 * to it, so a test can ask "was THIS element ever observed?" — the question the
 * defect turned on.
 */
function installObserverSpy() {
  const instances = [];
  class RecorderIO {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.observed = [];
      this.unobserved = [];
      this.disconnects = 0;
      instances.push(this);
    }
    observe(el) { this.observed.push(el); }
    unobserve(el) { this.unobserved.push(el); }
    disconnect() { this.disconnects += 1; }
    takeRecords() { return []; }
  }
  vi.stubGlobal("IntersectionObserver", RecorderIO);
  return instances;
}

/** Report an intersection the way a browser would, to one observer instance. */
const intersect = (io, targets, isIntersecting = true) =>
  io.callback(targets.map((target) => ({ target, isIntersecting })), io);

/* App plus one element that arrives on a click. This is the shape of the real
   defect: the view is already mounted and its scan already run, and then React
   inserts something that carries `.reveal`. Nothing re-runs the effect, because
   neither the view nor the language changed. */
function Scene() {
  const [arrived, setArrived] = useState(false);
  return (
    <>
      <App />
      <button type="button" onClick={() => setArrived(true)}>
        arrive
      </button>
      {arrived ? <div className="reveal">arrived late</div> : null}
    </>
  );
}

const primaryNav = () => screen.getByRole("navigation", { name: "Primary" });
const tabButton = (label) => within(primaryNav()).getByRole("button", { name: label });
const reveals = () => Array.from(document.querySelectorAll(".reveal"));
const late = () => screen.getByText("arrived late");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(TODAY);
});

describe("round 82 (S2) — every .reveal on the view is handed to an observer", () => {
  it("observes them all on the first render, exactly once each", () => {
    const ios = installObserverSpy();
    render(<App />);

    expect(ios).toHaveLength(1);
    const present = reveals();
    // A guard against a vacuous pass: the homepage really does carry reveals.
    expect(present.length).toBeGreaterThan(3);
    expect(ios[0].observed).toHaveLength(present.length);
    expect(new Set(ios[0].observed).size).toBe(present.length);
    present.forEach((el) => expect(ios[0].observed).toContain(el));
    // and with the trigger the design asks for, not a default
    expect(ios[0].options).toEqual({ rootMargin: "0px 0px -6% 0px", threshold: 0.06 });
  });

  it("shows an element that enters, and stops watching it so it cannot replay", () => {
    const ios = installObserverSpy();
    render(<App />);
    const [first] = ios[0].observed;

    intersect(ios[0], [first]);

    expect(first).toHaveClass("in");
    // The unobserve IS the guarantee against a replayed entrance: once a target
    // is out of the observation set, a browser cannot report it again. Driving
    // the callback a second time by hand is not something a browser can do, so
    // asserting it would only test the recorder.
    expect(ios[0].unobserved).toEqual([first]);
    // The other reveals are untouched by one element arriving.
    expect(ios[0].observed.slice(1).some((el) => el.classList.contains("in"))).toBe(false);
  });

  it("leaves an element alone until it actually enters", () => {
    const ios = installObserverSpy();
    render(<App />);
    const [first] = ios[0].observed;

    intersect(ios[0], [first], false);

    expect(first).not.toHaveClass("in");
    expect(ios[0].unobserved).toEqual([]);
  });
});

describe("round 82 (S2) — a .reveal that mounts late is no longer invisible forever", () => {
  it("is picked up by the observer the moment React inserts it", async () => {
    const user = userEvent.setup({ delay: null });
    const ios = installObserverSpy();
    render(<Scene />);

    const before = reveals().length;
    expect(screen.queryByText("arrived late")).toBeNull();

    await user.click(screen.getByRole("button", { name: "arrive" }));

    const arrived = late();
    expect(arrived).toHaveClass("reveal");
    expect(reveals()).toHaveLength(before + 1);
    // THE fix. Without the MutationObserver this element is never observed, and
    // an unobserved .reveal keeps opacity: 0 — invisible content.
    expect(ios[0].observed).toContain(arrived);
    // Still no second observer: one instance covers the whole life of the view.
    expect(ios).toHaveLength(1);

    // and it behaves like any other reveal once it has been picked up
    intersect(ios[0], [arrived]);
    expect(arrived).toHaveClass("in");
  });

  it("does not touch an element that has already been revealed", async () => {
    const ios = installObserverSpy();
    render(<Scene />);
    const observedBefore = ios[0].observed.length;

    // A node that arrives already carrying `.in` — a re-mounted element whose
    // class survived, or markup authored as revealed — must not be re-observed,
    // or its entrance animation would play again for no reason.
    const done = document.createElement("div");
    done.className = "reveal in";
    document.body.append(done);
    await Promise.resolve();

    expect(ios[0].observed).toHaveLength(observedBefore);
    expect(ios[0].observed).not.toContain(done);
  });
});

describe("round 82 (S2) — the observers are cleaned up, and rebuilt per view", () => {
  it("disconnects both when the tree goes away", () => {
    const ios = installObserverSpy();
    const moDisconnects = [];
    const RealMO = window.MutationObserver;
    class RecorderMO extends RealMO {
      disconnect() {
        moDisconnects.push(1);
        return super.disconnect();
      }
    }
    vi.stubGlobal("MutationObserver", RecorderMO);

    const { unmount } = render(<App />);
    unmount();

    expect(ios[0].disconnects).toBe(1);
    expect(moDisconnects).toHaveLength(1);
  });

  it("hands the next view to a fresh observer, and lets the old one go", async () => {
    const user = userEvent.setup({ delay: null });
    const ios = installObserverSpy();
    render(<App />);

    await user.click(tabButton(en.events));

    expect(ios).toHaveLength(2);
    expect(ios[0].disconnects).toBe(1);
    // The events view carries its own reveals, and they are the new observer's.
    expect(ios[1].observed.length).toBeGreaterThan(0);
    // Every reveal now on screen belongs to the new observer, and to no other.
    reveals().forEach((el) => {
      expect(ios[1].observed).toContain(el);
      expect(ios[0].observed).not.toContain(el);
    });
  });
});

describe("round 82 (S2) — where there is no animation to protect, nothing is hidden", () => {
  it("reduced motion shows everything at once and watches for nothing", () => {
    const ios = installObserverSpy();
    const realMatchMedia = window.matchMedia.bind(window);
    vi.stubGlobal("matchMedia", (query) =>
      String(query).includes("prefers-reduced-motion")
        ? { matches: true, addEventListener() {}, removeEventListener() {} }
        : realMatchMedia(query),
    );

    render(<App />);

    // The stylesheet force-shows .reveal under this preference, so the effect
    // takes its early exit: no observer is constructed at all, and nothing is
    // left running to clean up.
    expect(ios).toHaveLength(0);
    expect(reveals().length).toBeGreaterThan(3);
    reveals().forEach((el) => expect(el).toHaveClass("in"));
  });

  it("with no IntersectionObserver at all, everything shows — including what arrives later", async () => {
    const user = userEvent.setup({ delay: null });
    const original = window.IntersectionObserver;
    delete window.IntersectionObserver;
    try {
      render(<Scene />);
      expect(reveals().length).toBeGreaterThan(3);
      reveals().forEach((el) => expect(el).toHaveClass("in"));

      // The stylesheet only force-shows .reveal under reduced motion, so an
      // engine with no observer has to be told about late elements too — this
      // is the branch that would otherwise strand them.
      await user.click(screen.getByRole("button", { name: "arrive" }));
      await Promise.resolve();
      expect(late()).toHaveClass("in");
    } finally {
      window.IntersectionObserver = original;
    }
  });
});
