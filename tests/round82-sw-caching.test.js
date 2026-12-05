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

/** Every response body read during the current test, by label.
 *  Charter B (B6): eviction must be METADATA-ONLY. Reading a cached body to
 *  decide what to keep would mean decoding megabytes of JavaScript on every
 *  write, so `text()` records instead of answering, and a test asserts nothing
 *  was ever recorded. */
const bodyReads = [];

/** A response the worker can inspect and clone. */
function res(label, ok = true) {
  return {
    label,
    ok,
    clone() { return res(`${label}:copy`, ok); },
    text() { bodyReads.push(label); return Promise.resolve(""); },
  };
}

/** A Cache Storage that records every put, keyed by URL.
 *  Charter B (B2): `putRejects` makes the write itself fail, which is the only
 *  way to test that a cache failure cannot break the response the visitor is
 *  already reading — a quota refusal, an opaque response, a private-mode
 *  engine. Until B2 there was no way to express that case at all. */
function makeCaches(
  seed = {},
  { putRejects = false, putDelay = false, keysRejects = false, deleteRejects = false } = {}
) {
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
      if (putRejects) return Promise.reject(new Error("quota exceeded"));
      const commit = () => {
        puts.push(key);
        /* Delete-then-set, and the order is the point: the Cache API's entry
           list appends on a replace, whereas a JS Map keeps the ORIGINAL
           position of an existing key. Charter B (B6) evicts oldest-inserted
           first, so a Map that silently preserved an old position would model
           a browser that does not exist and could hide an eviction bug. */
        map.delete(key);
        map.set(key, v);
      };
      /* putDelay commits on a LATER macrotask, and this is what makes the B2
         stale-while-revalidate test able to fail. An instantly-resolving fake
         cannot distinguish "awaited the write" from "started the write and
         moved on", because Promise.all(waitUntil) lands after the put either
         way — which is exactly how that gap survived round 82 with its test
         passing. A real Cache Storage write is never instantaneous. */
      if (putDelay) {
        return new Promise((resolve) => setTimeout(() => { commit(); resolve(); }, 0));
      }
      commit();
      return Promise.resolve();
    },
    addAll: vi.fn(() => Promise.resolve()),
    /* Charter B (B6): the two operations bounded eviction needs, absent until
       now because nothing ever removed an entry. `keys()` yields the map's own
       iteration order, which for a Map IS insertion order — the same contract
       the Cache API gives, and the one the eviction policy relies on. */
    keys: vi.fn(() =>
      keysRejects
        ? Promise.reject(new Error("cache enumeration failed"))
        : Promise.resolve(Array.from(map.keys(), (url) => ({ url })))
    ),
    delete: vi.fn((r) => {
      if (deleteRejects) return Promise.reject(new Error("delete refused"));
      return Promise.resolve(map.delete(norm(typeof r === "string" ? r : r.url)));
    }),
  };
  const caches = {
    open: vi.fn(() => Promise.resolve(cache)),
    match: (r) => cache.match(r),
    keys: vi.fn(() => Promise.resolve([])),
    delete: vi.fn(() => Promise.resolve(true)),
  };
  return { caches, cache, puts, map, bodyReads };
}

/**
 * Load the worker with fakes and return the listeners it registered, plus a
 * `fire()` that dispatches a fetch event and collects what the worker did.
 */
function loadWorker({
  cached = {},
  fetchImpl,
  putRejects = false,
  putDelay = false,
  keysRejects = false,
  deleteRejects = false,
} = {}) {
  const listeners = new Map();
  bodyReads.length = 0;
  const { caches, cache, puts, map } = makeCaches(cached, {
    putRejects,
    putDelay,
    keysRejects,
    deleteRejects,
  });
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
  return { listeners, fire, caches, cache, puts, map, self, bodyReads };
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
    /* Charter B (B2) CHANGED THIS, and the old comment here recorded the
       defect: it said "cache.put runs on its own promise chain, off the
       response path" and then waited a macrotask for it to land. That wait was
       only ever a hope — nothing held the worker open, so in a real browser
       the write could be dropped. It is now the promise handed to waitUntil,
       which is a stronger thing to assert: awaiting THAT is what proves the
       write is covered, and no arbitrary tick is involved. */
    expect(event.waited).toHaveLength(1);
    await Promise.all(event.waited);
    expect(w.puts).toContain(`${ORIGIN}${ASSET}`);
  });

  it("does not store a response that was not ok", async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(res("not-found", false)));
    const w = loadWorker({ fetchImpl });

    await w.fire(req(ASSET)).response;
    await new Promise((r) => setTimeout(r, 0));
    expect(w.puts).toHaveLength(0);
  });

  it("returns a network error, NOT the HTML document, when the network fails and nothing is cached", async () => {
    /* Charter B (B3) / decision D-2 REVERSES this test. Round 82 wrote it as
       "still has a fallback when the network fails and nothing is cached" and
       asserted the cached /index.html was handed back for a request to
       /assets/index-*.js. That assertion was the defect, pinned: the browser
       asked for application/javascript, received text/html, and
       X-Content-Type-Options: nosniff (vercel.json) then refused it — so the
       "fallback" could never function as one. It produced a MIME-type error in
       the console at the exact moment there was no cached copy AND no network,
       which is when HTML is most certainly the wrong answer.

       Response.error() is the honest result: it tells the engine the request
       failed. The document keeps its own fallback below, so nothing that a
       visitor reads as "the site still opens offline" is lost. */
    const shell = res("shell");
    const fetchImpl = vi.fn(() => Promise.reject(new Error("offline")));
    const w = loadWorker({ cached: { "/index.html": shell }, fetchImpl });

    const response = await w.fire(req(ASSET)).response;
    expect(response.type).toBe("error");
    expect(response.ok).toBe(false);
    expect(response).not.toBe(shell);
    // The shell is still cached and still serves a NAVIGATION — B3 changed
    // what an ASSET gets, not what the document gets.
    expect(w.map.has(`${ORIGIN}/index.html`)).toBe(true);
  });

  it("LEAVES the precached-image path on the round-82 fallback — a recorded scope decision", async () => {
    /* B3 is scoped to hashed JS/CSS, and this asserts that the sibling path
       was NOT swept up in it. The stale-while-revalidate branch serves
       PRECACHED IMAGES (omkar-logo-*.webp, icon-192.png), and for an <img> the
       two outcomes are indistinguishable: text/html fails to decode exactly as
       a network error does, so the visitor sees a broken image either way.
       There is no nosniff refusal to mislead whoever reads the console, which
       was the actual harm on the asset path — so there was nothing to fix here.

       Pinned so the decision stays visible. If this is ever changed it should
       be changed deliberately and with the reasoning above revisited, not by
       an edit to the /assets/ branch that happens to match the same shape. */
    const shell = res("shell");
    const fetchImpl = vi.fn(() => Promise.reject(new Error("offline")));
    const w = loadWorker({ cached: { "/index.html": shell }, fetchImpl });
    expect(await w.fire(req("/omkar-logo-512.webp")).response).toBe(shell);
  });

  it("answers the same way for a hashed stylesheet", async () => {
    const fetchImpl = vi.fn(() => Promise.reject(new Error("offline")));
    const w = loadWorker({ cached: { "/index.html": res("shell") }, fetchImpl });
    const response = await w.fire(req("/assets/index-B9HdToSV.css")).response;
    expect(response.type).toBe("error");
  });

  it("still falls back to the cached document for a NAVIGATION that fails offline", async () => {
    /* The other half of decision D-2, and the reason B3 is not a regression:
       a visitor opening the site offline must still get the shell. Only the
       asset path stopped borrowing it. */
    const shell = res("shell");
    const fetchImpl = vi.fn(() => Promise.reject(new Error("offline")));
    const w = loadWorker({ cached: { "/index.html": shell }, fetchImpl });

    expect(await w.fire(req("/")).response).toBe(shell);
    expect(await w.fire(req("/index.html")).response).toBe(shell);
  });

  it("still falls back to a cached copy of the requested document itself", async () => {
    const cachedRoot = res("cached-root");
    const fetchImpl = vi.fn(() => Promise.reject(new Error("offline")));
    const w = loadWorker({ cached: { "/": cachedRoot }, fetchImpl });
    expect(await w.fire(req("/")).response).toBe(cachedRoot);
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

/* -------------------------------------------------------------------------- */
/* Charter B (B2) — every cache write is kept alive, and none can hurt        */
/* -------------------------------------------------------------------------- */

describe("charter B (B2) — each fetch path hands its write to waitUntil", () => {
  const ASSET = "/assets/index-BjE2Pn3J.js";
  const LOGO = "/omkar-logo-512.webp";

  /* The defect was not "there is no waitUntil" — the stale-while-revalidate
     path had one, which is why it looked handled. It was that a promise merely
     CONTAINING an unawaited put does not cover the put, and that two of the
     three paths had no waitUntil at all. So each path is asserted the same
     way: awaiting the promise the worker was kept alive for must be SUFFICIENT
     to guarantee the entry landed, with no macrotask tick to paper over a gap. */

  it("a hashed bundle fetched on a miss", async () => {
    const w = loadWorker({ fetchImpl: vi.fn(() => Promise.resolve(res("bundle"))) });
    const event = w.fire(req(ASSET));
    expect(await event.response).toBeDefined();
    expect(event.waited).toHaveLength(1);
    await Promise.all(event.waited);
    expect(w.puts).toEqual([`${ORIGIN}${ASSET}`]);
  });

  it("the document, on the network-first path", async () => {
    const w = loadWorker({ fetchImpl: vi.fn(() => Promise.resolve(res("shell"))) });
    const event = w.fire(req("/index.html"));
    expect(await event.response).toBeDefined();
    expect(event.waited).toHaveLength(1);
    await Promise.all(event.waited);
    expect(w.puts).toEqual([`${ORIGIN}/index.html`]);
  });

  it("a gallery photograph, on the same network-first path", async () => {
    const photo = "/gallery/OJ2026_DSC06494.webp";
    const w = loadWorker({ fetchImpl: vi.fn(() => Promise.resolve(res("photo"))) });
    const event = w.fire(req(photo));
    await event.response;
    await Promise.all(event.waited);
    expect(w.puts).toEqual([`${ORIGIN}${photo}`]);
  });

  it("a precached mark on a HIT — the case that already had a waitUntil", async () => {
    const stale = res("cached-mark");
    const w = loadWorker({
      cached: { [LOGO]: stale },
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-mark"))),
    });
    const event = w.fire(req(LOGO));
    expect(await event.response).toBe(stale); // served from cache, unchanged
    expect(event.waited).toHaveLength(1);
    await Promise.all(event.waited);
    // Sufficient on its own: the refresh promise now awaits its own write, so
    // there is no gap between "waitUntil resolved" and "the entry landed".
    expect(w.puts).toEqual([`${ORIGIN}${LOGO}`]);
    expect(w.map.get(`${ORIGIN}${LOGO}`).label).toBe("fresh-mark:copy");
  });

  it("a precached mark on a HIT whose write is SLOW to commit", async () => {
    /* The test above passes even if `refresh` does not await its own put,
       because an instantly-resolving fake commits before Promise.all over
       waitUntil can settle. This one delays the commit by a macrotask, which
       makes "the worker was kept alive for the write" and "the write merely
       happened to finish in time" different outcomes — and only the first
       passes. Without it, deleting `await write` from sw.js is invisible. That
       is not a hypothetical: it is how this gap survived round 82 with a green
       suite, and a mutation run is what exposed it. */
    const stale = res("cached-mark");
    const w = loadWorker({
      cached: { [LOGO]: stale },
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-mark"))),
      putDelay: true,
    });
    const event = w.fire(req(LOGO));
    expect(await event.response).toBe(stale); // still served from cache at once
    await Promise.all(event.waited);
    expect(w.puts).toEqual([`${ORIGIN}${LOGO}`]);
    expect(w.map.get(`${ORIGIN}${LOGO}`).label).toBe("fresh-mark:copy");
  });

  it("a slow write on the network-first path is covered the same way", async () => {
    const w = loadWorker({
      fetchImpl: vi.fn(() => Promise.resolve(res("shell"))),
      putDelay: true,
    });
    const event = w.fire(req("/index.html"));
    await event.response;
    await Promise.all(event.waited);
    expect(w.puts).toEqual([`${ORIGIN}/index.html`]);
  });

  it("a precached mark on a MISS — now covered too", async () => {
    const w = loadWorker({ fetchImpl: vi.fn(() => Promise.resolve(res("fresh-mark"))) });
    const event = w.fire(req(LOGO));
    expect(await event.response).toBeDefined();
    expect(event.waited).toHaveLength(1);
    await Promise.all(event.waited);
    expect(w.puts).toEqual([`${ORIGIN}${LOGO}`]);
  });

  it("writes exactly once per request — the helper did not duplicate anything", async () => {
    for (const path of [ASSET, LOGO, "/index.html"]) {
      const w = loadWorker({ fetchImpl: vi.fn(() => Promise.resolve(res("r"))) });
      const event = w.fire(req(path));
      await event.response;
      await Promise.all(event.waited);
      expect(w.puts, path).toHaveLength(1);
    }
  });
});

describe("charter B (B2) — a cache that refuses the write cannot hurt the visitor", () => {
  const ASSET = "/assets/index-BjE2Pn3J.js";
  const LOGO = "/omkar-logo-512.webp";

  it("still serves a freshly fetched bundle, and waitUntil does not reject", async () => {
    const fresh = res("bundle");
    const w = loadWorker({ fetchImpl: vi.fn(() => Promise.resolve(fresh)), putRejects: true });
    const event = w.fire(req(ASSET));
    expect(await event.response).toBe(fresh);
    // An unhandled rejection in a worker is a console error the visitor never
    // caused; the catch lives inside store() so it cannot escape here.
    await expect(Promise.all(event.waited)).resolves.toBeDefined();
    expect(w.puts).toHaveLength(0);
  });

  it("still serves the cached mark when the revalidation cannot be stored", async () => {
    const stale = res("cached-mark");
    const w = loadWorker({
      cached: { [LOGO]: stale },
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-mark"))),
      putRejects: true,
    });
    const event = w.fire(req(LOGO));
    expect(await event.response).toBe(stale);
    await expect(Promise.all(event.waited)).resolves.toBeDefined();
    expect(w.map.get(`${ORIGIN}${LOGO}`)).toBe(stale); // the old copy survives
  });

  it("still serves a document when the write fails", async () => {
    const fresh = res("shell");
    const w = loadWorker({ fetchImpl: vi.fn(() => Promise.resolve(fresh)), putRejects: true });
    const event = w.fire(req("/index.html"));
    expect(await event.response).toBe(fresh);
    await expect(Promise.all(event.waited)).resolves.toBeDefined();
  });

  it("stores nothing at all when the response was not ok", async () => {
    const w = loadWorker({ fetchImpl: vi.fn(() => Promise.resolve(res("nope", false))) });
    const event = w.fire(req("/index.html"));
    await event.response;
    expect(event.waited).toHaveLength(0); // no write was started, so none to keep alive
    await new Promise((r) => setTimeout(r, 0));
    expect(w.puts).toHaveLength(0);
  });
});

/* ---- Charter B (B6): bounded eviction -------------------------------------

   The defect was that nothing ever removed an entry, so every content-hashed
   bundle from every deploy accumulated in one cache until the browser's own
   quota logic discarded the whole origin — taking the precached shell with it
   and breaking the "first offline visit works" promise this file exists to
   keep.

   What these tests prove, and the one thing they cannot: the policy is
   deterministic and the shell is not what pays for it. They run the worker
   against a fake Cache Storage whose `keys()` yields insertion order, which is
   the contract the real API gives. No browser is involved, so nothing here
   demonstrates a real quota being avoided — only that the worker's own
   bookkeeping stays inside the documented bound. */
describe("charter B (B6) — eviction stays inside a documented bound", () => {
  /* The bound is restated here rather than imported, on purpose: sw.js is a
     classic script with no exports, so the test parses the numbers out of the
     source and compares them to its own copy. Changing the policy therefore
     fails a test until the documentation and the expectation are changed
     together — a silent bound change is exactly the kind of thing that should
     not be silent. */
  const MAX_ASSET_ENTRIES = 12;
  const MAX_TOTAL_ENTRIES = 48;
  const PROTECTED = [
    "/",
    "/index.html",
    "/omkar-logo-220.webp",
    "/omkar-logo-512.webp",
    "/icon-192.png",
  ];
  const NEW_ASSET = "/assets/index-NEWHASH.js";
  const build = (n) => `/assets/index-build${String(n).padStart(2, "0")}.js`;

  const bound = (name) => Number(new RegExp(`const ${name} = (\\d+);`).exec(src)[1]);
  const has = (w, path) => w.map.has(`${ORIGIN}${path}`);
  const paths = (w) => Array.from(w.map.keys(), (u) => u.slice(ORIGIN.length));

  /** Fetch an uncached hashed asset, which is what makes /assets/ grow. */
  async function storeNewAsset(w, path = NEW_ASSET) {
    const event = w.fire(req(path));
    await event.response;
    await Promise.all(event.waited);
    return event;
  }

  it("pins the two numbers the source documents", () => {
    expect(bound("MAX_ASSET_ENTRIES")).toBe(MAX_ASSET_ENTRIES);
    expect(bound("MAX_TOTAL_ENTRIES")).toBe(MAX_TOTAL_ENTRIES);
    // The policy has to be written down where the next reader will find it.
    expect(src).toContain("THE BOUND, STATED");
    expect(src).toContain("WHAT IS NEVER EVICTED");
  });

  it("does not bump the cache version to get its answer", () => {
    // The owner's instruction for this batch, restated as a guard: bumping the
    // name would discard every visitor's warm cache, which is the opposite of
    // the fix. Eviction happens INSIDE omkar-cache-v5.
    expect(src).toContain('const CACHE = "omkar-cache-v5"');
    // And there is still exactly one cache name in the file — no second cache
    // introduced to rotate between, which would be a bump by another route.
    expect(src.match(/const CACHE = /g)).toHaveLength(1);
  });

  it("evicts the superseded builds and keeps the newest ones", async () => {
    const seeded = {};
    for (let n = 1; n <= MAX_ASSET_ENTRIES + 3; n += 1) seeded[build(n)] = res(`build-${n}`);
    const w = loadWorker({
      cached: seeded,
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-bundle"))),
    });

    await storeNewAsset(w);

    // Fifteen seeded builds plus the new one is sixteen; four oldest go.
    for (let n = 1; n <= 4; n += 1) expect(has(w, build(n)), `build ${n}`).toBe(false);
    for (let n = 5; n <= MAX_ASSET_ENTRIES + 3; n += 1) {
      expect(has(w, build(n)), `build ${n}`).toBe(true);
    }
    expect(has(w, NEW_ASSET)).toBe(true);
    expect(paths(w).filter((p) => p.startsWith("/assets/"))).toHaveLength(MAX_ASSET_ENTRIES);
  });

  it("never evicts the precached shell, even when it is the oldest thing there", async () => {
    const seeded = {};
    // Seeded FIRST, so the shell is the oldest content in the cache — the worst
    // case for an oldest-first policy, and the one that would silently cost the
    // offline guarantee.
    for (const path of PROTECTED) seeded[path] = res("shell");
    for (let n = 1; n <= MAX_ASSET_ENTRIES + 3; n += 1) seeded[build(n)] = res(`build-${n}`);
    const w = loadWorker({
      cached: seeded,
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-bundle"))),
    });

    await storeNewAsset(w);

    for (const path of PROTECTED) expect(has(w, path), `protected ${path}`).toBe(true);
    expect(w.map.size).toBe(PROTECTED.length + MAX_ASSET_ENTRIES);
  });

  it("keeps the whole cache inside the total bound, shell included", async () => {
    const seeded = {};
    for (const path of PROTECTED) seeded[path] = res("shell");
    for (let n = 1; n <= 60; n += 1) seeded[`/gallery/photo-${n}.jpg`] = res(`photo-${n}`);
    const w = loadWorker({
      cached: seeded,
      fetchImpl: vi.fn(() => Promise.resolve(res("page"))),
    });

    // A document fetch goes down the default network-first path and is stored,
    // which is where the whole-cache bound has to bite.
    const event = w.fire(req("/some/deep/page"));
    await event.response;
    await Promise.all(event.waited);

    expect(w.map.size).toBeLessThanOrEqual(MAX_TOTAL_ENTRIES);
    for (const path of PROTECTED) expect(has(w, path), `protected ${path}`).toBe(true);
    // The newest gallery photos are the ones a visitor is still looking at.
    expect(has(w, "/gallery/photo-60.jpg")).toBe(true);
    expect(has(w, "/gallery/photo-1.jpg")).toBe(false);
  });

  it("does no eviction work at all while the cache is under the bound", async () => {
    const w = loadWorker({
      cached: { [build(1)]: res("b1"), [build(2)]: res("b2") },
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-bundle"))),
    });

    await storeNewAsset(w);

    expect(w.cache.delete).not.toHaveBeenCalled();
    expect(w.map.size).toBe(3);
  });

  it("does not prune on a cache hit, because a hit adds nothing", async () => {
    const seeded = {};
    for (const path of PROTECTED) seeded[path] = res("shell");
    seeded[build(1)] = res("b1");
    const w = loadWorker({ cached: seeded, fetchImpl: vi.fn() });

    const event = w.fire(req(build(1)));
    await event.response;

    // Nothing was written, so nothing grew, so there is nothing to trim — and
    // enumerating the cache on every hit would be pure overhead.
    expect(event.waited).toHaveLength(0);
    expect(w.cache.keys).not.toHaveBeenCalled();
    expect(w.cache.delete).not.toHaveBeenCalled();
  });

  it("evicts by metadata only and never reads a cached body", async () => {
    const seeded = {};
    for (let n = 1; n <= MAX_ASSET_ENTRIES + 5; n += 1) seeded[build(n)] = res(`build-${n}`);
    const w = loadWorker({
      cached: seeded,
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-bundle"))),
    });

    await storeNewAsset(w);

    expect(w.cache.delete).toHaveBeenCalled();
    // Deciding what to keep by parsing bundles would mean reading megabytes on
    // every write. The policy is age, so no body is touched.
    expect(w.bodyReads).toEqual([]);
  });

  it("keeps a dynamic chunk that the document never names — the rejected strategy", async () => {
    /* The cleverer policy was measured and thrown away: read the cached
       /index.html, keep only the /assets/ files it names, delete the rest as
       provably superseded. The real build names index-*.css and index-*.js
       ONLY — AdminApp-*.js and dist-*.js are dynamic imports that appear
       nowhere in the HTML. That policy would have deleted the admin panel's
       chunk and the shared vendor chunk out from under a working app.

       This test exists so the rejection survives the next refactor: a prune
       runs here, and both chunks are still there afterwards. */
    const seeded = { "/index.html": res("document") };
    seeded["/assets/index-CURRENT.js"] = res("entry");
    seeded["/assets/AdminApp-CURRENT.js"] = res("admin-chunk");
    seeded["/assets/dist-CURRENT.js"] = res("vendor-chunk");
    const w = loadWorker({
      cached: seeded,
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-bundle"))),
    });

    await storeNewAsset(w);

    expect(w.cache.keys).toHaveBeenCalled(); // a prune really did run
    expect(has(w, "/assets/AdminApp-CURRENT.js")).toBe(true);
    expect(has(w, "/assets/dist-CURRENT.js")).toBe(true);
    expect(has(w, "/assets/index-CURRENT.js")).toBe(true);
  });

  it("prunes on the stale-while-revalidate path too, under the same waitUntil", async () => {
    const seeded = {};
    for (let n = 1; n <= MAX_ASSET_ENTRIES + 4; n += 1) seeded[build(n)] = res(`build-${n}`);
    seeded["/icon-192.png"] = res("mark");
    const w = loadWorker({
      cached: seeded,
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-mark"))),
    });

    // A precached image takes the SWR branch: served from cache, refreshed in
    // the background, and the refresh is where the write — and the prune — live.
    const event = w.fire(req("/icon-192.png"));
    await event.response;
    await Promise.all(event.waited);

    expect(w.cache.delete).toHaveBeenCalled();
    expect(has(w, "/icon-192.png")).toBe(true); // protected, and just refreshed
    expect(has(w, build(1))).toBe(false);
  });

  it("survives a cache that cannot be enumerated", async () => {
    const w = loadWorker({
      cached: { [build(1)]: res("b1") },
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-bundle"))),
      keysRejects: true,
    });

    const event = await storeNewAsset(w);

    // The response the visitor is reading must not depend on housekeeping, and
    // the rejection must not escape the promise handed to waitUntil — in a
    // worker that is a console error the visitor never caused.
    expect((await event.response).label).toBe("fresh-bundle");
    expect(w.puts).toContain(`${ORIGIN}${NEW_ASSET}`);
    await Promise.all(event.waited); // resolves rather than rejecting
  });

  it("survives a cache that refuses to delete", async () => {
    const seeded = {};
    for (let n = 1; n <= MAX_ASSET_ENTRIES + 3; n += 1) seeded[build(n)] = res(`build-${n}`);
    const w = loadWorker({
      cached: seeded,
      fetchImpl: vi.fn(() => Promise.resolve(res("fresh-bundle"))),
      deleteRejects: true,
    });

    const event = await storeNewAsset(w);

    expect((await event.response).label).toBe("fresh-bundle");
    await Promise.all(event.waited); // every delete caught, nothing escapes
    // Nothing was removed, so the cache is still over the bound. That is the
    // correct outcome: an unenforceable bound degrades to today's behaviour
    // rather than to a broken page.
    expect(w.map.size).toBe(MAX_ASSET_ENTRIES + 4);
  });

  it("does not discard the warm cache on activation", async () => {
    const seeded = { "/index.html": res("shell"), [build(1)]: res("b1") };
    const w = loadWorker({ cached: seeded, fetchImpl: vi.fn() });
    const event = { waited: [], waitUntil(p) { this.waited.push(p); } };

    w.listeners.get("activate")(event);
    await Promise.all(event.waited);

    // Activation still removes OTHER cache names, and still leaves this one
    // completely alone — the brief for this batch forbids trading a bound for
    // an indiscriminate wipe on every deploy.
    expect(w.caches.delete).not.toHaveBeenCalled();
    expect(has(w, "/index.html")).toBe(true);
    expect(has(w, build(1))).toBe(true);
  });
});
