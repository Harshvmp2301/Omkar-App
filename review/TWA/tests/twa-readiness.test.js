/**
 * TWA / Google Play publishing-readiness guards.
 *
 * SCOPE — deliberately narrow. This repository already guards most of the
 * manifest and the whole service worker, and duplicating those assertions here
 * would only create a second place for them to drift:
 *
 *   tests/manifest-icons.test.js   icon files, real PNG IHDR dimensions vs the
 *                                  manifest's claims, purpose vocabulary, the
 *                                  180x180 apple-touch-icon
 *   tests/round46-pwa.test.js      id, start_url, scope, icons.length, the
 *                                  www/apex redirect rules
 *   tests/round50-ios.test.js:14   viewport-fit=cover
 *   tests/round66-client-cuts.test.jsx:115   the installed app's name
 *   tests/round82-sw-caching.test.js:259     a NAVIGATION that fails offline
 *                                  still resolves to the cached shell
 *   tests/style-guards.test.js:40  icon paths, maskable entry
 *
 * What is NOT guarded anywhere, and is therefore what this file covers:
 *   1. index.html actually links the manifest
 *   2. /.well-known/assetlinks.json — existence and the exact shape Google's
 *      Digital Asset Links verifier requires
 *   3. the two Google Play policy pages, /privacy and /account-deletion
 *   4. no fetchable http:// URL anywhere in the shipped surface
 *   5. no install banner that would fight the TWA's own chrome
 *   6. the error fallback offers a way back to the hub, which matters because a
 *      TWA hides the browser toolbar
 *
 * Assertions 2, 3 and 6 fail on the pre-fix tree. That is the point.
 *
 * Deliberately ABSENT: a short_name length assertion. Play's launcher guidance
 * is <=12 characters and "Omkar Samithi" is 13, but round 66 records an
 * explicit ruling that the installed app wears the full name and not the bare
 * "Omkar" the launcher showed, pinned at round66-client-cuts.test.jsx:115.
 * Reversing that is the owner's decision, not a test's. See
 * review/TWA/OPTIONAL-decisions/.
 *
 * No new dependencies. PNG dimensions are read from bytes 16..23 of IHDR.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The house conversion. join() normalises, so the trailing separator that
// fileURLToPath leaves on a directory URL is handled here rather than by
// slicing string lengths — see tests/portability-guards.test.js.
const root = fileURLToPath(new URL("..", import.meta.url));
const at = (...parts) => join(root, ...parts);

/** Read a text file, folding CRLF so no assertion depends on the checkout's line endings. */
function text(...parts) {
  return readFileSync(at(...parts), "utf8").replace(/\r\n/g, "\n");
}

/** Markup with HTML comments removed, so prose that names a tag is not read as one. */
function markup(...parts) {
  return text(...parts).replace(/<!--[\s\S]*?-->/g, "");
}

const indexHtml = markup("index.html");

/* ------------------------------------------------------------------------- */

describe("TWA: index.html links the manifest", () => {
  it("renders <link rel=manifest> inside <head>", () => {
    const headEnd = indexHtml.indexOf("</head>");
    expect(headEnd, "index.html has no </head>").toBeGreaterThan(-1);
    const head = indexHtml.slice(0, headEnd);
    expect(head).toMatch(/<link[^>]+rel=["']manifest["'][^>]*>/);
  });

  it("points it at a file that exists, at a root-relative URL", () => {
    const m = indexHtml.match(/<link[^>]+rel=["']manifest["'][^>]+href=["']([^"']+)["']/);
    expect(m, "the manifest link carries no href").not.toBe(null);
    expect(m[1].startsWith("/"), `${m[1]} is not root-relative`).toBe(true);
    expect(m[1]).not.toMatch(/^https?:/);
    expect(existsSync(at("public", m[1].replace(/^\//, ""))), `missing public${m[1]}`).toBe(true);
  });

  it("serves it as a manifest, not as octet-stream", () => {
    const vercel = JSON.parse(text("vercel.json"));
    const rule = vercel.headers.find((h) => h.source === "/manifest.webmanifest");
    expect(rule, "vercel.json has no header rule for the manifest").toBeTruthy();
    const ct = rule.headers.find((h) => h.key === "Content-Type");
    expect(ct).toBeTruthy();
    expect(["application/manifest+json", "application/json"]).toContain(ct.value);
  });
});

describe("TWA: digital asset links", () => {
  const rel = ["public", ".well-known", "assetlinks.json"];
  const read = () => JSON.parse(text(...rel));

  it("ships public/.well-known/assetlinks.json", () => {
    expect(existsSync(at(...rel)), "public/.well-known/assetlinks.json is absent").toBe(true);
    expect(statSync(at(...rel)).size).toBeGreaterThan(0);
  });

  it("is a JSON array carrying the exact relation Google's verifier requires", () => {
    const links = read();
    expect(Array.isArray(links)).toBe(true);
    expect(links.length).toBeGreaterThan(0);
    for (const entry of links) {
      expect(entry.relation).toEqual(["delegate_permission/common.handle_all_urls"]);
      expect(entry.target.namespace).toBe("android_app");
    }
  });

  it("names a real Android package, not a placeholder", () => {
    for (const entry of read()) {
      const pkg = entry.target.package_name;
      expect(typeof pkg).toBe("string");
      expect(pkg, "still a placeholder").not.toMatch(/REPLACE_ME|TODO|CHANGEME/i);
      expect(pkg, "not a reverse-domain id").toMatch(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/);
    }
  });

  it("carries a real SHA-256 signing-certificate fingerprint", () => {
    // 32 colon-separated uppercase hex pairs — 95 characters.
    const FP = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
    for (const entry of read()) {
      const fps = entry.target.sha256_cert_fingerprints;
      expect(Array.isArray(fps)).toBe(true);
      expect(fps.length).toBeGreaterThan(0);
      for (const fp of fps) {
        expect(fp, `bad shape: ${fp}`).toMatch(FP);
        expect(fp.length).toBe(95);
        // Rejects an all-zero or single-digit filler that still matches the shape.
        expect(new Set(fp.replace(/:/g, "")).size, "fingerprint looks like filler")
          .toBeGreaterThan(2);
      }
    }
  });

  it("is not intercepted by any redirect rule in vercel.json", () => {
    const vercel = JSON.parse(text("vercel.json"));
    const target = "/.well-known/assetlinks.json";
    for (const rule of vercel.redirects ?? []) {
      // A catch-all source would match the well-known path; only a host
      // condition keeps it from firing on the canonical host.
      const catchesAll = rule.source === "/:path*" || rule.source === "/(.*)";
      if (!catchesAll) continue;
      const hosts = (rule.has ?? []).filter((h) => h.type === "host").map((h) => h.value);
      expect(
        hosts.length,
        `${rule.source} -> ${rule.destination} would hijack ${target} on every host`,
      ).toBeGreaterThan(0);
      expect(hosts).not.toContain("omkarsamithi.com");
      expect(hosts).not.toContain("www.omkarsamithi.com");
    }
  });
});

describe("TWA: Google Play policy pages", () => {
  const pages = ["public/privacy/index.html", "public/account-deletion/index.html"];

  it.each(pages)("%s exists and is a standalone document", (page) => {
    expect(existsSync(at(...page.split("/"))), `${page} is absent — the URL would 404`).toBe(true);
    const html = markup(...page.split("/"));
    expect(html).toMatch(/<!DOCTYPE html>/i);
    expect(html).toMatch(/<html[^>]+lang=/i);
    expect(html).toMatch(/name=["']viewport["']/);
  });

  it.each(pages)("%s carries no inline script, so the vercel.json CSP hashes hold", (page) => {
    // index.html pins four sha256 sources. Adding an inline script anywhere
    // the CSP reaches without recomputing them breaks the page.
    expect(markup(...page.split("/"))).not.toMatch(/<script/i);
  });

  it.each(pages)("%s names a real contact address, not a placeholder", (page) => {
    const html = markup(...page.split("/"));
    expect(html).toMatch(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
    expect(html).not.toMatch(/REPLACE_WITH_CONTACT_EMAIL/);
    expect(html).not.toMatch(/REPLACE_WITH_DATE/);
  });

  it.each(pages)("%s offers a way back to /, since a TWA hides the toolbar", (page) => {
    expect(markup(...page.split("/"))).toMatch(/href=["']\/["']/);
  });

  it("makes the deletion route discoverable from the privacy policy", () => {
    expect(markup("public", "privacy", "index.html")).toMatch(
      /href=["']\/account-deletion["']/,
    );
  });

  it("keeps both routes inside the manifest scope", () => {
    const manifest = JSON.parse(text("public", "manifest.webmanifest"));
    expect(manifest.scope).toBe("/");
    for (const route of ["/privacy", "/account-deletion"]) {
      expect(route.startsWith(manifest.scope), `${route} escapes scope`).toBe(true);
    }
  });

  it("serves them as filesystem hits, which need no SPA rewrite", () => {
    // vercel.json has no rewrites key, so a bare /privacy route would depend on
    // an implicit framework fallback. A directory index does not.
    const vercel = JSON.parse(text("vercel.json"));
    expect(vercel.cleanUrls).toBe(true);
    for (const dir of ["privacy", "account-deletion"]) {
      expect(existsSync(at("public", dir, "index.html")), `public/${dir}/index.html`).toBe(true);
    }
  });
});

describe("TWA: no mixed content in the shipped surface", () => {
  // XML and SVG namespace identifiers are URIs, not fetches. Matched by EXACT
  // host: a prefix allowlist would also admit http://www.w3.org.evil.com.
  const NAMESPACE_HOST_ALLOWLIST = ["www.sitemaps.org", "www.w3.org"];

  function findInsecureUrls(relPath) {
    const hits = [];
    text(...relPath.split("/"))
      .split("\n")
      .forEach((line, i) => {
        const re = /http:\/\/([a-z0-9.-]+)/gi;
        let m;
        while ((m = re.exec(line)) !== null) {
          const host = m[1].toLowerCase();
          if (NAMESPACE_HOST_ALLOWLIST.includes(host)) continue;
          const before = line.slice(0, m.index);
          if (/<!--|(^|[^:])\/\/|^\s*\*|^\s*#/.test(before)) continue; // prose
          hits.push(`${relPath}:${i + 1}: http://${host}`);
        }
      });
    return hits;
  }

  const SURFACE = [
    "index.html",
    "vercel.json",
    "public/sw.js",
    "public/sitemap.xml",
    "public/robots.txt",
    "public/manifest.webmanifest",
    "public/privacy/index.html",
    "public/account-deletion/index.html",
    "src/App.jsx",
    "src/main.jsx",
    "src/styles.css",
    "src/utils/submitForm.js",
    "src/utils/supabase.js",
    "src/admin/client.js",
  ];

  it("scans real files, so the sweep cannot pass vacuously", () => {
    const present = SURFACE.filter((f) => existsSync(at(...f.split("/"))));
    expect(present.length).toBeGreaterThan(8);
  });

  it("has no fetchable http:// URL", () => {
    const present = SURFACE.filter((f) => existsSync(at(...f.split("/"))));
    expect(present.flatMap(findInsecureUrls)).toEqual([]);
  });

  it("catches a real one, so the assertion above is not vacuous", () => {
    // The scanner is exercised on a string it must reject: without this, an
    // allowlist that swallowed everything would still report a clean tree.
    const probe = (line) => {
      const re = /http:\/\/([a-z0-9.-]+)/gi;
      const m = re.exec(line);
      return m && !NAMESPACE_HOST_ALLOWLIST.includes(m[1].toLowerCase());
    };
    expect(probe('fetch("http://api.example.com/x")')).toBe(true);
    expect(probe('fetch("http://www.w3.org.evil.com/x")')).toBe(true);
    expect(probe('xmlns="http://www.w3.org/2000/svg"')).toBe(false);
  });
});

describe("TWA: no install banner fighting the TWA chrome", () => {
  it("suppresses any install prompt inside a standalone display", () => {
    const sources = ["index.html", "src/App.jsx", "src/main.jsx", "src/utils/push.js"]
      .filter((f) => existsSync(at(...f.split("/"))))
      .map((f) => text(...f.split("/")))
      .join("\n");
    // Nothing to suppress if the app never captures the prompt. If it ever
    // does, it must check the display mode and the Android TWA referrer, or the
    // banner appears inside an installed app that has no browser UI to install
    // from.
    if (!/beforeinstallprompt/.test(sources)) return;
    expect(sources).toMatch(/display-mode:\s*standalone/);
    expect(sources).toMatch(/android-app:\/\//);
  });

  it("already detects the installed display mode, which a TWA reports", () => {
    const push = text("src", "utils", "push.js");
    expect(push).toMatch(/display-mode:\s*standalone/);
  });
});

describe("TWA: the error fallback is escapable without a browser toolbar", () => {
  const boundary = text("src", "components", "ErrorBoundary.jsx");

  it("renders a recovery control", () => {
    expect(boundary).toMatch(/<button/);
  });

  it("offers a route back to the hub, not only a reload of the failing view", () => {
    // Routing is fragment-based (#/hub, #/events, #/gallery, #/about, #/admin),
    // so the pathname is always "/" and a bare reload re-enters the same view
    // that just threw. In a browser the toolbar offers an escape; in a TWA it
    // does not, so the fallback has to provide one.
    const resetsToHub = /location\.hash\s*=\s*["']#\/hub["']/.test(boundary);
    const reloads = /location\.reload\(\)/.test(boundary);
    expect(reloads, "the reload affordance disappeared").toBe(true);
    expect(
      resetsToHub,
      "ErrorBoundary only reloads the view that threw — a TWA user has no way back to the hub",
    ).toBe(true);
  });

  it("keeps the recovery copy bilingual, like the rest of the boundary", () => {
    expect(boundary).toMatch(/[\u0C80-\u0CFF]/); // Kannada block
    expect(boundary).toMatch(/role=["']alert["']/);
  });
});
