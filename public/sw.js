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
              if (response && response.ok) {
                const copy = response.clone();
                caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
              }
              return response;
            })
            .catch(() =>
              caches.match("/index.html").then((c) => c || Response.error())
            )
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
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return response;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(refresh);
          return cached;
        }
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
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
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

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((list) => {
        for (const client of list) {
          if ("focus" in client) {
            if ("navigate" in client) client.navigate(url);
            return client.focus();
          }
        }
        return self.clients.openWindow(url);
      })
  );
});
