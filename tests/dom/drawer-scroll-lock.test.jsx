import { describe, it, expect, vi } from "vitest";
import { useRef } from "react";
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Header from "../../src/components/Header.jsx";
import { translations } from "../../src/data/content.js";

/* Charter B (B7) — the open drawer must hold the page still WITHOUT costing the
   visitor their pinch-zoom.

   Round 82 locked the gesture in CSS with `html.drawer-open { touch-action:
   none }`. That worked, and it also removed every other touch gesture on the
   document: while the menu was open the page could not be zoomed at all. B7
   moves the lock into Header.jsx as a non-passive `touchmove` listener that
   exempts multi-touch, and deletes the CSS rule.

   WHAT THESE TESTS CAN AND CANNOT PROVE, stated up front because it is the
   single most important caveat in this batch. happy-dom dispatches DOM events;
   it has no gesture pipeline, no viewport panning, no compositor and no pinch.
   So nothing here observes a page being held still, and nothing here observes a
   zoom succeeding. What is proven is the contract the browser is given: the
   listener exists, it is registered NON-PASSIVELY (a passive listener's
   preventDefault is silently ignored, which would leave a lock that passes
   every test and does nothing on a phone), it prevents a single-finger move
   that began outside the drawer, it does not prevent a two-finger move or one
   that began inside the drawer, and it is removed when the drawer closes.

   Whether iOS Safari consequently holds the page still AND still zooms is a
   PHYSICAL-DEVICE question. It is listed as outstanding verification and is
   not claimed anywhere in this batch.

   The drawer's focus trapping, Escape, tap-outside and breakpoint behaviour are
   covered in depth by tests/dom/navigation-interactions.test.jsx; the checks
   here are the narrow regressions this change could plausibly have caused. */

const t = translations.en;

function Harness(props = {}) {
  const slotRef = useRef(null);
  const progressRef = useRef(null);
  return (
    <Header
      t={t}
      lang="en"
      tab="hub"
      bellOpen={false}
      slotRef={slotRef}
      progressRef={progressRef}
      onTab={vi.fn()}
      onToggleLang={vi.fn()}
      onBell={vi.fn()}
      {...props}
    />
  );
}

const drawer = () => screen.getByRole("navigation", { name: t.appName });
const menuButton = () => screen.getByRole("button", { name: t.openMenu });

const openDrawer = async (user) => {
  await user.click(menuButton());
  return within(drawer());
};

/**
 * Dispatch a touchmove from `target` with `fingers` touches and report whether
 * the worker called preventDefault on it.
 *
 * `touches` is defined rather than constructed because happy-dom ships no
 * TouchEvent and no Touch constructor; the listener only ever reads
 * `event.touches.length`, so a plain array of placeholders is the same input as
 * far as the code under test is concerned. `cancelable: true` matters — on a
 * non-cancelable event preventDefault is a no-op and `defaultPrevented` would
 * stay false, turning every assertion below into a pass that means nothing.
 */
function touchMove(target, fingers = 1) {
  const event = new Event("touchmove", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "touches", {
    value: Array.from({ length: fingers }, () => ({})),
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

/** The options object the touchmove listener was registered with. */
function touchmoveRegistration(spy) {
  return spy.mock.calls.find((call) => call[0] === "touchmove");
}

describe("charter B (B7) — the lock is registered, and registered non-passively", () => {
  it("does not exist before the drawer is opened", () => {
    const add = vi.spyOn(document, "addEventListener");
    render(<Harness />);

    expect(touchmoveRegistration(add)).toBeUndefined();
    // A swipe on the page with the menu shut is the visitor's own business.
    expect(touchMove(document.body)).toBe(false);
  });

  it("is added with passive: false when the drawer opens", async () => {
    const add = vi.spyOn(document, "addEventListener");
    const user = userEvent.setup();
    render(<Harness />);
    await openDrawer(user);

    const call = touchmoveRegistration(add);
    expect(call, "no touchmove listener was registered").toBeTruthy();
    expect(call[2]).toMatchObject({ passive: false });
  });

  it("is removed again when the drawer closes", async () => {
    const remove = vi.spyOn(document, "removeEventListener");
    const user = userEvent.setup();
    render(<Harness />);
    await openDrawer(user);
    expect(touchMove(document.body)).toBe(true);

    await user.keyboard("{Escape}");

    expect(remove.mock.calls.some((call) => call[0] === "touchmove")).toBe(true);
    expect(screen.queryByRole("navigation", { name: t.appName })).toBeNull();
    expect(document.documentElement).not.toHaveClass("drawer-open");
    // The page belongs to the visitor again.
    expect(touchMove(document.body)).toBe(false);
  });
});

describe("charter B (B7) — what the lock prevents, and what it deliberately does not", () => {
  it("prevents a single-finger drag that began on the page behind the drawer", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openDrawer(user);

    expect(touchMove(document.body)).toBe(true);
    expect(touchMove(document.documentElement)).toBe(true);
  });

  it("NEVER prevents a two-finger gesture — that is the pinch", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openDrawer(user);

    // The whole batch in one assertion: the same drag that is blocked with one
    // finger is allowed through with two, because two fingers is a zoom and not
    // a scroll.
    expect(touchMove(document.body, 2)).toBe(false);
    expect(touchMove(document.body, 3)).toBe(false);
  });

  it("does not prevent a drag that began inside the drawer", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const inDrawer = await openDrawer(user);

    // A viewport too short for five rows still has to scroll the menu.
    expect(touchMove(drawer())).toBe(false);
    const firstTab = inDrawer.getByRole("button", { name: t.contentHub });
    expect(touchMove(firstTab)).toBe(false);
    // …while the identical gesture one element up, outside the drawer, is held.
    expect(touchMove(document.body)).toBe(true);
  });

  it("stands down entirely while the bell panel owns the screen", async () => {
    const add = vi.spyOn(document, "addEventListener");
    const user = userEvent.setup();
    // Both overlays can be open at once: the bell lives in this header and stays
    // visible above the drawer. A lock scoped to the drawer would make the bell
    // panel unscrollable, so it is not applied at all.
    render(<Harness bellOpen />);
    await openDrawer(user);

    expect(touchmoveRegistration(add)).toBeUndefined();
    expect(touchMove(document.body)).toBe(false);
    expect(document.documentElement).toHaveClass("drawer-open");
  });
});

describe("charter B (B7) — the drawer's own behaviour is unchanged", () => {
  it("still closes on Escape and gives focus back to the menu button", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openDrawer(user);
    // While the drawer is open the button's accessible name is "Close menu", so
    // it cannot be queried by its shut-name here — and the focus trap has moved
    // focus inside the drawer, which is the state worth asserting.
    expect(drawer()).toContainElement(document.activeElement);

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("navigation", { name: t.appName })).toBeNull();
    expect(menuButton()).toHaveFocus();
  });

  it("still closes on a tap outside, and takes the lock with it", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openDrawer(user);

    // pointerdown is the event the implementation listens for; a click here
    // would be a test that passes without exercising the code. It goes through
    // RTL's fireEvent rather than a raw dispatchEvent, because fireEvent wraps
    // the dispatch in act() — a raw dispatch leaves React's state update
    // unflushed and the assertion then runs against the still-open drawer.
    // Found by running it, not by reading it.
    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole("navigation", { name: t.appName })).toBeNull();
    expect(document.documentElement).not.toHaveClass("drawer-open");
    expect(touchMove(document.body)).toBe(false);
  });

  it("still puts the scroll offset back, and only when it was lost", async () => {
    // B7 changed the LOCK, not the restoration. Both lines round 82 wrote are
    // still the mechanism, and they now run in a world where scrollY is never
    // forced to zero by a fixed body — which is one of the reasons the fixed
    // body approach was rejected.
    const user = userEvent.setup();
    const scrollTo = vi
      .spyOn(window, "scrollTo")
      .mockImplementation(() => {});
    Object.defineProperty(window, "scrollY", { value: 400, configurable: true });

    render(<Harness />);
    await openDrawer(user);
    await user.keyboard("{Escape}");

    // happy-dom does not clamp the offset, so the guard sees it as never lost
    // and correctly does nothing. Asserting the no-op is the point: a lock that
    // moves the page would show up here as a scroll nobody asked for.
    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });
});
