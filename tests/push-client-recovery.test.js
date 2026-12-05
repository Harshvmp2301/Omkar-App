import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/* Charter B (B4) — the browser half of push must never throw.

   src/utils/push.js has always documented its contract as "Subscribe this
   device, OR RETURN WHY NOT", and its early exits honour it: unsupported,
   not-configured, permission-denied all come back as `{ ok: false, error }`.
   Everything after those checks talked to the browser with no try/catch at
   all, so the contract quietly stopped holding at exactly the point where the
   browser is most likely to refuse — `navigator.serviceWorker.ready` rejecting
   because the worker never registered, `pushManager.subscribe()` rejecting
   because permission was revoked between the check and the call, or because
   the push service was unreachable.

   That is not a theoretical gap. NotifyPanel awaited subscribePush() inside an
   async onClick with no catch, so a rejection left `busy` set forever: the
   button permanently disabled and the panel reading "One moment…" for the rest
   of the session, in the one component whose founding promise is that a
   failure must never be silent.

   These tests run the real module. `pushConfigured` is computed ONCE at import
   time from `import.meta.env`, so the env var is stubbed and the module reset
   before every import rather than mocked after the fact. */

/** A P-256 point in base64url: 87 characters, starting with A or B. */
const VALID_KEY = `B${"A".repeat(86)}`;

/**
 * Load the real push.js against a fabricated browser. Every piece the module
 * touches is supplied, and the pieces that can fail are the parameters — that
 * is the whole point of the file.
 */
async function loadPush({
  ready = null,
  getSubscription = null,
  subscribe = null,
  permission = "granted",
  configured = true,
  supported = true,
} = {}) {
  vi.resetModules();
  vi.stubEnv("VITE_PUSH_VAPID_PUBLIC_KEY", configured ? VALID_KEY : "");

  const registration = {
    pushManager: {
      getSubscription:
        typeof getSubscription === "function"
          ? getSubscription
          : vi.fn(async () => getSubscription),
      subscribe:
        typeof subscribe === "function" ? subscribe : vi.fn(async () => subscribe),
    },
  };

  /* `ready` is a GETTER, and that is load-bearing rather than decorative.
     Building `Promise.reject(...)` up front creates a rejection nobody has
     attached a handler to yet, which node reports as an unhandled rejection
     and vitest then fails the whole run over — with all 13 tests passing,
     which is the confusing part. A real `navigator.serviceWorker.ready` is a
     property of a live registration, so modelling it lazily is both quieter
     and more faithful: the rejection is created at the moment the code under
     test reads it, and awaited in the same tick. */
  const serviceWorker = {
    get ready() {
      return ready instanceof Error
        ? Promise.reject(ready)
        : Promise.resolve(ready ?? registration);
    },
  };
  const navigatorStub = supported
    ? { serviceWorker, userAgent: "test", maxTouchPoints: 0, language: "en-GB" }
    : { userAgent: "test", maxTouchPoints: 0, language: "en-GB" };

  vi.stubGlobal("navigator", navigatorStub);
  vi.stubGlobal("window", {
    atob: (s) => Buffer.from(s, "base64").toString("binary"),
    PushManager: class {},
    Notification: class {},
    matchMedia: () => ({ matches: false }),
  });
  vi.stubGlobal("Notification", { permission, requestPermission: vi.fn(async () => permission) });

  const mod = await import("../src/utils/push.js");
  return { ...mod, registration };
}

/** A DOMException-shaped rejection, which is what the browser really throws. */
function domError(name, message) {
  const err = new Error(message);
  err.name = name;
  return err;
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("charter B (B4) — subscribePush returns a reason instead of throwing", () => {
  it("reports a service worker that never became ready", async () => {
    const push = await loadPush({ ready: domError("AbortError", "registration failed") });
    const res = await push.subscribePush();
    expect(res.ok).toBe(false);
    expect(res.error).toBe("subscribe-failed");
    expect(res.detail).toContain("AbortError");
  });

  it("reports a refused subscription as a permission problem, not a mystery", async () => {
    const push = await loadPush({
      subscribe: vi.fn(async () => {
        throw domError("NotAllowedError", "user denied");
      }),
    });
    const res = await push.subscribePush();
    // NotAllowedError is exactly "permission-denied", and the panel already has
    // an accurate sentence for that code — so it is mapped rather than buried
    // in a generic failure.
    expect(res.ok).toBe(false);
    expect(res.error).toBe("permission-denied");
    expect(res.detail).toContain("NotAllowedError");
  });

  it("reports any other subscription refusal with the browser's own words", async () => {
    const push = await loadPush({
      subscribe: vi.fn(async () => {
        throw domError("NetworkError", "push service unreachable");
      }),
    });
    const res = await push.subscribePush();
    expect(res.ok).toBe(false);
    expect(res.error).toBe("subscribe-failed");
    expect(res.detail).toContain("NetworkError");
    expect(res.detail).toContain("push service unreachable");
  });

  it("reports a getSubscription that rejects", async () => {
    const push = await loadPush({
      getSubscription: vi.fn(async () => {
        throw domError("InvalidStateError", "no registration");
      }),
    });
    const res = await push.subscribePush();
    expect(res.ok).toBe(false);
    expect(res.error).toBe("subscribe-failed");
  });

  it("reports a subscription that resolves to nothing", async () => {
    const push = await loadPush({ getSubscription: null, subscribe: vi.fn(async () => null) });
    const res = await push.subscribePush();
    expect(res.ok).toBe(false);
    expect(res.error).toBe("no-subscription");
  });

  it("survives a rejection with no name and no message", async () => {
    const push = await loadPush({
      // `throw undefined` is deliberate: a rejection with no shape at all is
      // what a hostile or very old engine produces, and failureDetail must not
      // invent one.
      subscribe: vi.fn(async () => {
        throw undefined;
      }),
    });
    const res = await push.subscribePush();
    expect(res.ok).toBe(false);
    expect(res.error).toBe("subscribe-failed");
    expect(res.detail).toBe("");
  });

  it("still succeeds normally, and reuses an existing subscription", async () => {
    const existing = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: {} };
    const push = await loadPush({ getSubscription: existing });
    const res = await push.subscribePush();
    expect(res.ok).toBe(true);
    expect(res.subscription).toBe(existing);
    expect(push.registration.pushManager.subscribe).not.toHaveBeenCalled();
  });

  it("keeps the three early exits it has always had", async () => {
    expect((await (await loadPush({ supported: false })).subscribePush()).error).toBe("unsupported");
    expect((await (await loadPush({ configured: false })).subscribePush()).error).toBe(
      "not-configured"
    );
    expect((await (await loadPush({ permission: "denied" })).subscribePush()).error).toBe(
      "permission-denied"
    );
  });
});

describe("charter B (B4) — unsubscribePush returns a reason instead of throwing", () => {
  it("reports an unsubscribe the browser refused", async () => {
    const push = await loadPush({
      getSubscription: {
        endpoint: "https://fcm.googleapis.com/fcm/send/abc",
        unsubscribe: vi.fn(async () => {
          throw domError("InvalidStateError", "already gone");
        }),
      },
    });
    const res = await push.unsubscribePush();
    expect(res.ok).toBe(false);
    expect(res.error).toBe("unsubscribe-failed");
    expect(res.detail).toContain("InvalidStateError");
  });

  it("still reports success with the endpoint, so the caller can delete the row", async () => {
    const endpoint = "https://wns2-pn1p.notify.windows.com/w/?token=abc";
    const push = await loadPush({
      getSubscription: { endpoint, unsubscribe: vi.fn(async () => true) },
    });
    const res = await push.unsubscribePush();
    expect(res.ok).toBe(true);
    expect(res.error).toBe(null);
    // The endpoint is read BEFORE unsubscribe(), because a browser is free to
    // invalidate the object it just handed back — and the caller needs the
    // value to tell the database which row to remove.
    expect(res.endpoint).toBe(endpoint);
  });

  it("treats 'there was no subscription' as success, as it always did", async () => {
    const push = await loadPush({ getSubscription: null });
    const res = await push.unsubscribePush();
    expect(res).toEqual({ ok: true, error: null });
  });
});

describe("charter B (B4) — failureDetail keeps the browser's words without trusting them", () => {
  it("joins a name and a message", async () => {
    const push = await loadPush();
    expect(push.failureDetail(domError("NotAllowedError", "denied"))).toBe(
      "NotAllowedError: denied"
    );
  });

  it("copes with a name only, a message only, and nothing at all", async () => {
    const push = await loadPush();
    expect(push.failureDetail({ name: "AbortError" })).toBe("AbortError");
    expect(push.failureDetail({ message: "went away" })).toBe("went away");
    expect(push.failureDetail(null)).toBe("");
    expect(push.failureDetail(undefined)).toBe("");
    expect(push.failureDetail("a plain string")).toBe("");
  });
});
