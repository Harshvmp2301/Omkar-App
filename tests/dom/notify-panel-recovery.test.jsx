import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NotifyPanel from "../../src/components/NotifyPanel.jsx";
import { translations } from "../../src/data/content.js";
import {
  getPushSubscription,
  pushSupported,
  subscribePush,
  unsubscribePush,
} from "../../src/utils/push.js";
import { savePushSubscription, deletePushSubscription } from "../../src/utils/supabase.js";

/* Charter B (B4) — the bell panel must never lock itself, and must never claim
   a success that did not happen.

   Two findings, both in this one component:

   C-4. `enable()` awaited four operations with no try/catch and cleared
   `busy` only on the fall-through paths. A rejection therefore left the button
   permanently `disabled` with the panel reading "One moment…" for the rest of
   the session — a spinner that says "working" forever, in the component whose
   founding promise (round 34, restated in its own footer comment) is that a
   failure must never be silent again.

   C-5. `disable()` discarded the result of `deletePushSubscription()` and
   cleared the note unconditionally, so a failed database removal was
   indistinguishable from a successful one. "Off" is two facts — this browser
   stopped receiving, and the sender stopped trying — and the panel reported
   one number for both.

   WHY THIS IS A SEPARATE FILE: tests/dom/notification-interactions.test.jsx
   documents, in its header, that in this environment push is unsupported so
   the Enable button NEVER RENDERS — and calls that the safety proof for the
   whole file, because nothing there can trigger a permission prompt or create
   a subscription. Testing the failure paths requires the opposite: a panel
   that believes push works. Mocking that into the existing file would destroy
   the guarantee it exists to make, so the two are kept apart and that file is
   untouched.

   Every push and database call here is a `vi.mock` by name, which is what the
   tier's setup file prescribes for an integration outcome; nothing reaches the
   network, and the blocker in setup.js would fail the test if it did. */

const t = translations.en;
const EP = "https://fcm.googleapis.com/fcm/send/abc123";

vi.mock("../../src/utils/push.js", async (importOriginal) => {
  // `failureDetail` stays the REAL implementation: it is the thing under test
  // as much as the panel is, since it decides what the visitor reads.
  const actual = await importOriginal();
  return {
    ...actual,
    pushSupported: vi.fn(() => true),
    isInstalled: vi.fn(() => true),
    isIos: vi.fn(() => false),
    pushConfigured: true,
    getPushSubscription: vi.fn(async () => null),
    subscribePush: vi.fn(),
    unsubscribePush: vi.fn(),
  };
});

vi.mock("../../src/utils/supabase.js", () => ({
  savePushSubscription: vi.fn(),
  deletePushSubscription: vi.fn(),
}));

/** A subscription object shaped the way PushManager really returns one. */
const sub = (endpoint = EP) => ({
  endpoint,
  toJSON: () => ({ endpoint, keys: { p256dh: "Bp256", auth: "auth-secret" } }),
});

/** An error shaped the way a browser really throws one. */
function domError(name, message) {
  const err = new Error(message);
  err.name = name;
  return err;
}

/* `device` starts as null and the panel renders NOTHING in that state, so a
   test that queries straight after render finds an empty dialog. Waiting for
   the button is therefore not ceremony — it is also the assertion, because a
   panel that never reaches a button is exactly the blank-dialog failure this
   batch guards against. */
const panel = async (button = t.alertsEnable) => {
  const view = render(<NotifyPanel t={t} open onClose={vi.fn()} />);
  await screen.findByRole("button", { name: button });
  return view;
};
const enableBtn = () => screen.getByRole("button", { name: t.alertsEnable });
const disableBtn = () => screen.getByRole("button", { name: t.alertsDisable });
const note = () => screen.getByRole("status");

beforeEach(() => {
  // mockReset then mockImplementation, never mockImplementationOnce: a `once`
  // leaks into the next test and produces a failure that points at the wrong
  // file. setup.js deliberately does not resetAllMocks, so this is per-file.
  for (const m of [
    pushSupported,
    getPushSubscription,
    subscribePush,
    unsubscribePush,
    savePushSubscription,
    deletePushSubscription,
  ]) {
    vi.mocked(m).mockReset();
  }
  vi.mocked(getPushSubscription).mockImplementation(async () => null);
  vi.mocked(pushSupported).mockImplementation(() => true);
});

describe("charter B (B4) — enable: the button always comes back", () => {
  it("still enables cleanly, with no note and the bell told to re-read", async () => {
    vi.mocked(subscribePush).mockImplementation(async () => ({ ok: true, subscription: sub() }));
    vi.mocked(savePushSubscription).mockImplementation(async () => ({ ok: true }));
    const changed = vi.fn();
    window.addEventListener("omkar:pushchange", changed);

    await panel();
    await userEvent.click(enableBtn());

    await waitFor(() => expect(savePushSubscription).toHaveBeenCalledTimes(1));
    // The subscription is passed on exactly as before.
    expect(savePushSubscription).toHaveBeenCalledWith({
      endpoint: EP,
      p256dh: "Bp256",
      auth: "auth-secret",
    });
    expect(screen.queryByRole("status")).toBeNull(); // success needs no sentence
    expect(screen.queryByText(t.alertsBusy)).toBeNull();
    expect(enableBtn()).toBeEnabled();
    expect(changed).toHaveBeenCalledTimes(1);
    window.removeEventListener("omkar:pushchange", changed);
  });

  it("still carries the database's own words when storing the device fails", async () => {
    vi.mocked(subscribePush).mockImplementation(async () => ({ ok: true, subscription: sub() }));
    vi.mocked(savePushSubscription).mockImplementation(async () => ({
      ok: false,
      reason: "http-403",
      detail: "invalid VAPID key",
    }));

    await panel();
    await userEvent.click(enableBtn());

    await waitFor(() => expect(note()).toHaveTextContent(t.alertsStoreFail));
    expect(note()).toHaveTextContent("http-403");
    expect(note()).toHaveTextContent("invalid VAPID key");
    expect(enableBtn()).toBeEnabled();
  });

  it("RELEASES the button when subscribePush rejects — the C-4 defect", async () => {
    vi.mocked(subscribePush).mockImplementation(async () => {
      throw domError("AbortError", "the worker never registered");
    });

    await panel();
    await userEvent.click(enableBtn());

    await waitFor(() => expect(note()).toHaveTextContent(t.alertsEnableFail));
    expect(note()).toHaveTextContent("AbortError");
    expect(note()).toHaveTextContent("the worker never registered");
    // Both halves of the defect: the busy line is gone AND the button works.
    expect(screen.queryByText(t.alertsBusy)).toBeNull();
    expect(enableBtn()).toBeEnabled();
  });

  it("releases the button when the permission prompt itself rejects", async () => {
    vi.stubGlobal("Notification", {
      permission: "default",
      requestPermission: vi.fn(async () => {
        throw domError("NotAllowedError", "prompt blocked");
      }),
    });
    vi.mocked(subscribePush).mockImplementation(async () => ({ ok: true, subscription: sub() }));

    await panel();
    await userEvent.click(enableBtn());

    await waitFor(() => expect(note()).toHaveTextContent(t.alertsEnableFail));
    // The prompt threw before subscribePush was reached, so nothing downstream
    // ran — and the panel still recovered.
    expect(subscribePush).not.toHaveBeenCalled();
    expect(enableBtn()).toBeEnabled();
  });

  it("releases the button when the database call rejects outright", async () => {
    vi.mocked(subscribePush).mockImplementation(async () => ({ ok: true, subscription: sub() }));
    vi.mocked(savePushSubscription).mockImplementation(async () => {
      throw new Error("fetch failed");
    });

    await panel();
    await userEvent.click(enableBtn());

    await waitFor(() => expect(note()).toHaveTextContent(t.alertsEnableFail));
    expect(enableBtn()).toBeEnabled();
  });

  it("lets the visitor try again, and the second attempt can succeed", async () => {
    vi.mocked(subscribePush).mockImplementation(async () => {
      throw new Error("first attempt");
    });
    await panel();
    await userEvent.click(enableBtn());
    await waitFor(() => expect(note()).toHaveTextContent(t.alertsEnableFail));

    // The point of releasing `busy` in a finally: the panel is usable again.
    vi.mocked(subscribePush).mockImplementation(async () => ({ ok: true, subscription: sub() }));
    vi.mocked(savePushSubscription).mockImplementation(async () => ({ ok: true }));
    await userEvent.click(enableBtn());

    await waitFor(() => expect(subscribePush).toHaveBeenCalledTimes(2));
    expect(savePushSubscription).toHaveBeenCalledTimes(1);
    expect(enableBtn()).toBeEnabled();
  });

  it("maps each reason to the sentence that fits it", async () => {
    const cases = [
      [{ ok: false, error: "permission-denied" }, t.permissionDenied],
      [{ ok: false, error: "unsupported" }, t.alertsUnsupported],
      [{ ok: false, error: "not-configured" }, t.alertsUnsupported],
    ];
    for (const [res, expected] of cases) {
      vi.mocked(subscribePush).mockImplementation(async () => res);
      const { unmount } = await panel();
      await userEvent.click(enableBtn());
      await waitFor(() => expect(note()).toHaveTextContent(expected));
      expect(enableBtn()).toBeEnabled();
      unmount();
    }
  });

  it("shows the busy line while the work is genuinely in flight, then clears it", async () => {
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    vi.mocked(subscribePush).mockReturnValue(gate);
    vi.mocked(savePushSubscription).mockImplementation(async () => ({ ok: true }));

    await panel();
    await userEvent.click(enableBtn());

    // While it works, the panel says so and refuses a second click. This is the
    // state that used to become permanent.
    expect(screen.getByText(t.alertsBusy)).toBeInTheDocument();
    expect(enableBtn()).toBeDisabled();

    release({ ok: true, subscription: sub() });
    await waitFor(() => expect(screen.queryByText(t.alertsBusy)).toBeNull());
    expect(enableBtn()).toBeEnabled();
  });

  it("does not blank the panel when reading the device fails", async () => {
    vi.mocked(getPushSubscription).mockImplementation(async () => {
      throw new Error("no worker");
    });

    await panel();

    // `device === null` renders NOTHING, so a failed read that reached the
    // state would leave the visitor staring at an empty dialog with no button
    // and no way to retry. readDevice catches internally, and the panel keeps
    // the previous snapshot rather than replacing it with null.
    expect(await screen.findByRole("button", { name: t.alertsEnable })).toBeInTheDocument();
  });
});

describe("charter B (B4) — disable: the two halves of \"off\" are reported apart", () => {
  beforeEach(() => {
    vi.mocked(getPushSubscription).mockImplementation(async () => sub());
  });

  it("still disables cleanly when both halves succeed", async () => {
    vi.mocked(unsubscribePush).mockImplementation(async () => ({ ok: true, error: null, endpoint: EP }));
    vi.mocked(deletePushSubscription).mockImplementation(async () => ({ ok: true }));

    await panel(t.alertsDisable);
    await userEvent.click(disableBtn());

    await waitFor(() => expect(deletePushSubscription).toHaveBeenCalledWith(EP));
    expect(screen.queryByRole("status")).toBeNull(); // the button flipping back is the sentence
    expect(disableBtn()).toBeEnabled();
  });

  it("does NOT report success when the database removal failed — the C-5 defect", async () => {
    vi.mocked(unsubscribePush).mockImplementation(async () => ({ ok: true, error: null, endpoint: EP }));
    vi.mocked(deletePushSubscription).mockImplementation(async () => ({
      ok: false,
      reason: "http-403",
      detail: "row already gone",
    }));

    await panel(t.alertsDisable);
    await userEvent.click(disableBtn());

    await waitFor(() => expect(note()).toHaveTextContent(t.alertsRemoveFail));
    expect(note()).toHaveTextContent("http-403");
    // The browser's half DID work, so the note must not claim otherwise.
    expect(note()).not.toHaveTextContent(t.alertsDisableFail);
    expect(disableBtn()).toBeEnabled();
  });

  it("reports the browser's half when the local unsubscribe failed", async () => {
    vi.mocked(unsubscribePush).mockImplementation(async () => ({
      ok: false,
      error: "unsubscribe-failed",
      detail: "InvalidStateError: already gone",
    }));
    vi.mocked(deletePushSubscription).mockImplementation(async () => ({ ok: true }));

    await panel(t.alertsDisable);
    await userEvent.click(disableBtn());

    await waitFor(() => expect(note()).toHaveTextContent(t.alertsDisableFail));
    expect(note()).toHaveTextContent("InvalidStateError");
    // Not the removal sentence: the row was deleted successfully.
    expect(note()).not.toHaveTextContent(t.alertsRemoveFail);
    expect(disableBtn()).toBeEnabled();
  });

  it("still attempts the database removal when the browser's half failed", async () => {
    vi.mocked(unsubscribePush).mockImplementation(async () => ({
      ok: false,
      error: "unsubscribe-failed",
      detail: "InvalidStateError",
    }));
    vi.mocked(deletePushSubscription).mockImplementation(async () => ({ ok: true }));

    await panel(t.alertsDisable);
    await userEvent.click(disableBtn());

    // Attempting both is deliberate: a dead endpoint should still come off the
    // sender's list, and the self-healing 404/410 purge is the backstop, not
    // the plan.
    await waitFor(() => expect(deletePushSubscription).toHaveBeenCalledWith(EP));
  });

  it("releases the button when unsubscribePush rejects", async () => {
    vi.mocked(unsubscribePush).mockImplementation(async () => {
      throw domError("InvalidStateError", "no worker");
    });

    await panel(t.alertsDisable);
    await userEvent.click(disableBtn());

    await waitFor(() => expect(note()).toHaveTextContent(t.alertsDisableFail));
    expect(note()).toHaveTextContent("InvalidStateError");
    expect(disableBtn()).toBeEnabled();
    expect(screen.queryByText(t.alertsBusy)).toBeNull();
  });

  it("blames the removal, not the browser, when the delete call throws", async () => {
    vi.mocked(unsubscribePush).mockImplementation(async () => ({ ok: true, error: null, endpoint: EP }));
    vi.mocked(deletePushSubscription).mockImplementation(async () => {
      throw new Error("network gone");
    });

    await panel(t.alertsDisable);
    await userEvent.click(disableBtn());

    await waitFor(() => expect(note()).toHaveTextContent(t.alertsRemoveFail));
    expect(note()).toHaveTextContent("network gone");
    // The browser's half succeeded by then, so saying it failed would misreport
    // which of the two facts broke.
    expect(note()).not.toHaveTextContent(t.alertsDisableFail);
    expect(disableBtn()).toBeEnabled();
  });

  it("lets the visitor try again after a failed disable", async () => {
    vi.mocked(unsubscribePush).mockImplementation(async () => {
      throw new Error("first");
    });
    await panel(t.alertsDisable);
    await userEvent.click(disableBtn());
    await waitFor(() => expect(note()).toHaveTextContent(t.alertsDisableFail));

    vi.mocked(unsubscribePush).mockImplementation(async () => ({ ok: true, error: null, endpoint: EP }));
    vi.mocked(deletePushSubscription).mockImplementation(async () => ({ ok: true }));
    await userEvent.click(disableBtn());

    await waitFor(() => expect(unsubscribePush).toHaveBeenCalledTimes(2));
    expect(disableBtn()).toBeEnabled();
  });
});

describe("charter B (B4) — a failed device read must not blank the panel", () => {
  /* These two cover the `if (snap) setDevice(snap)` guards, and the stub that
     makes them reachable is deliberate: `readDevice()` already catches a
     rejected `getPushSubscription()` internally and always returns an object,
     so the only way it can reject is for `pushSupported()` itself to throw —
     which is what a browser missing `navigator.serviceWorker` entirely would
     do. Stubbing that is the honest way to exercise the guard; inventing a
     null return would have tested a fiction.

     Why the guard matters: `device === null` renders NOTHING inside the panel.
     A visitor who has just clicked Enable, or Disable, would watch the button
     disappear from under them mid-recovery — with no note, no state line and
     nothing left to retry. Keeping the previous snapshot costs one `if`. */
  const throwingRead = () => {
    vi.mocked(pushSupported).mockImplementation(() => {
      throw new Error("navigator.serviceWorker is undefined");
    });
  };

  it("keeps the Enable button when the post-enable re-read throws", async () => {
    vi.mocked(subscribePush).mockImplementation(async () => ({ ok: true, subscription: sub() }));
    vi.mocked(savePushSubscription).mockImplementation(async () => ({ ok: true }));

    await panel();               // first read succeeds, so the button exists
    throwingRead();              // the re-read inside enable() now throws
    await userEvent.click(enableBtn());

    await waitFor(() => expect(savePushSubscription).toHaveBeenCalledTimes(1));
    expect(enableBtn()).toBeInTheDocument();
    expect(enableBtn()).toBeEnabled();
    expect(screen.queryByText(t.alertsBusy)).toBeNull();
    // The subscription WAS saved. A failed re-read is not a failed enable, and
    // reporting one would be the mirror image of the defect this batch exists
    // to remove: the panel must not claim a success that did not happen, nor a
    // failure that did not happen either.
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("keeps the Disable button when the post-disable re-read throws", async () => {
    vi.mocked(getPushSubscription).mockImplementation(async () => sub());
    vi.mocked(unsubscribePush).mockImplementation(async () => ({
      ok: true,
      error: null,
      endpoint: EP,
    }));
    vi.mocked(deletePushSubscription).mockImplementation(async () => ({ ok: true }));

    await panel(t.alertsDisable);
    throwingRead();
    await userEvent.click(disableBtn());

    await waitFor(() => expect(deletePushSubscription).toHaveBeenCalledWith(EP));
    expect(disableBtn()).toBeInTheDocument();
    expect(disableBtn()).toBeEnabled();
    expect(screen.queryByText(t.alertsBusy)).toBeNull();
    // Both halves of "off" succeeded; only the re-read failed, so no note.
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("charter B (B4) — the new sentences exist in both languages", () => {
  it("gives each of the three failures its own string, in English and Kannada", () => {
    for (const loc of [translations.en, translations.kn]) {
      for (const key of ["alertsEnableFail", "alertsDisableFail", "alertsRemoveFail"]) {
        expect(typeof loc[key], key).toBe("string");
        expect(loc[key].trim().length, key).toBeGreaterThan(0);
      }
    }
    // The two disable cases must not collapse into one sentence, or the panel
    // cannot tell the visitor which half of "off" failed.
    expect(translations.en.alertsDisableFail).not.toBe(translations.en.alertsRemoveFail);
    expect(translations.kn.alertsDisableFail).not.toBe(translations.kn.alertsRemoveFail);
  });
});
