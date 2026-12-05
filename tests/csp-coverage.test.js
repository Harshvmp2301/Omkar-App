import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

/* Charter A Phase 2 (CSP) — the policy must permit what the app really loads.

   Round 79 pinned the hard part and it is still true: script-src carries a
   sha256 per executable inline script and no 'unsafe-inline', and that suite
   recomputes the hashes from index.html so the two files cannot drift. This
   file does not repeat that. It covers the half nobody had tested — the
   fetch and image directives — and it does so by DERIVING the required hosts
   from the code that produces them rather than restating a list.

   The defect this exists for: api/gallery-sync.js carries an allow-list of the
   image hosts it will store, and the Content-Security-Policy carried a shorter
   list of the image hosts it would render. Blogger serves photographs from
   lh3, lh4, lh5 and lh6 more or less interchangeably, so the cron — which is
   live and verified running — could write a perfectly legitimate lh5 URL into
   gallery_blog_images and the browser would then refuse to paint it. The
   server said yes, the policy said no, and nothing in the repository connected
   the two. The tests below connect them: widen the allow-list and this suite
   fails until the CSP follows.

   What cannot be tested here, plainly: no browser enforces this file. These
   are string-and-set assertions about a header value. Whether Vercel serves
   the header, and whether a real engine accepts it, needs a deployed request. */

/* CRLF folded to LF on read, the house pattern (navigation-guards.test.js:99).
   Without it a `core.autocrlf=true` checkout breaks every assertion that
   spans a line boundary - and a fence-delimited block regex then matches
   nothing at all, which is how one test in this phase came to fail on the
   owner's machine and in a CRLF tree here. */
const read = (p) =>
  readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const vercelText = read("vercel.json");
const vercel = JSON.parse(vercelText);
const html = read("index.html");
const sync = read("api/gallery-sync.js");
const submitForm = read("src/utils/submitForm.js");
const youtube = read("src/utils/youtube.js");

/* ---- the policy, parsed into directives ---------------------------------- */

const catchAll = vercel.headers.find((h) => h.source === "/(.*)");
const cspHeader = catchAll.headers.find((h) => h.key === "Content-Security-Policy");
const csp = cspHeader.value;

const directives = Object.fromEntries(
  csp
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => {
      const [name, ...sources] = d.split(/\s+/);
      return [name, sources];
    })
);

const imgHosts = directives["img-src"].filter((s) => s.startsWith("https://"));
const connectHosts = directives["connect-src"].filter((s) => s.startsWith("https://"));

/* ---- the server's image-host allow-list, derived ------------------------- */

/* Matched on the bare hostnames, NOT on "googleusercontent.com": this line is a
   regex literal, so in the file the dots are escaped and the substring
   "googleusercontent.com" does not occur. Searching for it found nothing, and
   the derivation below then threw at import time — which fails the whole file
   as a collection error and hides WHICH assertion broke. Everything here
   therefore degrades to an empty value instead of throwing, so the guard test
   in the first describe can report the problem as a test failure. */
const allowLine =
  sync.split("\n").find((l) => l.includes("googleusercontent") && l.includes("blogspot")) ?? "";

// Removing the escapes turns the regex literal back into plain text that can be
// split on its alternation bars.
const plainAllow = allowLine.replace(/\\/g, "");

/** The `blogger|lh3|lh4|lh5|lh6` group in front of `.googleusercontent.com`. */
const googleUserContentGroup = plainAllow.match(/\(([^()]+)\)\.googleusercontent\.com/);
const googleUserContentPrefixes = googleUserContentGroup ? googleUserContentGroup[1].split("|") : [];

/** True when the allow-list accepts a bare `blogspot.com`, i.e. ANY subdomain. */
const anyBlogspotSubdomain = plainAllow.includes("|blogspot.com");

describe("charter A phase 2 (CSP) — img-src permits every host the sync will store", () => {
  it("still finds the allow-list it is derived from", () => {
    // Guards the derivation itself: if gallery-sync's allow-list moves or is
    // rewritten, every assertion below would otherwise pass vacuously against
    // an empty or stale list.
    expect(allowLine, "gallery-sync's image-host allow-list was not found").toBeTruthy();
    expect(googleUserContentPrefixes.length).toBeGreaterThan(1);
  });

  it("covers exactly the googleusercontent hosts the server allows", () => {
    const permitted = imgHosts
      .filter((h) => h.endsWith(".googleusercontent.com"))
      .map((h) => h.replace("https://", "").split(".")[0])
      .sort();
    // Two-way on purpose. A missing host breaks a gallery image in production;
    // an extra one is a widening nobody asked for and should be a decision.
    expect(permitted).toEqual([...googleUserContentPrefixes].sort());
  });

  it("covers any blogspot subdomain when the server allows one", () => {
    expect(anyBlogspotSubdomain).toBe(true);
    // bp.blogspot.com alone is not enough: the allow-list accepts a bare
    // blogspot.com, so omkarsamithi.blogspot.com and any other subdomain can
    // reach the database. bp is kept alongside because round 56 pins it.
    expect(imgHosts).toContain("https://*.blogspot.com");
    expect(vercelText).toContain("https://bp.blogspot.com");
  });

  it("still permits the YouTube thumbnails the shelves render", () => {
    expect(youtube).toContain("i.ytimg.com");
    expect(imgHosts).toContain("https://i.ytimg.com");
  });
});

describe("charter A phase 2 (CSP) — connect-src permits every host the client dials", () => {
  it("lets the YouTube Data API through", () => {
    expect(youtube).toContain("https://www.googleapis.com/youtube/v3/");
    expect(connectHosts).toContain("https://www.googleapis.com");
  });

  it("lets the database through, named by its real project host", () => {
    // The ref is hardcoded in this header and in the repository's own docs; the
    // client reads it from VITE_SUPABASE_URL at build time. If the two ever
    // disagree, every gallery and message read fails closed.
    const supabaseHost = connectHosts.find((h) => h.endsWith(".supabase.co"));
    expect(supabaseHost, "no Supabase host in connect-src").toBeTruthy();
    const ref = supabaseHost.replace("https://", "").split(".")[0];
    expect(ref).toMatch(/^[a-z]{20}$/);
    /* The invariant that matters: the policy names the SAME project the rest of
       the repository names. A stale ref here fails every gallery and message
       read closed, and it is invisible in a build because nothing type-checks a
       header string.

       This used to cross-check TRANSFER-NOTES.md. That file is NOT tracked in
       the authoritative repository, so the assertion only ever passed in the
       sandbox that happened to contain it — a fresh checkout of the delivered
       patch failed the test for a reason that had nothing to do with the CSP.
       A test that depends on an untracked file is not a test of the repository.
       These two sources are tracked, and both pin the same host independently:
       round45 pins the connect-src prefix verbatim, migration-0004 names the
       project it was written against. */
    for (const source of ["tests/round45-csp-ga.test.js", "tests/migration-0004.test.js"]) {
      expect(read(source), `${source} no longer names the project ref`).toContain(ref);
    }
  });

  it("permits the notification webhook providers submitForm documents", () => {
    /* VITE_FORM_ENDPOINT is an optional client-side POST to "Formspree, Google
       Apps Script, SheetDB — any CORS-enabled JSON webhook". None of those
       hosts was in connect-src, so enabling the variable would have produced a
       CSP violation, notifyWebhook would have resolved {ok:false}, and the
       contact form would have quietly fallen back to mailto while looking
       correctly configured. The three documented providers are named here so
       the documented feature can actually be switched on.

       Apps Script needs two hosts: script.google.com answers the POST with a
       302 to script.googleusercontent.com, which is where the body comes from.

       If the owner uses a different provider, this list and the header must
       both change — the assertion below is what makes that visible. */
    expect(submitForm).toContain("Formspree");
    expect(submitForm).toContain("Google Apps");
    expect(submitForm).toContain("SheetDB");
    expect(connectHosts).toContain("https://formspree.io");
    expect(connectHosts).toContain("https://script.google.com");
    expect(connectHosts).toContain("https://script.googleusercontent.com");
    expect(connectHosts).toContain("https://api.sheetdb.io");
  });

  it("keeps the analytics hosts the GA loader beacons to", () => {
    expect(html).toContain("https://www.googletagmanager.com/gtag/js");
    expect(connectHosts).toContain("https://www.google-analytics.com");
  });
});

describe("charter A phase 2 (CSP) — the hardening that must not regress", () => {
  it("never allows unsafe-inline or unsafe-eval for scripts", () => {
    expect(directives["script-src"]).not.toContain("'unsafe-inline'");
    expect(directives["script-src"]).not.toContain("'unsafe-eval'");
    // Nothing anywhere in the policy may reintroduce eval: no shipped source
    // calls eval or new Function, so allowing it would be pure surface.
    expect(csp).not.toContain("unsafe-eval");
  });

  it("keeps style-src's 'unsafe-inline', and says why it is still needed", () => {
    // Deliberate and load-bearing: React writes inline style attributes, and
    // App.jsx sets --header-h on the root element from a measured offsetHeight.
    // A hash-or-nonce scheme for styles would break both. Recorded here so it
    // reads as a decision rather than an oversight.
    expect(directives["style-src"]).toContain("'unsafe-inline'");
  });

  it("frames only itself, in the modern directive as well as the legacy header", () => {
    // X-Frame-Options: SAMEORIGIN was already present. frame-ancestors is the
    // CSP3 equivalent and wins in browsers that support both; carrying only the
    // legacy header leaves clickjacking protection undefined where it is
    // ignored.
    expect(directives["frame-ancestors"]).toEqual(["'self'"]);
    const xfo = catchAll.headers.find((h) => h.key === "X-Frame-Options");
    expect(xfo.value).toBe("SAMEORIGIN");
  });

  it("keeps the directives that close the ambient holes", () => {
    expect(directives["object-src"]).toEqual(["'none'"]);
    expect(directives["base-uri"]).toEqual(["'self'"]);
    expect(directives["form-action"]).toEqual(["'self'"]);
    // The worker is same-origin (/sw.js) and the manifest is same-origin too.
    expect(directives["worker-src"]).toEqual(["'self'"]);
    expect(directives["manifest-src"]).toEqual(["'self'"]);
    expect(directives["default-src"]).toEqual(["'self'"]);
  });

  it("has no second, competing policy in a meta tag", () => {
    /* Round 79's hashes are computed for the HEADER policy. A <meta
       http-equiv="Content-Security-Policy"> would be enforced alongside it,
       and because a meta policy cannot carry frame-ancestors and is parsed
       independently, the two could disagree in a way that is very hard to see
       from a bug report. Verified empty at audit time; pinned so it stays that
       way. */
    expect(html).not.toMatch(/http-equiv=["']Content-Security-Policy["']/i);
  });

  it("applies the policy to every path, not a subset", () => {
    expect(cspHeader).toBeTruthy();
    expect(catchAll.source).toBe("/(.*)");
  });
});
