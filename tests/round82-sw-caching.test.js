import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";

/* Round 82 (S3) — the service worker's caching strategy, tested as BEHAVIOUR.

   The finding: the worker answered every same-origin GET network-first, which
   is right for a document and wrong for a file that cannot change under its own
   name. The mark is preloaded at high priority and was already in the cache
   from the previous visit, yet it still waited on the network before it could
   decode — and the logo flight reads that box, so the signature animation
   started late. The content-hashed bundle waited behind the same round trip.

   These tests RUN the fetch handler rather than grep it. sw.js is a classic
   script with no imports, so it can be evaluated with `self`, `caches`, `fetch`
   and `Response` handed in as parameters, which shadow the globals. What is
   asserted is the order the worker does things in and which response it hands
   back — the two things a strategy actually is.

   Limitation, stated plainly: there is no real Cache Storage, no real network
   and no real browser here. This proves the worker's logic, not that Safari
   honours it, and not that a real cache hit is faster than a real request. */

const ORIGIN = "https://omkarsamithi.com";
const src = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

/** One request, as the worker sees it. */
const req = (path, method = "GET") => ({ url: `${ORIGIN}${path}`, method });

/** A response the worker can inspect and clone. */
function res(label, ok = true) {
  return { label, ok, clone() { return res(`${label}:copy`, ok); } };
}

/** A Cache Storage that records every put, keyed by URL. */
function makeCaches(seed = {}) {
  // Real Cache Storage keys entries by absolute URL, and the worker looks them
  // up two ways: by `request.url` (absolute) and by the literal "/index.html"
  // in its fallback. Normalising on both read and write is what makes those the
  // same entry, exactly as a browser would.
  const norm = (k) => (typeof k === "string" && k.startsWith("/") ? `${ORIGIN}${k}` : k);
  const map = new Map(Object.entries(seed).map(([k, v]) => [norm(k), v]));
  const puts = [];
  const cache = {
    match: (r) => Promise.resolve(map.get(norm(typeof r === "string" ? r : r.url))),
    put: (r, v) => {
      const key = norm(typeof r === "string" ? r : r.url);
      puts.push(key);
      map.set(key, v);
      return Promise.resolve();
    },
    addAll: vi.fn(() => Promise.resolve()),
  };
  const caches = {
    open: vi.fn(() => Promise.resolve(cache)),
    match: (r) => cache.match(r),
    keys: vi.fn(() => Promise.resolve([])),
    delete: vi.fn(() => Promise.resolve(true)),
  };
  return { caches, cache, puts, map };
}

/**
 * Load the worker with fakes and return the listeners it registered, plus a
 * `fire()` that dispatches a fetch event and collects what the worker did.
 */
function loadWorker({ cached = {}, fetchImpl } = {}) {
  const listeners = new Map();
  const { caches, cache, puts, map } = makeCaches(cached);
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type, fn) => listeners.set(type, fn),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(() => Promise.resolve()) },
    registration: {},
  };
  // The worker is a plain script with no exports, so it is evaluated with the
  // globals it expects passed in by hand. No eslint directive here: this
  // project's config does not enable `no-new-func`, and an unused directive is
  // itself reported as a problem.
  const run = new Function("self", "caches", "fetch", "Response", src);
  run(self, caches, fetchImpl || vi.fn(), Response);

  const fire = (request) => {
    const event = {
      request,
      response: null,
      responded: false,
      waited: [],
      respondWith(p) { this.responded = true; this.response = p; },
      waitUntil(p) { this.waited.push(p); },
    };
    listeners.get("fetch")(event);
    return event;
  };
  return { listeners, fire, caches, cache, puts, map, self };
}

describe("round 82 (S3) — a hashed build asset is answered from the cache", () => {
  const ASSET = "/assets/index-BjE2Pn3J.js";

  it("never touches the network when a cached copy exists", async () => {
    const hit = res("cached-bundle");
    const fetchImpl = vi.fn(() => Promise.resolve(res("network-bundle")));
    const w = loadWorker({ cached: { [ASSET]: hit }, fetchImpl });

    const event = w.fire(req(ASSET));

    expect(event.responded).toBe(true);
    expect(await event.response).toBe(hit);
    // The whole point of the change: no round trip at all.
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("goes to the network on a miss, and stores what comes back", async () => {
    const fresh = res("network-bundle");
    const fetchImpl = vi.fn(() => Promise.resolve(fresh));
    const w = loadWorker({ fetchImpl });

    const event = w.fire(req(ASSET));
    expect(await event.response).toBe(fresh);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    // cache.put runs on its own promise chain, off the response path
    await new Promise((r) => setTimeout(r, 0));
    expect(w.puts).toContain(`${ORIGIN}${ASSET}`);
  });

  it("does not store a response that was not ok", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(res("not-found", false)));
    const w = loadWorker({ fetchImpl });

    await w.fire(req(ASSET)).response;
    await new Promise((r) => setTimeout(r, 0));
    expect(w.puts).toHaveLength(0);
  });

  it("still has a fallback when the network fails and nothing is cached", async () => {
    const shell = res("shell");
    const fetchImpl = vi.fn(() => Promise.reject(new Error("offline")));
    const w = loadWorker({ cached: { "/index.html": shell }, fetchImpl });

    const event = w.fire(req(ASSET));
    expect(await event.response).toBe(shell);
  });
});

describe("round 82 (S3) — the precached mark is stale-while-revalidate", () => {
  const LOGO = "/omkar-logo-512.webp";

  it("answers from the cache at once, then refreshes it in the background", async () => {
    const stale = res("cached-mark");
    const fresh = res("network-mark");
    const fetchImpl = vi.fn(() => Promise.resolve(fresh));
    const w = loadWorker({ cached: { [LOGO]: stale }, fetchImpl });

    const event = w.fire(req(LOGO));

    // The visitor gets the cached copy — this is what stops the mark waiting on
    // the network before it can decode.
    expect(await event.response).toBe(stale);
    // ...and the worker still revalidates, so a redesigned mark is not served
    // forever.
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(event.waited).toHaveLength(1);
    await Promise.all(event.waited);
    await new Promise((r) => setTimeout(r, 0));
    expect(w.puts).toContain(`${ORIGIN}${LOGO}`);
    // What is stored is the CLONE, not the response handed to the page — a
    // body can only be consumed once, so storing the original would break the
    // response the visitor is already reading.
    expect(w.map.get(`${ORIGIN}${LOGO}`).label).toBe("network-mark:copy");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("survives a revalidation that fails, keeping the copy it served", async () => {
    const stale = res("cached-mark");
    const fetchImpl = vi.fn(() => Promise.reject(new Error("offline")));
    const w = loadWorker({ cached: { [LOGO]: stale }, fetchImpl });

    const event = w.fire(req(LOGO));
    expect(await event.response).toBe(stale);
    // waitUntil must not reject: an unhandled rejection in a service worker is
    // a console error the visitor never caused.
    await expect(Promise.all(event.waited)).resolves.toBeDefined();
    expect(w.map.get(`${ORIGIN}${LOGO}`)).toBe(stale);
  });

  it("falls back to the network when the mark was never cached", async () => {
    const fresh = res("network-mark");
    const fetchImpl = vi.fn(() => Promise.resolve(fresh));
    const w = loadWorker({ fetchImpl });

    expect(await w.fire(req(LOGO)).response).toBe(fresh);
  });

  it("covers exactly the precached images, and leaves every other file alone", async () => {
    // icon-192.png is in PRECACHE, so it is revalidated; a file that is not in
    // PRECACHE and not under /assets/ stays on the original network-first path.
    const cachedIcon = res("cached-icon");
    const fetchImpl = vi.fn(() => Promise.resolve(res("fresh")));
    const w = loadWorker({ cached: { "/icon-192.png": cachedIcon }, fetchImpl });

    expect(await w.fire(req("/icon-192.png")).response).toBe(cachedIcon);

    const cachedOther = res("cached-other");
    const w2 = loadWorker({ cached: { "/manifest-copy.png": cachedOther }, fetchImpl });
    expect(await w2.fire(req("/manifest-copy.png")).response).not.toBe(cachedOther);
  });

  it("derives its list from PRECACHE, so the two cannot drift", () => {
    // Not a repeated filename list: the images are PRECACHE minus the document.
    // "/" and "/index.html" must stay out of it, or a deploy would never reach
    // a returning visitor.
    expect(src).toContain('PRECACHE.filter((p) => p !== "/" && p !== "/index.html")');
    expect(src).toContain("SWR_ASSETS.includes(url.pathname)");
  });
});

describe("round 82 (S3) — what the change deliberately left alone", () => {
  it("the document is still network-first, so a deploy always arrives", async () => {
    const cachedShell = res("old-shell");
    const freshShell = res("new-shell");
    const fetchImpl = vi.fn(() => Promise.resolve(freshShell));
    const w = loadWorker({ cached: { "/index.html": cachedShell }, fetchImpl });

    expect(await w.fire(req("/index.html")).response).toBe(freshShell);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("a navigation is still network-first", async () => {
    const fresh = res("fresh-document");
    const fetchImpl = vi.fn(() => Promise.resolve(fresh));
    const w = loadWorker({ cached: { "/": res("cached-root") }, fetchImpl });

    expect(await w.fire(req("/")).response).toBe(fresh);
  });

  it("the gallery is still network-first — those files are not hashed either", async () => {
    const fresh = res("fresh-photo");
    const fetchImpl = vi.fn(() => Promise.resolve(fresh));
    const w = loadWorker({
      cached: { "/gallery/OJ2026_DSC06494.webp": res("cached-photo") },
      fetchImpl,
    });

    expect(await w.fire(req("/gallery/OJ2026_DSC06494.webp")).response).toBe(fresh);
  });

  it("/api/ is never answered, cached or stored — the secret rides in the query", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(res("api")));
    const w = loadWorker({ fetchImpl });

    const event = w.fire(req("/api/gallery-sync?secret=abc123"));
    expect(event.responded).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 0));
    expect(w.puts).toHaveLength(0);
  });

  it("a cross-origin GET is left to the browser", () => {
    const w = loadWorker();
    const event = w.fire({ url: "https://fonts.googleapis.com/css2?family=Noto", method: "GET" });
    expect(event.responded).toBe(false);
  });

  it("anything but GET is left alone", () => {
    const w = loadWorker();
    expect(w.fire(req("/index.html", "POST")).responded).toBe(false);
    expect(w.fire(req("/assets/x.js", "PUT")).responded).toBe(false);
  });

  it("still precaches the shell on install, and still purges older caches on activate", async () => {
    const w = loadWorker();
    const install = { waitUntil: vi.fn() };
    w.listeners.get("install")(install);
    await install.waitUntil.mock.calls[0][0];
    expect(w.cache.addAll).toHaveBeenCalledTimes(1);
    const list = w.cache.addAll.mock.calls[0][0];
    expect(list).toContain("/");
    expect(list).toContain("/index.html");
    expect(list).toContain("/omkar-logo-220.webp");
    expect(list).toContain("/omkar-logo-512.webp");
    expect(w.self.skipWaiting).toHaveBeenCalledTimes(1);

    w.caches.keys.mockResolvedValue(["omkar-cache-v4", "omkar-cache-v5", "other"]);
    const activate = { waitUntil: vi.fn() };
    w.listeners.get("activate")(activate);
    await activate.waitUntil.mock.calls[0][0];
    expect(w.caches.delete).toHaveBeenCalledTimes(2);
    expect(w.caches.delete.mock.calls.map((c) => c[0])).toEqual(["omkar-cache-v4", "other"]);
  });

  it("keeps the cache version the two existing guards pin", () => {
    // Round 44 and round 63 both pin this string. The strategy change is scoped
    // by PATH, not by a new cache, so the version does not move — and moving it
    // would throw away every visitor's warm cache for no reason.
    expect(src).toContain('const CACHE = "omkar-cache-v5"');
    expect(src).not.toContain('"omkar-cache-v4"');
    // Round 44 removed the 70 KiB png from the precache; the derived SWR list
    // must not smuggle it back in under a new name.
    expect(src).not.toContain('"/omkar-logo.png"');
    expect(src).not.toContain('"/icon-512.png"');
  });
});
