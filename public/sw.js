// Minimal offline-first service worker for Omkar Samithi.
// Strategy: network-first (always try the network), cache successful same-origin
// GET responses as a fallback so the app opens offline after the first visit.
// v5 (round 63): the bump is deliberate — activate deletes every older cache,
// purging any pre-v5 copy of an /api/ response the fetch handler once stored.
const CACHE = "omkar-cache-v5";

// Pre-cache the app shell so the FIRST offline visit works (audit E17),
// not only after a second visit.
// The WebP twins are what a retina screen actually paints (see src/App.jsx),
// so the first offline visit needs them too, not only the PNG fallbacks.
const PRECACHE = [
  "/",
  "/index.html",
  "/omkar-logo-220.webp",
  "/omkar-logo-512.webp",
  "/icon-192.png",
];

/* Round 82 (S3): the precached IMAGES, derived from the list above rather than
   repeated, so the two cannot drift and this file never grows a second copy of
   a filename. "/" and "/index.html" are excluded on purpose — they are the
   document, and a document answered from cache is a deploy that never arrives. */
const SWR_ASSETS = PRECACHE.filter((p) => p !== "/" && p !== "/index.html");

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .catch(() => {}) // never block install on a transient asset failure
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Charter B (B2): the one place a response is stored, so all three fetch paths
   below keep the write alive the same way.

   Two of the three writes were floating promises — `caches.open(...).then(c =>
   c.put(...))` started and dropped, with nothing holding the worker open. Once
   the respondWith chain settled the worker could be terminated mid-write and
   the entry silently lost. The two entries that mattered most were exactly the
   two affected: the content-hashed bundle and the document, which are what make
   an offline visit work. The stale-while-revalidate path already knew the rule
   and wrapped its refresh in event.waitUntil; this applies it everywhere.

   The third gap was subtler and is why the write is now its own value rather
   than a side effect inside a larger promise: waiting on a promise that merely
   CONTAINS an unawaited put does not cover the put. The SWR path wrapped
   `refresh`, but `refresh` resolved as soon as its .then returned the response,
   which it did without waiting for the write it had just started. So even the
   path that looked correct was not.

   Returns null when there is nothing worth storing, so no caller has to
   re-derive the ok/clone conditions. The catch is deliberately inside: a write
   that fails — quota, an opaque response, a private-mode refusal — must never
   reach the visitor as a broken response, and must never reject a promise
   handed to waitUntil, because an unhandled rejection in a worker is a console
   error the visitor never caused. */
function store(request, response) {
  if (!response || !response.ok) return null;
  const copy = response.clone();
  return caches
    .open(CACHE)
    .then((cache) => cache.put(request, copy))
    .catch(() => {});
}

/* ---- Charter B (B6): a bound on the cache, and the policy behind it --------

   THE DEFECT. Nothing ever removed an entry. `activate` deletes other cache
   NAMES, and the cache name has not changed, so every same-origin GET this
   worker ever answered successfully is still in there — including every
   content-hashed bundle from every deploy. Vite emits four files per build
   (about 630 kB), so the cache grows by roughly that much per deploy, forever,
   plus whatever gallery images and fonts were fetched along the way.

   WHY THAT ACTUALLY BREAKS SOMETHING. Not slowly. Browsers enforce a storage
   quota per origin, and when it is exceeded they do not evict the newest entry
   — they can discard the WHOLE origin's storage. The line at the top of this
   file promises "the FIRST offline visit works", and that promise is held by
   the five PRECACHE entries. An unbounded cache is how a visitor ends up with
   no cache at all: the app eats its own offline capability by hoarding builds
   nobody can load any more.

   THE BOUND, STATED. Two numbers, both counted in ENTRIES, because the Cache
   API offers no size for an entry without reading its body:

     MAX_ASSET_ENTRIES = 12  /assets/ files kept. A build emits four, so this
                             holds the current deploy plus two before it —
                             enough that a tab left open across one deploy
                             still resolves its own bundle from cache.
     MAX_TOTAL_ENTRIES = 48  every entry in the cache, protected ones included.
                             At roughly 600 kB per deploy's assets this caps
                             the worker's footprint in the low single-digit
                             megabytes, well inside any browser's quota.

   WHAT IS NEVER EVICTED. The five PRECACHE paths — "/", "/index.html" and the
   three precached images. They are the offline guarantee itself; evicting one
   to make room would defeat the purpose of having a bound.

   WHAT IS EVICTED FIRST, AND WHY NOT SOMETHING CLEVERER. The obvious strategy
   is to read the cached /index.html, collect the /assets/ filenames it names,
   and delete every other asset as provably superseded. That was measured and
   REJECTED: the built document names only index-*.css and index-*.js.
   AdminApp-*.js and dist-*.js are dynamic imports, so they appear nowhere in
   the HTML — that strategy would have deleted the admin panel's chunk and the
   shared vendor chunk out from under a working app. "Referenced by the
   document" is not the same as "needed by the app".

   So the rule is age, not reference: oldest-inserted first. `Cache.keys()`
   yields entries in insertion order, which for a cache-first path is also
   first-use order, since a hit never re-inserts. That is a real assumption
   about the engine and it is worth being precise about what rests on it: the
   BOUND does not. If some engine returned an arbitrary order, eviction would
   still stop at the same numbers and still never touch a protected path — only
   the choice of WHICH superseded build to drop would be less accurate. The
   safety property is order-independent; the precision is not.

   An evicted asset is not lost the way an evicted document would be: /assets/
   is cache-first with a network fallback, so a miss re-fetches. The one case
   that cannot recover is a tab left open on a build old enough to have been
   evicted AND undeployed — which is already broken by the deploy itself. */
const MAX_ASSET_ENTRIES = 12;
const MAX_TOTAL_ENTRIES = 48;
const PROTECTED = new Set(PRECACHE);

/**
 * Trim one cache to the documented bound. Returns the results of the deletes,
 * or an empty array when nothing needed removing.
 *
 * Every failure is contained here: `keys()` rejecting, a `delete()` rejecting,
 * a request whose URL will not parse. Pruning is housekeeping that runs after
 * the visitor's response has already been delivered, so the worst outcome
 * allowed is "the cache stayed too big" — never a rejection escaping into a
 * waitUntil, which in a worker is a console error the visitor did not cause.
 */
function prune(cache) {
  return cache.keys().then((keys) => {
    const pathname = (request) => {
      // A key whose URL will not parse is treated as protected: guessing wrong
      // in the other direction would delete something the app still needs.
      try {
        return new URL(request.url).pathname;
      } catch {
        return null;
      }
    };

    const evictable = [];
    const assets = [];
    for (const request of keys) {
      const path = pathname(request);
      if (path === null || PROTECTED.has(path)) continue;
      evictable.push(request);
      if (path.startsWith("/assets/")) assets.push(request);
    }

    const doomed = new Set();

    // (1) The per-deploy bound: drop the oldest builds first, keeping the most
    //     recently inserted MAX_ASSET_ENTRIES of them.
    if (assets.length > MAX_ASSET_ENTRIES) {
      for (const request of assets.slice(0, assets.length - MAX_ASSET_ENTRIES)) {
        doomed.add(request);
      }
    }

    // (2) The whole-cache bound, counting protected entries toward the total
    //     because they cannot be removed to make room.
    let projected = keys.length - doomed.size;
    for (const request of evictable) {
      if (projected <= MAX_TOTAL_ENTRIES) break;
      if (doomed.has(request)) continue;
      doomed.add(request);
      projected -= 1;
    }

    if (doomed.size === 0) return [];
    return Promise.all(
      Array.from(doomed).map((request) => cache.delete(request).catch(() => false))
    );
  });
}

/** Open the live cache and trim it. Never rejects, never throws. */
function pruneCache() {
  return caches
    .open(CACHE)
    .then(prune)
    .catch(() => {});
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Round 63: API calls are not the app shell. The gallery-sync trigger
  // may carry its secret in the query string, so the worker must never
  // store one of those responses (the URL would live on in the cache as
  // the key) and never serve one from cache. Straight to the network,
  // untouched — the endpoint itself answers Cache-Control: no-store.
  if (url.pathname.startsWith("/api/")) return;

  /* Round 82 (S3): network-first for EVERYTHING is right for a document and
     wrong for a file that cannot change under its own name. On a phone it cost
     two things. The mark — the largest element on the first screen, preloaded
     at high priority and already in the cache from the last visit — still
     waited on the network before it could decode, and the flight reads that
     box, so the signature animation started late and then caught up. And the
     content-hashed bundle waited behind the same round trip. Both are answered
     here from the cache when there is one, scoped to the two cases where a
     cached copy provably cannot be the wrong one, and leaving the document, the
     gallery, the fonts and /api/ on the existing path below. The offline
     fallback chain is the same one the site has always had. */

  // Vite writes the content hash into the filename, so a new deploy is a new
  // URL and a cached copy can never be stale. Cache-first, network on a miss.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request)
            .then((response) => {
              const write = store(request, response);
              /* Charter B (B6): the prune rides the SAME promise that is
                 already handed to waitUntil, so the worker stays alive for the
                 housekeeping and the count of waitUntil calls is unchanged.
                 Triggered here because a miss on a content-hashed path is
                 precisely the moment a new build arrived — the only event that
                 makes /assets/ grow. */
              if (write) event.waitUntil(write.then(() => pruneCache()));
              return response;
            })
            /* Charter B (B3) / decision D-2: an honest failure replaces the
               HTML document here. Round 82 made this branch answer with the
               cached /index.html, which was the defect C-3: the browser asked
               for a script or a stylesheet and was handed text/html, and
               vercel.json's X-Content-Type-Options: nosniff then refuses it —
               so the visitor got a MIME-type error in the console instead of a
               clean failure, in the one situation (no cached copy AND no
               network) where HTML was certain to be the wrong answer.

               Response.error() tells the engine the request failed, which is
               the truth, and lets the page's own handling take over. The
               document keeps its own fallback further down, and a NAVIGATION
               still resolves to the cached shell — only the asset path stops
               borrowing it. */
            .catch(() => Response.error())
      )
    );
    return;
  }

  // The precached images are NOT hashed, so plain cache-first would serve a
  // redesigned mark forever. Stale-while-revalidate answers from the cache
  // immediately and refreshes it in the background: one visit of lag on a file
  // that changes rarely, and no deploy left unreachable. waitUntil keeps the
  // worker alive to finish the write after the response has been delivered.
  if (SWR_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const refresh = fetch(request)
          .then(async (response) => {
            const write = store(request, response);
            // Awaited inside `refresh`, so the promise handed to waitUntil
            // below covers the WRITE and not only the fetch. Waiting on a
            // promise that merely contains an unawaited put is the gap B2
            // closes: the old version resolved the moment this .then returned
            // the response, which it did without waiting for its own write.
            if (write) {
              await write;
              /* Charter B (B6): awaited inside `refresh`, which is the promise
                 already handed to waitUntil below — so this prune is covered
                 too, by the same reasoning B2 established for the write. */
              await pruneCache();
            }
            return response;
          })
          .catch(() => null);
        // Kept alive on a MISS as well as on a hit. On a hit the response has
        // already been delivered and nothing else holds the worker open; on a
        // miss `refresh` is still the promise doing the write, and respondWith
        // settling does not keep a worker alive for work outside its chain.
        event.waitUntil(refresh);
        if (cached) return cached;
        return refresh.then(
          (response) => response || caches.match("/index.html").then((c) => c || Response.error())
        );
      })
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        const write = store(request, response);
        /* Charter B (B6): this path stores every same-origin GET it is not
           told to skip — gallery images, fonts, anything the app fetches — so
           it is where the whole-cache bound has to be enforced. Pruning on
           every write rather than only on activate is deliberate: activate
           runs only when THIS FILE changes, which a routine deploy does not
           do, so an activate-only prune would almost never run and the bound
           would be a claim rather than an invariant. */
        if (write) event.waitUntil(write.then(() => pruneCache()));
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => cached || caches.match("/index.html").then((c) => c || Response.error()))
      )
  );
});

/* ---- Web Push (round 29): render whatever the sender encrypted ----------
   The payload is { title, body, url, tag }; anything missing falls back
   gracefully, and a push with no parseable JSON still shows the site's name
   rather than nothing. Clicking opens (or reuses) a window at the url. */
self.addEventListener("push", (event) => {
  /* Round 38: this handler may no longer die quietly. The old fallback read
     event.data.text() INSIDE the catch for a failed .json() — and .text() on
     an undecryptable payload throws too, so the whole async body rejected:
     no notification, no in-tab line, no trace, while the sender honestly
     reported "accepted". Every step below is now guarded. Round 40, at full
     launch, the testing-phase receipt stamp left with the bell panel's
     diagnostic line: the push works, and the guards stay. */
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    try {
      data = { body: event.data ? event.data.text() : "" };
    } catch {
      data = {};
    }
  }
  const title = data.title || "Omkar Samithi";
  const body = data.body || "";

  event.waitUntil(
    (async () => {
      /* Round 33: a visitor looking at the site is told in the tab, by the
         quiet line under the header — ringing their phone on top of that was
         ruled out. So when any window of the site is in front of them, the
         push is handed to those windows instead of shown, and they refresh
         the strip. Same rule as anyClientOpen in src/utils/push-text.js; the
         tests read both copies and fail if they drift. */
      let clients = [];
      let open = false;
      try {
        clients = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        open = clients.some((c) => c.focused || c.visibilityState === "visible");
      } catch {
        open = false;
      }

      if (open) {
        try {
          await Promise.all(
            clients.map((c) => c.postMessage({ type: "omkar:push", title, body }))
          );
        } catch {
          /* a window that went away mid-hand-off; nothing to do */
        }
        return;
      }
      try {
        await self.registration.showNotification(title, {
          body,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag: data.tag || "omkar",
          data: { url: data.url || "/" },
        });
      } catch {
        /* permission revoked or OS refusal: the diag stamp above is the
           only witness, and the panel will show it */
      }
    })()
  );
});

/* ---- Charter B (B1): where a tapped notification is allowed to go --------
   Decision D-1 is internal navigation only, and the reason is that a
   notification is a high-trust tap target: it carries the Samithi's name and
   its icon, so wherever it goes, the visitor has every reason to follow.

   It used to go wherever a third-party feed said. The sender put the blog
   feed's own <link rel="alternate"> href (pollBlog) and a YouTube watch URL
   (pollVideos) straight into the payload, and this handler handed that string
   to client.navigate() and clients.openWindow() with no check at all — no
   scheme check, no origin check. A compromised blog, or simply a post linking
   somewhere unexpected, became a tap that looked like it came from here.

   The sender now derives the destination from the row's KIND, so no
   feed-sourced value is ever put in a payload. This is the SECOND of those
   two layers and the one that actually holds: it sits at the boundary where
   the navigation happens, so it answers for whatever arrives — an outbox row
   written before the change, a payload built by hand, or a future sender that
   forgets. Validating only in the sender would make the worker trust data it
   cannot see the provenance of.

   What actually makes this safe is the LAST step, not the list: the value
   returned is rebuilt from an allowlisted route and this worker's own origin,
   so nothing the input contained is ever forwarded. `parsed.href` is never
   returned. The checks below are early rejections — required by the decision
   that a notification names an internal view or nothing, and worth keeping
   because they state the intent and would become load-bearing the moment
   anyone returned the parsed URL instead of a rebuilt one. Which of them are
   redundant today was measured, not assumed, and is recorded here so nobody
   has to re-derive it:

     - not a string, or empty once trimmed. Load-bearing.
     - any character outside printable ASCII. REDUNDANT for safety, and not for
       the reason it looks like: the WHATWG parser removes every ASCII tab and
       newline from a URL before parsing it, so "java\tscript:alert(1)" arrives
       at `new URL` already reassembled as "javascript:alert(1)" and is caught
       by the scheme check below. Other control characters survive parsing but
       are percent-encoded into the fragment, where the route allowlist refuses
       them. Kept because refusing the whole class early is cheaper to reason
       about than any of that, and because a URL carrying a control character
       is never one this site produced.
     - a leading "//" or "\\" (and the mixed forms). REDUNDANT for safety:
       `new URL("//evil.example/x", origin)` yields origin
       "https://evil.example", which the origin check refuses, and a browser
       normalises "\" to "/" in a special-scheme URL so the backslash forms
       land in the same place. Kept because decision D-1 names
       protocol-relative URLs explicitly, and because relying on the origin
       check to catch them is relying on a normalisation step nobody can see.
     - a scheme that is not http or https. NOT redundant: "blob:" inherits the
       origin of the URL inside it, so `blob:https://omkarsamithi.com/1234`
       passes the origin check and is only stopped by the pathname check after
       it — one layer thinner than it looks. "javascript:", "data:" and
       "file:" all report origin "null" and would be caught twice over.
     - a URL that does not parse. Load-bearing ("http://" throws).
     - a different origin. Load-bearing, and the widest of the checks.
     - a path that is not the app shell. REDUNDANT today, because the pathname
       is discarded when the answer is rebuilt — "/gallery/a.webp" produces
       exactly the same string as the fallback. Kept as the layer that stops
       "blob:" above, and as the one that matters if the rebuild ever changes.
     - a query string, because nothing in the app reads one on a route a
       notification can name (route.js reads location.hash and, separately,
       ?admin=1 for the sign-in callback — neither is a notification target).
       REDUNDANT today for the same reason: search is discarded by the rebuild.
     - a fragment that is not one of the four public tabs. Load-bearing.

   "#/admin" is a real same-origin route and is deliberately NOT accepted: a
   notification should not deep-link a visitor into the dashboard. Everything
   rejected falls back to the front page, which is always safe to open, so a
   malformed payload costs the visitor the deep link and nothing else.

   Every return value is absolute, the fallback included: navigate() resolves
   a relative string against the client's document and openWindow() against
   this script, so the same "/" could be read two ways. One origin, one
   answer, whichever path refused it. */
const HOME_DESTINATION = `${self.location.origin}/`;
/* Mirrors TABS in src/utils/route.js. A guard test reads both files and fails
   if the two lists drift, because a route this worker accepts but the app does
   not implement would land the visitor on the hub while claiming otherwise. */
const PUBLIC_ROUTES = ["hub", "events", "gallery", "about"];

function safeDestination(raw) {
  if (typeof raw !== "string") return HOME_DESTINATION;
  const value = raw.trim();
  if (!value) return HOME_DESTINATION;
  if (/[^\x20-\x7e]/.test(value)) return HOME_DESTINATION;
  if (/^[\\/][\\/]/.test(value)) return HOME_DESTINATION;

  let parsed;
  try {
    parsed = new URL(value, self.location.origin);
  } catch {
    return HOME_DESTINATION;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return HOME_DESTINATION;
  if (parsed.origin !== self.location.origin) return HOME_DESTINATION;
  if (parsed.pathname !== "/" && parsed.pathname !== "/index.html") return HOME_DESTINATION;
  if (parsed.search) return HOME_DESTINATION;

  // "" is the front page; "#/<tab>" is a view. route.js strips an optional
  // slash after the "#" the same way, so "#/hub" and "#hub" mean one thing.
  const route = parsed.hash.replace(/^#\/?/, "");
  if (route && !PUBLIC_ROUTES.includes(route)) return HOME_DESTINATION;

  // Rebuilt from the parts that were just checked, rather than returned as
  // `parsed.href`: a value reassembled from an allowlisted route cannot carry
  // anything the checks above did not inspect, however the input was spelled.
  return `${self.location.origin}/${route ? `#/${route}` : ""}`;
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeDestination(event.notification.data && event.notification.data.url);

  /* Both halves now run inside the ONE promise handed to waitUntil. The
     previous version returned client.focus() alone, which left navigate()'s
     promise orphaned in two ways that both mattered: the worker could be
     terminated before the navigation started, so a tap focused the tab and
     went nowhere; and a navigation the engine refused became an unhandled
     rejection in the worker — a console error the visitor never caused.

     Every rejection here is caught on purpose. Losing a navigation must still
     leave the visitor with a focused window, which is the useful half of the
     click, and losing the focus must still not escape as an unhandled
     rejection. matchAll is guarded too: if it throws there is no window list
     to walk, and opening one is still the right answer. */
  event.waitUntil(
    (async () => {
      let list = [];
      try {
        list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      } catch {
        list = [];
      }
      for (const client of list) {
        if (!("focus" in client)) continue;
        if ("navigate" in client) await client.navigate(url).catch(() => null);
        return client.focus().catch(() => null);
      }
      return self.clients.openWindow(url).catch(() => null);
    })()
  );
});
