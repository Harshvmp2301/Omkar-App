import { describe, expect, it, vi } from "vitest";
import { useRef, useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Header from "../../src/components/Header.jsx";
import NotifyPanel from "../../src/components/NotifyPanel.jsx";
import { translations } from "../../src/data/content.js";

/**
 * Round 81 P1 — the bell and its panel: the one and only door to
 * notifications (round 34), and a real `aria-modal` dialog.
 *
 * SAFETY, established by measurement rather than assumed: in this environment
 * `"serviceWorker" in navigator`, `"PushManager" in window` and
 * `"Notification" in window` are all false, so `pushSupported()` is false and
 * `isInstalled()` is false. `readDevice()` therefore resolves to
 * `{ supported: false, permission: "", endpoint: "" }`, which puts the panel on
 * its unsupported branch. The Enable button is never rendered — no permission
 * prompt can be triggered and no push subscription can be created by anything
 * in this file. That is asserted below rather than trusted.
 *
 * The pairing mirrors production: App renders Header and NotifyPanel as
 * siblings and owns `bellOpen`, so the harness here owns it too.
 */

const t = translations.en;

function Harness({ bellOpen: initial = false, onBell: onBellProp } = {}) {
  const slotRef = useRef(null);
  const progressRef = useRef(null);
  const [bellOpen, setBellOpen] = useState(initial);
  const onBell = onBellProp || (() => setBellOpen((v) => !v));
  return (
    <>
      <Header
        t={t}
        lang="en"
        tab="hub"
        slotRef={slotRef}
        progressRef={progressRef}
        onTab={vi.fn()}
        onToggleLang={vi.fn()}
        bellOpen={bellOpen}
        onBell={onBell}
      />
      <NotifyPanel t={t} open={bellOpen} onClose={() => setBellOpen(false)} />
    </>
  );
}

const bell = () => screen.getByRole("button", { name: t.alertsTitle });
const dialog = () => screen.getByRole("dialog");

describe("round 81 — the bell opens a dialog and gives focus back", () => {
  it("is closed on arrival, and the bell says so", async () => {
    render(<Harness />);

    expect(bell()).toHaveAttribute("aria-expanded", "false");
    expect(bell()).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens on a click, as a modal dialog labelled by its own title", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(bell());

    expect(dialog()).toBeInTheDocument();
    expect(dialog()).toHaveAttribute("aria-modal", "true");
    expect(dialog()).toHaveAttribute("aria-labelledby", "notify-title");
    expect(screen.getByRole("heading", { name: t.alertsTitle })).toBeInTheDocument();
    expect(bell()).toHaveAttribute("aria-expanded", "true");
    // The trap owns focus from the moment the dialog exists.
    expect(dialog()).toContainElement(document.activeElement);
  });

  it("tells a browser without push the truth, and offers no button to press", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(bell());

    // This environment has no serviceWorker, no PushManager and no
    // Notification, so `supported` is false and the panel takes its
    // UNSUPPORTED branch: the plain line, not the iOS install hint (that one
    // needs a browser that could support push but has not installed the app).
    expect(await screen.findByText(t.alertsUnsupported)).toBeInTheDocument();
    expect(screen.queryByText(t.alertsInstallHint)).toBeNull();
    // No Enable, no Disable: this branch cannot reach
    // Notification.requestPermission() or a push subscription, so these three
    // lines are also the safety proof for the whole file.
    expect(screen.queryByText(t.alertsEnable)).toBeNull();
    expect(screen.queryByText(t.alertsDisable)).toBeNull();
    expect(screen.queryByText(t.alertsStatusOn)).toBeNull();
  });

  it("Escape closes it and returns focus to the bell", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(bell());
    expect(dialog()).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bell()).toHaveAttribute("aria-expanded", "false");
    expect(bell()).toHaveFocus();
  });

  it("the close button closes it", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(bell());

    await user.click(screen.getByRole("button", { name: t.closeNotify }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bell()).toHaveFocus();
  });

  it("a press on the scrim closes it", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(bell());
    const scrim = dialog().parentElement;

    // pointerdown is not what the scrim listens for — it is a click handler on
    // the scrim itself, so this dispatches the real event at the real target.
    fireEvent.click(scrim);

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a press inside the panel does NOT close it", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(bell());

    // stopPropagation on the panel is the whole point: a visitor who clicks
    // the text to select it must not lose the dialog.
    fireEvent.click(screen.getByRole("heading", { name: t.alertsTitle }));

    expect(dialog()).toBeInTheDocument();
  });

  it("a second click on the bell closes what the first opened", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(bell());
    expect(dialog()).toBeInTheDocument();

    await user.click(bell());

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bell()).toHaveAttribute("aria-expanded", "false");
  });
});
