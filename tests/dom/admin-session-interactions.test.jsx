import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import useAdminSession from "../../src/admin/useAdminSession.js";
import { getSupabase, checkAdmin } from "../../src/admin/client.js";

/**
 * Round 83 — the dashboard's auth subscription is closed when the dashboard is.
 *
 * `useAdminSession` opened a Supabase `onAuthStateChange` listener and returned
 * its unsubscribe from inside an ASYNC function, where it becomes the value of a
 * promise nobody reads. The effect's real cleanup only flipped an `alive` flag,
 * so every mount left a live listener behind. `apply()` guards with
 * `if (!alive) return`, so nothing wrote state after unmount — the leak was
 * listeners accumulating, not a crash, which is exactly why it went unnoticed.
 *
 * This is a behavioural test: the SDK is replaced at the module seam the hook
 * itself uses (`../../src/admin/client.js`), and the assertions are on whether
 * the recorded `unsubscribe` was called. Nothing reads the hook's source text.
 *
 * happy-dom limits, stated: there is no real Supabase here, no token refresh and
 * no OAuth redirect. What is proved is the hook's own cleanup contract — that it
 * subscribes once per mount and unsubscribes once per unmount, including when
 * the unmount lands in the middle of the async work.
 */

/** Records the unsubscribe the hook is supposed to call. */
const fake = vi.hoisted(() => ({ unsubscribe: null, listeners: 0 }));

vi.mock("../../src/admin/client.js", () => ({
  getSupabase: vi.fn(),
  checkAdmin: vi.fn(),
}));

/** A supabase stand-in exposing only what the hook touches. */
function makeSupabase(session = { user: { email: "asha@omkarsamithi.com" } }) {
  return {
    auth: {
      getSession: async () => ({ data: { session } }),
      // The callback is not invoked here: this round is about closing the
      // subscription, not about the auth events that flow through it.
      onAuthStateChange: (_callback) => {
        fake.listeners += 1;
        return {
          data: {
            subscription: { unsubscribe: () => fake.unsubscribe("listener") },
          },
        };
      },
    },
  };
}

/** A promise the test resolves by hand, to time an unmount precisely. */
function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  fake.unsubscribe = vi.fn();
  fake.listeners = 0;
  // Reset then set, every test. `mockImplementationOnce` was tried first and is
  // deliberately not used: a once-implementation that a test never consumes
  // stays queued and is served to a LATER test, so one mistimed test silently
  // changes another's result. Plain implementations, reset here, cannot leak.
  vi.mocked(getSupabase).mockReset();
  vi.mocked(checkAdmin).mockReset();
  vi.mocked(getSupabase).mockImplementation(async () => makeSupabase());
  vi.mocked(checkAdmin).mockImplementation(async () => ({ isAdmin: true }));
});

describe("round 83 — the hook reaches a status, and cleans up after itself", () => {
  it("subscribes once and reports ready for an allow-listed admin", async () => {
    const { result } = renderHook(() => useAdminSession());

    await waitFor(() => expect(result.current.status).toBe("ready"));

    expect(fake.listeners).toBe(1);
    expect(fake.unsubscribe).not.toHaveBeenCalled();
  });

  it("closes the subscription when the dashboard unmounts", async () => {
    const { result, unmount } = renderHook(() => useAdminSession());
    await waitFor(() => expect(result.current.status).toBe("ready"));

    unmount();

    // THE fix. Before it, this stayed at 0 and the listener lived on.
    expect(fake.unsubscribe).toHaveBeenCalledTimes(1);
    expect(fake.unsubscribe).toHaveBeenCalledWith("listener");
  });

  it("does not accumulate a listener per mount", async () => {
    for (let i = 0; i < 3; i += 1) {
      const { result, unmount } = renderHook(() => useAdminSession());
      await waitFor(() => expect(result.current.status).toBe("ready"));
      unmount();
    }

    expect(fake.listeners).toBe(3);
    expect(fake.unsubscribe).toHaveBeenCalledTimes(3);
  });

  it("closes it even when the dashboard goes away mid-round-trip", async () => {
    // The case the effect cleanup alone cannot cover: the effect has already
    // returned, and the subscription is created afterwards, so it has to be
    // dropped where it is created. The unmount must land while checkAdmin is in
    // flight — unmounting EARLIER is a different path, where the hook sees
    // `alive === false` straight after getSupabase and never subscribes at all.
    const gate = deferred();
    vi.mocked(checkAdmin).mockImplementation(() => gate.promise);

    const { unmount } = renderHook(() => useAdminSession());
    await waitFor(() => expect(checkAdmin).toHaveBeenCalledTimes(1));
    expect(fake.listeners).toBe(0);

    unmount();
    expect(fake.unsubscribe).not.toHaveBeenCalled();

    await act(async () => {
      gate.resolve({ isAdmin: true });
    });

    expect(fake.listeners).toBe(1);
    expect(fake.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("never subscribes when the dashboard goes away before the client resolves", async () => {
    // The other side of the same race, and the reason the guard above is not
    // simply "always unsubscribe": here the hook bails out before opening
    // anything, so there must be no listener and no call.
    const gate = deferred();
    vi.mocked(getSupabase).mockImplementation(() => gate.promise);

    const { unmount } = renderHook(() => useAdminSession());
    unmount();

    await act(async () => {
      gate.resolve(makeSupabase());
    });

    expect(fake.listeners).toBe(0);
    expect(fake.unsubscribe).not.toHaveBeenCalled();
    expect(checkAdmin).not.toHaveBeenCalled();
  });

  it("never subscribes when the client is not configured", async () => {
    vi.mocked(getSupabase).mockImplementation(async () => null);

    const { result, unmount } = renderHook(() => useAdminSession());
    await waitFor(() => expect(result.current.status).toBe("unconfigured"));

    unmount();

    expect(fake.listeners).toBe(0);
    // Nothing was opened, so there is nothing to close — and calling
    // unsubscribe on a null subscription must not throw.
    expect(fake.unsubscribe).not.toHaveBeenCalled();
  });

  it("reports not-admin for a signed-in person who is not listed", async () => {
    vi.mocked(checkAdmin).mockImplementation(async () => ({
      isAdmin: false,
      reason: "not-listed",
    }));

    const { result } = renderHook(() => useAdminSession());
    await waitFor(() => expect(result.current.status).toBe("not-admin"));

    expect(result.current.reason).toBe("not-listed");
    expect(fake.listeners).toBe(1);
  });

  it("reports signed-out when there is no session, and still cleans up", async () => {
    vi.mocked(getSupabase).mockImplementation(async () => makeSupabase(null));

    const { result, unmount } = renderHook(() => useAdminSession());
    await waitFor(() => expect(result.current.status).toBe("signed-out"));

    unmount();

    expect(fake.listeners).toBe(1);
    expect(fake.unsubscribe).toHaveBeenCalledTimes(1);
  });
});
