import { describe, expect, it, vi } from "vitest";
import { useRef } from "react";
import { render, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Header from "../../src/components/Header.jsx";
import useFocusTrap from "../../src/hooks/useFocusTrap.js";
import { translations } from "../../src/data/content.js";

/**
 * Round 81 P0 — the mobile navigation drawer, and the focus trap behind it.
 *
 * `useFocusTrap.js` is the site's entire keyboard-accessibility story: one
 * implementation, used twice (this drawer and the gallery lightbox). Until now
 * it had no behavioural coverage at all, because a focus trap is nothing
 * without `document.activeElement`.
 *
 * Scope, stated honestly: happy-dom maintains focus and `activeElement` and it
 * gives every element a non-null `offsetParent`, which is what the trap's
 * visibility filter needs. It has NO layout engine and NO CSS cascade, so
 * `display: none`, `visibility: hidden` and zero-size ancestors are invisible
 * to it. Nothing here proves focus behaviour in Chrome or Safari — the drawer
 * is `display: none` above 768px in the real stylesheet, and only a real
 * browser can tell you whether a trapped element is genuinely reachable.
 *
 * Two rules this file follows: every drawer query is scoped with `within()`,
 * because the desktop tab bar renders the same four accessible names; and the
 * outside-close test dispatches `pointerdown` directly, because that is the
 * event the implementation actually listens for — a `click` here would be a
 * test that passes without exercising the code.
 */

const t = translations.en;
const TAB_LABELS = [t.contentHub, t.events, t.galleryTab, t.aboutTab];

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

/** The drawer, by its own accessible name — never by class. */
const drawer = () => screen.getByRole("navigation", { name: t.appName });
const menuButton = () => screen.getByRole("button", { name: t.openMenu });
const openDrawer = async (user) => {
  await user.click(menuButton());
  return within(drawer());
};

describe("round 81 — the drawer opens, traps focus, and gives it back", () => {
  it("is closed on arrival, and says so", () => {
    render(<Harness />);
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    expect(menuButton()).toHaveAttribute("aria-controls", "nav-drawer");
    expect(screen.queryByRole("navigation", { name: t.appName })).toBeNull();
    expect(document.documentElement).not.toHaveClass("drawer-open");
  });

  it("opens on a click of the menu button, and announces itself", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(menuButton());

    expect(drawer()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.closeMenu })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    // The class on <html> is what the stylesheet uses to hide the mark and lock
    // the page behind the drawer (round 51 replaced :has() with it).
    expect(document.documentElement).toHaveClass("drawer-open");
    // All four tabs are inside it, in order.
    TAB_LABELS.forEach((label) => {
      expect(within(drawer()).getByRole("button", { name: label })).toBeInTheDocument();
    });
  });

  it("moves focus into the drawer the moment it opens", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const inDrawer = await openDrawer(user);

    expect(inDrawer.getByRole("button", { name: t.contentHub })).toHaveFocus();
  });

  it("Tab walks the drawer forward, and wraps from the last tab to the first", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const inDrawer = await openDrawer(user);

    await user.tab();
    expect(inDrawer.getByRole("button", { name: t.events })).toHaveFocus();
    await user.tab();
    expect(inDrawer.getByRole("button", { name: t.galleryTab })).toHaveFocus();
    await user.tab();
    expect(inDrawer.getByRole("button", { name: t.aboutTab })).toHaveFocus();
    // The trap's job: the next Tab must not escape into the page behind.
    await user.tab();
    expect(inDrawer.getByRole("button", { name: t.contentHub })).toHaveFocus();
  });

  it("Shift+Tab walks backwards, and wraps from the first tab to the last", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const inDrawer = await openDrawer(user);

    await user.tab({ shift: true });
    expect(inDrawer.getByRole("button", { name: t.aboutTab })).toHaveFocus();
    await user.tab({ shift: true });
    expect(inDrawer.getByRole("button", { name: t.galleryTab })).toHaveFocus();
  });

  it("Escape closes it, cleans up after itself, and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openDrawer(user);
    expect(document.activeElement).not.toBe(document.body);

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("navigation", { name: t.appName })).toBeNull();
    expect(document.documentElement).not.toHaveClass("drawer-open");
    expect(screen.getByRole("button", { name: t.openMenu })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    // A screen-reader user must land back where they started, not on <body>.
    expect(menuButton()).toHaveFocus();
  });

  it("choosing a tab navigates and closes the drawer in the same act", async () => {
    const user = userEvent.setup();
    const onTab = vi.fn();
    render(<Harness onTab={onTab} />);
    const inDrawer = await openDrawer(user);

    await user.click(inDrawer.getByRole("button", { name: t.events }));

    expect(onTab).toHaveBeenCalledWith("events");
    expect(screen.queryByRole("navigation", { name: t.appName })).toBeNull();
    expect(document.documentElement).not.toHaveClass("drawer-open");
  });

  it("a press outside the drawer closes it", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openDrawer(user);

    // pointerdown, not click: that is the event the implementation binds.
    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole("navigation", { name: t.appName })).toBeNull();
    expect(document.documentElement).not.toHaveClass("drawer-open");
  });

  it("a press inside the drawer leaves it open", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const inDrawer = await openDrawer(user);

    fireEvent.pointerDown(inDrawer.getByRole("button", { name: t.contentHub }));

    expect(drawer()).toBeInTheDocument();
  });

  it("a second click on the menu button closes what the first opened", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(menuButton());
    expect(drawer()).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: t.closeMenu }));

    expect(screen.queryByRole("navigation", { name: t.appName })).toBeNull();
    expect(menuButton()).toHaveFocus();
  });
});

/**
 * The trap's candidate filter, exercised through the REAL hook (not a copy of
 * it) on a fixture with a disabled control in it. The drawer itself cannot
 * answer this question: all four of its tabs are enabled.
 */
function TrapFixture({ onEscape }) {
  const ref = useRef(null);
  useFocusTrap(ref, true, { onEscape });
  return (
    <div ref={ref}>
      <button type="button" disabled>
        cannot focus me
      </button>
      <button type="button">first real stop</button>
      <button type="button">second real stop</button>
    </div>
  );
}

describe("round 81 — the shared focus trap skips what cannot take focus", () => {
  it("passes over a disabled control on the way to the first real stop", () => {
    const onEscape = vi.fn();
    render(<TrapFixture onEscape={onEscape} />);

    expect(screen.getByRole("button", { name: "first real stop" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "cannot focus me" })).not.toHaveFocus();
  });

  it("hands focus back to whatever held it before the trap closed", () => {
    const trigger = document.createElement("button");
    trigger.type = "button";
    document.body.append(trigger);
    trigger.focus();
    expect(trigger).toHaveFocus();

    const { unmount } = render(<TrapFixture onEscape={vi.fn()} />);
    expect(screen.getByRole("button", { name: "first real stop" })).toHaveFocus();

    // Deactivation is the contract's other half: the visitor returns to where
    // they were, which is what makes a dialog survivable by keyboard.
    unmount();
    expect(trigger).toHaveFocus();
  });
});
