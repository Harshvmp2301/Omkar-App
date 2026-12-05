import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";

/* Charter B (B1) — where a tapped notification goes, tested as BEHAVIOUR.

   The finding (C-1): the sender put the blog feed's own <link rel="alternate">
   href and a YouTube watch URL into the push payload, and public/sw.js handed
   that string to client.navigate() and clients.openWindow() with no scheme
   check and no origin check. A notification carrying the Samithi's name and
   icon could therefore take the visitor anywhere the feed said.

   Decision D-1: internal navigation only. Two layers, both tested here —
   the sender derives the destination from the row's kind, and the worker
   validates whatever actually arrives at the boundary where the navigation
   happens.

   These tests RUN the click handler rather than grep it. sw.js is a classic
   script with no imports, so it is evaluated with `self`, `caches`, `fetch`
   and `Response` handed in as parameters, which shadow the globals — the same
   harness round82-sw-caching.test.js uses for the fetch handler. What is
   asserted is which URL the worker navigates to, and what it does when a
   navigation is refused.

   Limitation, stated plainly: there is no real browser, no real notification
   and no real window client here. This proves the worker's logic. It does not
   prove that iOS Safari, Chrome for Android or WNS behave as the spec says —
   see the report's device-verification section. */

const ORIGIN = "https://omkarsamithi.com";

const swSrc = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const routeSrc = readFileSync(new URL("../src/utils/route.js", import.meta.url), "utf8");
const senderSrc = readFileSync(
  new URL("../supabase/functions/push-send/index.ts", import.meta.url),
  "utf8"
);

/* -------------------------------------------------------------------------- */
/* The harness                                                                */
/* -------------------------------------------------------------------------- */

/** A window client, as the worker sees one. Override any method per test. */
function win(over = {}) {
  return {
    focused: false,
    visibilityState: "hidden",
    focus: vi.fn(() => Promise.resolve()),
    navigate: vi.fn((url) => Promise.resolve({ url })),
    ...over,
  };
}

/**
 * Load the worker with fakes and return a `click()` that dispatches a
 * notificationclick event and collects what the worker did — including every
 * promise it handed to waitUntil, which is what makes the lifecycle testable.
 */
function loadWorker({ clients = [], matchAllRejects = false, openWindowRejects = false } = {}) {
  const listeners = new Map();
  const opened = [];

  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type, fn) => listeners.set(type, fn),
    skipWaiting: vi.fn(),
    clients: {
      claim: vi.fn(() => Promise.resolve()),
      matchAll: vi.fn(() =>
        matchAllRejects
          ? Promise.reject(new Error("no window list"))
          : Promise.resolve(clients)
      ),
      openWindow: vi.fn((url) => {
        opened.push(url);
        return openWindowRejects
          ? Promise.reject(new Error("popup refused"))
          : Promise.resolve({ url, focus: vi.fn(() => Promise.resolve()) });
      }),
    },
    registration: {},
  };

  const cache = {
    match: () => Promise.resolve(undefined),
    put: () => Promise.resolve(),
    addAll: vi.fn(() => Promise.resolve()),
  };
  const caches = {
    open: vi.fn(() => Promise.resolve(cache)),
    match: () => Promise.resolve(undefined),
    keys: vi.fn(() => Promise.resolve([])),
    delete: vi.fn(() => Promise.resolve(true)),
  };

  const run = new Function("self", "caches", "fetch", "Response", swSrc);
  run(self, caches, vi.fn(), Response);

  const click = (data) => {
    const event = {
      notification: { close: vi.fn(), data },
      waited: [],
      waitUntil(p) {
        this.waited.push(p);
      },
    };
    listeners.get("notificationclick")(event);
    return event;
  };

  return { self, click, listeners, opened, cache, caches };
}

/** Run a click to completion and return the URL the worker settled on. */
async function destinationOf(data, opts = {}) {
  const w = loadWorker(opts);
  const event = w.click(data);
  await Promise.all(event.waited);
  if (w.self.clients.openWindow.mock.calls.length) {
    return w.self.clients.openWindow.mock.calls[0][0];
  }
  const navigated = opts.clients && opts.clients[0] && opts.clients[0].navigate;
  return navigated && navigated.mock.calls.length ? navigated.mock.calls[0][0] : null;
}

/* -------------------------------------------------------------------------- */
/* The three files must agree about what a route is                           */
/* -------------------------------------------------------------------------- */

/** Read a flat string array literal out of a source file. */
function listOf(src, name) {
  const m = src.match(new RegExp(`(?:export )?const ${name} = \\[([^\\]]*)\\]`));
  if (!m) throw new Error(`${name} not found`);
  return m[1]
    .split(",")
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

/** Read the sender's kind → destination table out of the TypeScript. */
function senderTable() {
  const m = senderSrc.match(
    /const INTERNAL_DESTINATION: Record<string, string> = \{([\s\S]*?)\n\};/
  );
  if (!m) throw new Error("INTERNAL_DESTINATION not found in the sender");
  const out = {};
  for (const line of m[1].split("\n")) {
    const pair = line.match(/^\s*(\w+):\s*"([^"]*)"/);
    if (pair) out[pair[1]] = pair[2];
  }
  return out;
}

describe("charter B (B1) — the three files agree on what a route is", () => {
  it("the worker's allowlist IS the app's tab list, so neither can drift", () => {
    // A route the worker accepts but the app does not implement would land the
    // visitor on the hub while the notification claimed somewhere else; a tab
    // the app implements but the worker refuses would cost a deep link. Both
    // are invisible without this comparison.
    expect(listOf(swSrc, "PUBLIC_ROUTES")).toEqual(listOf(routeSrc, "TABS"));
  });

  it("the sender only ever names a route the worker will accept", () => {
    const tabs = listOf(routeSrc, "TABS");
    const table = senderTable();
    expect(Object.keys(table).sort()).toEqual(["blog", "custom", "program", "video"]);
    for (const [kind, dest] of Object.entries(table)) {
      const ok = dest === "/" || (dest.startsWith("/#/") && tabs.includes(dest.slice(3)));
      expect(ok, `${kind} → ${dest} is not an internal route`).toBe(true);
    }
  });

  it("the sender no longer forwards a feed-sourced URL into the payload", () => {
    // This is the line that put the blog's own href and a YouTube watch URL
    // into an encrypted notification. It must stay gone.
    expect(senderSrc).not.toContain("String(row.data?.url");
    expect(senderSrc).toContain('const url = INTERNAL_DESTINATION[String(row.kind)] || "/"');
  });

  it("still records the source link and the identifier, so context is not lost", () => {
    // Dropping the external URL as a NAVIGATION target must not mean dropping
    // it as a record: the outbox row keeps the link, and the dedupe column
    // keeps the Blogger post id / videoId forever.
    expect(senderSrc).toContain("data: { url: item.url }");
    expect(senderSrc).toContain("dedupe: item.id");
  });
});

/* -------------------------------------------------------------------------- */
/* The destinations a real notification carries                               */
/* -------------------------------------------------------------------------- */

describe("charter B (B1) — a tap lands on the right view", () => {
  it("a program notification opens the events tab", async () => {
    expect(await destinationOf({ url: "/#/events" })).toBe(`${ORIGIN}/#/events`);
  });

  it("a blog notification opens the gallery, not Blogger", async () => {
    // The sender derives "/#/gallery" from kind="blog"; this is the worker
    // accepting what the sender now sends.
    expect(senderTable().blog).toBe("/#/gallery");
    expect(await destinationOf({ url: "/#/gallery" })).toBe(`${ORIGIN}/#/gallery`);
  });

  it("a video notification opens the content hub, not YouTube", async () => {
    expect(senderTable().video).toBe("/#/hub");
    expect(await destinationOf({ url: "/#/hub" })).toBe(`${ORIGIN}/#/hub`);
  });

  it("a custom notification opens the front page", async () => {
    expect(senderTable().custom).toBe("/");
    expect(await destinationOf({ url: "/" })).toBe(`${ORIGIN}/`);
  });

  it("accepts every public tab, and normalises an absolute same-origin URL", async () => {
    for (const tab of listOf(routeSrc, "TABS")) {
      expect(await destinationOf({ url: `/#/${tab}` })).toBe(`${ORIGIN}/#/${tab}`);
    }
    // The same destination written absolutely resolves to the same place, so
    // an old row or a hand-built payload is not rejected for being verbose.
    expect(await destinationOf({ url: `${ORIGIN}/#/events` })).toBe(`${ORIGIN}/#/events`);
    expect(await destinationOf({ url: `${ORIGIN}/index.html#/events` })).toBe(
      `${ORIGIN}/#/events`
    );
    expect(await destinationOf({ url: `${ORIGIN}` })).toBe(`${ORIGIN}/`);
  });

  it("answers absolutely, because navigate() and openWindow() resolve differently", () => {
    // navigate() parses against the client's document and openWindow() against
    // the worker's script. A relative string would be read two ways — and that
    // applies to the fallback exactly as much as to an accepted route, so the
    // refusal path is origin-derived too rather than a bare "/".
    expect(swSrc).toContain("return `${self.location.origin}/${route ? `#/${route}` : \"\"}`");
    expect(swSrc).toContain("const HOME_DESTINATION = `${self.location.origin}/`");
    expect(swSrc).not.toContain('const HOME_DESTINATION = "/"');
  });
});

/* -------------------------------------------------------------------------- */
/* What must never become a navigation                                        */
/* -------------------------------------------------------------------------- */

describe("charter B (B1) — an external destination is refused", () => {
  const HOME = `${ORIGIN}/`;

  it("refuses the two hosts a notification used to open", async () => {
    expect(
      await destinationOf({ url: "https://omkarfeedback.blogspot.com/2026/12/a-post.html" })
    ).toBe(HOME);
    expect(await destinationOf({ url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" })).toBe(HOME);
  });

  it("refuses any other origin, however it is spelled", async () => {
    for (const bad of [
      "https://evil.example.com/",
      "http://omkarsamithi.com.evil.example/",
      "https://evil.example/#/events",
      "https://OMKARSAMITHI.COM.evil.example/",
    ]) {
      expect(await destinationOf({ url: bad }), bad).toBe(HOME);
    }
  });

  it("refuses a protocol-relative URL, which inherits the scheme and leaves", async () => {
    expect(await destinationOf({ url: "//evil.example/x" })).toBe(HOME);
    expect(await destinationOf({ url: "///evil.example/x" })).toBe(HOME);
  });

  it("refuses the backslash forms, which browsers normalise to slashes", async () => {
    expect(await destinationOf({ url: "\\\\evil.example\\x" })).toBe(HOME);
    expect(await destinationOf({ url: "/\\evil.example/x" })).toBe(HOME);
    expect(await destinationOf({ url: "\\/evil.example/x" })).toBe(HOME);
  });
});

describe("charter B (B1) — a dangerous or malformed destination is refused", () => {
  const HOME = `${ORIGIN}/`;

  it("refuses javascript:, data: and blob:", async () => {
    for (const bad of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      "blob:https://omkarsamithi.com/1234",
      "file:///etc/passwd",
      "vbscript:msgbox(1)",
    ]) {
      expect(await destinationOf({ url: bad }), bad).toBe(HOME);
    }
  });

  it("refuses a scheme hidden behind a character an engine strips later", async () => {
    // Tab, newline and NUL are removed at different stages of URL parsing by
    // different engines, so a check for the literal word can be walked past.
    // Refusing the whole non-printable-ASCII class closes it without needing
    // to know any engine's order.
    for (const bad of [
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "java\rscript:alert(1)",
      "javascript\u0000:alert(1)",
      " javascript:alert(1)",
      "/#/\u0007events",
    ]) {
      expect(await destinationOf({ url: bad }), JSON.stringify(bad)).toBe(HOME);
    }
  });

  it("refuses a URL that does not parse", async () => {
    for (const bad of ["http://", "https://", "not a url at all", "/#/events%", "%zz"]) {
      expect(await destinationOf({ url: bad }), bad).toBe(HOME);
    }
  });

  it("refuses anything that is not a string", async () => {
    for (const bad of [null, undefined, 0, 42, true, {}, [], ["#/events"], () => "/"]) {
      expect(await destinationOf({ url: bad }), String(bad)).toBe(HOME);
    }
    // and a payload with no data at all, or no url in it
    expect(await destinationOf(undefined)).toBe(HOME);
    expect(await destinationOf({})).toBe(HOME);
    expect(await destinationOf({ url: "" })).toBe(HOME);
    expect(await destinationOf({ url: "   " })).toBe(HOME);
  });

  it("refuses a same-origin URL that is not the app shell or a public tab", async () => {
    for (const bad of [
      "/#/admin", // a real route, but a notification must not deep-link the dashboard
      "/#/nope",
      "/admin",
      "/gallery/OJ2026_DSC06494.webp",
      "/sw.js",
      "/#/events?admin=1", // a query nothing reads on a notification route
      "/?admin=1",
      "/index.html?x=1",
    ]) {
      expect(await destinationOf({ url: bad }), bad).toBe(HOME);
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Lifecycle: the half that was orphaned before                               */
/* -------------------------------------------------------------------------- */

describe("charter B (B1) — the navigation is inside the promise the worker lives for", () => {
  it("waitUntil does not settle until the navigation has", async () => {
    // This is the defect, tested directly: navigate() used to be called and
    // its promise dropped, so the worker could be terminated mid-navigation.
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    const client = win({ navigate: vi.fn(() => gate) });
    const w = loadWorker({ clients: [client] });
    const event = w.click({ url: "/#/events" });

    let settled = false;
    const tracked = Promise.all(event.waited).then(() => {
      settled = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(settled).toBe(false); // still holding the worker open for navigate()
    expect(client.navigate).toHaveBeenCalledTimes(1);

    release();
    await tracked;
    expect(settled).toBe(true);
  });

  it("hands exactly one promise to waitUntil, and closes the notification first", async () => {
    const client = win();
    const w = loadWorker({ clients: [client] });
    const event = w.click({ url: "/#/events" });
    expect(event.waited).toHaveLength(1);
    expect(event.notification.close).toHaveBeenCalledTimes(1);
    await Promise.all(event.waited);
  });

  it("a refused navigation does not escape as an unhandled rejection, and focus still happens", async () => {
    // Exactly the case the old unvalidated path produced: navigate() rejecting.
    const client = win({ navigate: vi.fn(() => Promise.reject(new Error("refused"))) });
    const w = loadWorker({ clients: [client] });
    const event = w.click({ url: "/#/events" });

    await expect(Promise.all(event.waited)).resolves.toBeDefined();
    expect(client.navigate).toHaveBeenCalledTimes(1);
    expect(client.focus).toHaveBeenCalledTimes(1); // the useful half survives
  });

  it("a refused focus does not escape either", async () => {
    const client = win({ focus: vi.fn(() => Promise.reject(new Error("gone"))) });
    const w = loadWorker({ clients: [client] });
    await expect(Promise.all(w.click({ url: "/" }).waited)).resolves.toBeDefined();
  });

  it("opens a window when there is none, and refuses to leak a rejection from that either", async () => {
    const w = loadWorker();
    const event = w.click({ url: "/#/gallery" });
    await Promise.all(event.waited);
    expect(w.opened).toEqual([`${ORIGIN}/#/gallery`]);
    expect(w.self.clients.openWindow).toHaveBeenCalledTimes(1);

    const refusing = loadWorker({ openWindowRejects: true });
    await expect(Promise.all(refusing.click({ url: "/#/gallery" }).waited)).resolves.toBeDefined();
  });

  it("falls back to opening a window when matchAll itself fails", async () => {
    const w = loadWorker({ matchAllRejects: true });
    const event = w.click({ url: "/#/events" });
    await expect(Promise.all(event.waited)).resolves.toBeDefined();
    expect(w.opened).toEqual([`${ORIGIN}/#/events`]);
  });

  it("navigates the first window that can be focused, and skips one that cannot", async () => {
    const unusable = { visibilityState: "hidden" }; // no focus, no navigate
    const usable = win();
    const w = loadWorker({ clients: [unusable, usable] });
    await Promise.all(w.click({ url: "/#/events" }).waited);
    expect(usable.navigate).toHaveBeenCalledTimes(1);
    expect(usable.focus).toHaveBeenCalledTimes(1);
    expect(w.self.clients.openWindow).not.toHaveBeenCalled();
  });

  it("still asks for uncontrolled windows, so a tab the worker has not claimed counts", () => {
    const w = loadWorker();
    w.click({ url: "/" });
    expect(w.self.clients.matchAll).toHaveBeenCalledWith({
      type: "window",
      includeUncontrolled: true,
    });
  });
});

/* -------------------------------------------------------------------------- */
/* The checks whose removal no input can reveal                               */
/* -------------------------------------------------------------------------- */

describe("charter B (B1) — the validator's rationale is measured, not assumed", () => {
  it("records the URL-parsing facts the comment in sw.js depends on", () => {
    // Every one of these was run, not read off the spec. If an engine or a
    // Node version ever changes them, the rationale written above the
    // validator is wrong and this test is what says so.
    // The parser removes tab and newline BEFORE resolving the scheme, so the
    // control-character check is not what stops this — the scheme check is.
    expect(new URL("java\tscript:alert(1)", ORIGIN).protocol).toBe("javascript:");
    expect(new URL("java\nscript:alert(1)", ORIGIN).protocol).toBe("javascript:");
    // A protocol-relative URL inherits the scheme but not the origin.
    expect(new URL("//evil.example/x", ORIGIN).origin).toBe("https://evil.example");
    expect(new URL("\\\\evil.example/x", ORIGIN).origin).toBe("https://evil.example");
    // "blob:" inherits the origin of the URL inside it — which is why the
    // scheme check is not redundant in the way the origin check makes others.
    expect(new URL("blob:https://omkarsamithi.com/1234", ORIGIN).origin).toBe(ORIGIN);
    // A control character that is NOT tab or newline survives, percent-encoded
    // into the fragment, where the route allowlist refuses it.
    expect(new URL("/#/\u0007events", ORIGIN).hash).toBe("#/%07events");
    // Malformed input throws rather than resolving to something surprising.
    expect(() => new URL("http://", ORIGIN)).toThrow();
    expect(() => new URL("https://", ORIGIN)).toThrow();
  });
});

describe("charter B (B1) — no rejection rule can be dropped silently", () => {
  /* Five of these checks are redundant for SAFETY today, and the comment above
     safeDestination says which and why: the origin check catches the
     protocol-relative forms, the scheme check catches the tab-reassembled
     "javascript:", and the rebuild from an allowlisted route discards the
     pathname and the query string entirely, so "/gallery/a.webp" and
     "/?admin=1" both produce exactly the fallback string.

     That is precisely why they cannot be tested behaviourally — no input
     distinguishes them, and a test that cannot fail answers nothing. So they
     are pinned by presence instead. The guard is weaker and is meant to look
     it: it proves the rule was not deleted, not that the rule works. What
     proves the validator works is the behavioural suite above, and what makes
     the output safe regardless is the rebuild, pinned last. */
  const RULES = [
    ["not a string", 'if (typeof raw !== "string") return HOME_DESTINATION;'],
    ["empty once trimmed", "if (!value) return HOME_DESTINATION;"],
    [
      "outside printable ASCII",
      'if (/[^\\x20-\\x7e]/.test(value)) return HOME_DESTINATION;',
    ],
    [
      "protocol-relative or backslash-relative",
      'if (/^[\\\\/][\\\\/]/.test(value)) return HOME_DESTINATION;',
    ],
    [
      "unexpected scheme",
      'if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return HOME_DESTINATION;',
    ],
    [
      "external origin",
      "if (parsed.origin !== self.location.origin) return HOME_DESTINATION;",
    ],
    [
      "path that is not the app shell",
      'if (parsed.pathname !== "/" && parsed.pathname !== "/index.html") return HOME_DESTINATION;',
    ],
    ["query string", "if (parsed.search) return HOME_DESTINATION;"],
  ];

  it.each(RULES)("still refuses %s", (_label, line) => {
    expect(swSrc).toContain(line);
  });

  it("still refuses a URL that does not parse, and still trims first", () => {
    expect(swSrc).toContain("parsed = new URL(value, self.location.origin);");
    expect(swSrc).toContain("const value = raw.trim();");
    expect(swSrc).toMatch(/\} catch \{\s*\n\s*return HOME_DESTINATION;/);
  });

  it("rebuilds the answer instead of returning the parsed URL — the step that makes it safe", () => {
    expect(swSrc).toContain('const route = parsed.hash.replace(/^#\\/?/, "");');
    expect(swSrc).toContain("if (route && !PUBLIC_ROUTES.includes(route)) return HOME_DESTINATION;");
    // The single most important negative guard in this file: if this ever
    // appears, every redundant check above becomes load-bearing at once and
    // the reasoning recorded in sw.js is void.
    expect(swSrc).not.toContain("return parsed.href");
    expect(swSrc).not.toContain("return value;");
    expect(swSrc).not.toContain("return raw;");
  });
});

/* -------------------------------------------------------------------------- */
/* What must not change                                                       */
/* -------------------------------------------------------------------------- */

describe("charter B (B1) — the behaviour that was already right stays", () => {
  it("keeps the two strings tests/push.test.js pins", () => {
    expect(swSrc).toContain('addEventListener("notificationclick"');
    expect(swSrc).toContain("clients.openWindow");
  });

  it("leaves the round-33 in-tab hand-off alone", () => {
    // A push arriving while the visitor is looking at the site is posted to
    // the tab instead of shown; that decision is made in the push handler and
    // must not be disturbed by the click handler.
    expect(swSrc).toContain('type: "omkar:push"');
    expect(swSrc).toContain("c.focused || c.visibilityState === \"visible\"");
  });

  it("leaves the push payload shape alone", () => {
    expect(swSrc).toContain('tag: data.tag || "omkar"');
    expect(senderSrc).toContain('JSON.stringify({ title, body, url, tag: "omkar" })');
  });

  it("leaves the sender's programme bodies and dedupe alone", () => {
    expect(senderSrc).toContain("programPush(row.data || {})");
    expect(senderSrc).toContain('/duplicate/i.test(error.message)');
  });
});
