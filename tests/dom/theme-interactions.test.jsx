import { describe, expect, it, vi } from "vitest";
import { useRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Header from "../../src/components/Header.jsx";
import { translations } from "../../src/data/content.js";

/**
 * Round 81 P0 — the theme toggle, clicked.
 *
 * Until now the theme was covered from three directions that never met:
 * index.html's pre-paint boot script executed in a vm (round 80), the stored
 * value arriving with a server render (round 80), and source pins on the CSS.
 * Nothing had ever pressed the button. This file presses it, against the real
 * `Header.jsx` — no reimplementation, no test-only theme logic.
 *
 * What is asserted is what a visitor can observe: the attribute on <html> that
 * every themed colour reads, the accessible name of the button (which must
 * describe the NEXT action, not the current state), the persisted pin, and the
 * `<meta name="theme-color">` that colours the browser chrome and the iOS
 * home-screen title bar.
 *
 * The head fixture carrying that meta tag is installed by ../setup.js; without
 * it the toggle's `if (meta)` branch would be skipped and the assertion below
 * would be testing nothing.
 */

const t = translations.en;

function Harness(props = {}) {
  // Header attaches slotRef/progressRef with the `ref` attribute, so they must
  // be real ref objects — a plain { current: null } would never be filled in.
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

/**
 * Capture the media-query list `Header` actually registers its OS-theme
 * listener on, so a system change can be delivered the way a browser delivers
 * it. happy-dom returns a FRESH MediaQueryList per `matchMedia()` call, so the
 * object has to be taken from inside the spy — probing a list obtained
 * separately would listen on an object the component never sees. The real
 * matchMedia still builds the list; only registration is observed.
 */
function watchSystemTheme(query = "(prefers-color-scheme: light)") {
  const lists = [];
  let fires = 0;
  const real = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((q) => {
    const mql = real(q);
    if (q === query) {
      mql.addEventListener("change", () => {
        fires += 1;
      });
      lists.push(mql);
    }
    return mql;
  });
  return {
    /** Deliver a system change to every list the component subscribed to. */
    fire() {
      lists.forEach((mql) => mql.dispatchEvent(new Event("change")));
    },
    /** How many of those deliveries reached a component listener. */
    delivered: () => fires,
    subscribed: () => lists.length,
    matches: () => lists[0]?.matches ?? null,
  };
}

describe("round 81 — the theme toggle responds to being clicked", () => {
  it("reads the theme the document already carries, and offers the other one", () => {
    document.documentElement.setAttribute("data-theme", "light");
    render(<Harness />);
    // The name promises the next action; it does not describe the present.
    expect(screen.getByRole("button", { name: t.themeToDark })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t.themeToLight })).toBeNull();
  });

  it("defaults to dark when the document carries no theme at all", () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: t.themeToLight })).toBeInTheDocument();
  });

  it("flips the document, the button's name, the stored pin and the browser chrome colour in one click", async () => {
    const user = userEvent.setup();
    document.documentElement.setAttribute("data-theme", "dark");
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: t.themeToLight }));

    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    // The name must now describe the opposite action — a toggle that stops
    // offering the way back is the bug this line catches.
    expect(screen.getByRole("button", { name: t.themeToDark })).toBeInTheDocument();
    // Written raw, not JSON-encoded: index.html's boot script compares the
    // stored string against "light"/"dark" directly, so the two ends agree.
    expect(window.localStorage.getItem("omkar_theme")).toBe("light");
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      "#FAF7F2",
    );
  });

  it("clicks back the other way, and the chrome colour follows down", async () => {
    const user = userEvent.setup();
    document.documentElement.setAttribute("data-theme", "light");
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: t.themeToDark }));

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(window.localStorage.getItem("omkar_theme")).toBe("dark");
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      "#170B10",
    );
    expect(screen.getByRole("button", { name: t.themeToLight })).toBeInTheDocument();
  });

  it("a later visit opens on the pinned theme", () => {
    // The stored pin and the attribute index.html's boot script would have set
    // are the same answer; this is the component's half of that handshake.
    window.localStorage.setItem("omkar_theme", "light");
    document.documentElement.setAttribute("data-theme", "light");
    render(<Harness />);

    expect(screen.getByRole("button", { name: t.themeToDark })).toBeInTheDocument();
  });

  it("keeps working when storage refuses the write — the choice becomes session-only", async () => {
    const user = userEvent.setup();
    document.documentElement.setAttribute("data-theme", "dark");
    const setItem = vi.fn(() => {
      throw new Error("QuotaExceededError");
    });
    // stubGlobal, not defineProperty: the shared teardown unwinds stubs, so a
    // private-mode fixture cannot leak into the next test.
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem,
      removeItem: vi.fn(),
      clear: vi.fn(),
    });

    render(<Harness />);
    await user.click(screen.getByRole("button", { name: t.themeToLight }));

    // Private mode must cost the visitor nothing visible: the theme still
    // changes, the button still offers the way back, and the throw is caught.
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(screen.getByRole("button", { name: t.themeToDark })).toBeInTheDocument();
    expect(setItem).toHaveBeenCalledWith("omkar_theme", "light");
  });

  it("follows an OS theme change while nothing is pinned", () => {
    const system = watchSystemTheme();
    document.documentElement.setAttribute("data-theme", "dark");
    render(<Harness />);
    expect(system.subscribed()).toBe(1);

    system.fire();

    // The listener must actually have been reached — without this the test
    // would pass on a component that never subscribed. The value it reads is
    // happy-dom's own resolution of the query, which is asserted below so the
    // expectation cannot drift silently.
    expect(system.delivered()).toBe(1);
    expect(system.matches()).toBe(true);
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  });

  it("stops following the OS the moment a choice is pinned", async () => {
    const user = userEvent.setup();
    const system = watchSystemTheme();
    document.documentElement.setAttribute("data-theme", "dark");
    render(<Harness />);

    await user.click(screen.getByRole("button", { name: t.themeToLight }));
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(window.localStorage.getItem("omkar_theme")).toBe("light");

    // Now take the document somewhere the pin is not, and let the OS speak.
    document.documentElement.setAttribute("data-theme", "dark");
    system.fire();

    // The listener ran (so this is not a vacuous pass) and changed nothing:
    // a pinned choice belongs to the visitor, not to the operating system.
    expect(system.delivered()).toBe(1);
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });
});
