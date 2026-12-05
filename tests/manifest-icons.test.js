import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/* Charter B (B5) — the manifest must describe the artwork it actually ships.

   C-6: `omkar-logo.png` was declared `"sizes": "any"`. In the manifest
   vocabulary "any" does not mean "some unspecified size" — it means the icon
   scales to ANY size without degradation, which is a claim only a vector image
   can make. omkar-logo.png is a 220x220 raster. Telling a browser it is
   infinitely scalable invites it to pick a 220px bitmap for a 512px slot —
   the launcher icon, the install splash, the task switcher — and upscale it.
   The result is a soft icon on exactly the surfaces where the app is judged,
   caused by a single inaccurate string.

   These tests read the real bytes. Every dimension asserted below comes from
   the file's own PNG IHDR chunk, not from a list anyone maintains, so the
   suite fails the moment artwork is replaced without the manifest following —
   in either direction. */

/* WINDOWS PORTABILITY FIX. Deriving this path from the URL object's pathname
   property yields "/C:/Users/..." on Windows, and join() then produced
   "C:\C:\Users\...", so every read below threw ENOENT and vitest reported this
   whole suite as ZERO tests rather than as a failure. fileURLToPath is the
   documented conversion, and it is what this repository already used
   (tests/round39-webpush-vector.test.js:18) before this file deviated from it.
   tests/portability-guards.test.js now fails the build if the variant returns.

   Text read here also folds CRLF to LF, because a core.autocrlf=true checkout
   puts CRLF in every file; binary reads are deliberately left untouched. */
const readText = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const root = fileURLToPath(new URL("..", import.meta.url));
const PUBLIC = join(root, "public");
const manifestPath = join(PUBLIC, "manifest.webmanifest");
const manifestText = readText(manifestPath);

/** The manifest must be JSON, and must be JSON without comments or trailing
    commas: browsers parse it strictly and a stray comma silently costs the
    whole install rather than reporting one. */
const manifest = JSON.parse(manifestText);

/**
 * Real pixel dimensions of a PNG, read from its IHDR chunk.
 *
 * Bytes 16..24 hold width and height as big-endian uint32, immediately after
 * the 8-byte signature and the 4-byte "IHDR" tag. This is the ground truth the
 * manifest's `sizes` string is compared against — no image library needed, and
 * nothing that can disagree with what a browser's decoder will see.
 */
function pngSize(relPath) {
  const buf = readFileSync(join(PUBLIC, relPath));
  expect(buf.subarray(0, 8), `${relPath} is not a PNG`).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  );
  expect(buf.subarray(12, 16), `${relPath} has no IHDR`).toEqual(Buffer.from("IHDR"));
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Parse a `sizes` value, which may list several space-separated pairs. */
function declaredSizes(icon) {
  return String(icon.sizes).trim().split(/\s+/);
}

describe("charter B (B5) — the manifest itself", () => {
  it("is strict JSON with no comments or trailing commas", () => {
    expect(() => JSON.parse(manifestText)).not.toThrow();
    expect(manifestText).not.toMatch(/\/\*|\/\//);
    expect(manifestText).not.toMatch(/,\s*[}\]]/);
  });

  it("keeps the identity fields round 46 pinned, so installs do not churn", () => {
    // Restated here rather than trusted: B5 edits this file, and a change to
    // `id` or `start_url` would re-register the WebAPK on every phone.
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
  });
});

describe("charter B (B5) — every declared icon exists and is described truthfully", () => {
  it("ships a real file for every icon entry", () => {
    expect(manifest.icons.length).toBeGreaterThan(0);
    for (const icon of manifest.icons) {
      expect(existsSync(join(PUBLIC, icon.src)), `missing ${icon.src}`).toBe(true);
    }
  });

  it("declares the dimensions the files actually have", () => {
    for (const icon of manifest.icons) {
      const { width, height } = pngSize(icon.src);
      // A raster icon may list several sizes, but every pair it claims must be
      // a size the file really is — one of them must match exactly.
      expect(
        declaredSizes(icon),
        `${icon.src} is ${width}x${height} but the manifest says "${icon.sizes}"`
      ).toContain(`${width}x${height}`);
    }
  });

  it("never calls a raster image scalable — the C-6 defect", () => {
    for (const icon of manifest.icons) {
      if (String(icon.type).includes("svg")) continue;
      expect(
        declaredSizes(icon),
        `"any" promises infinite scalability; ${icon.src} is a fixed-size bitmap`
      ).not.toContain("any");
    }
  });

  it("gives every icon a content type that matches its real bytes", () => {
    for (const icon of manifest.icons) {
      const first = readFileSync(join(PUBLIC, icon.src)).subarray(0, 4);
      const isPng = first.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      if (isPng) expect(icon.type, icon.src).toBe("image/png");
    }
  });

  it("uses only purpose values the specification defines", () => {
    const allowed = ["any", "maskable", "monochrome"];
    for (const icon of manifest.icons) {
      for (const purpose of String(icon.purpose).split(/\s+/)) {
        expect(allowed, `${icon.src} purpose "${purpose}"`).toContain(purpose);
      }
    }
  });

  it("keeps four icons, the number round 46 pinned", () => {
    // Stated here because B5 had two ways to fix C-6: correct the size, or
    // delete the redundant 220px entry. Deleting would have dropped this to
    // three and broken a pinned guard, so the entry was corrected instead.
    // This test records that the choice was deliberate.
    expect(manifest.icons.length).toBe(4);
  });
});

describe("charter B (B5) — the set still covers what an installer needs", () => {
  const anyIcons = manifest.icons.filter((i) => String(i.purpose).split(/\s+/).includes("any"));
  const px = (i) => {
    const { width } = pngSize(i.src);
    return width;
  };

  it("offers a 192px icon, the smallest Chrome will install from", () => {
    expect(anyIcons.some((i) => px(i) === 192)).toBe(true);
  });

  it("offers a 512px icon, needed for the install splash screen", () => {
    expect(anyIcons.some((i) => px(i) >= 512)).toBe(true);
  });

  it("offers a maskable icon at 512px for adaptive launcher shapes", () => {
    const maskable = manifest.icons.filter((i) =>
      String(i.purpose).split(/\s+/).includes("maskable")
    );
    expect(maskable.length).toBeGreaterThan(0);
    expect(maskable.some((i) => px(i) >= 512)).toBe(true);
  });

  it("does not claim the logo is maskable, because it has no safe zone", () => {
    // A maskable icon must keep its subject inside the inner 80% circle or an
    // adaptive launcher crops it. omkar-logo.png was never drawn to that rule,
    // so declaring it maskable would produce a cropped logo. icon-maskable-512
    // is the only entry that may make that claim.
    const logo = manifest.icons.find((i) => i.src === "omkar-logo.png");
    expect(logo).toBeTruthy();
    expect(String(logo.purpose).split(/\s+/)).not.toContain("maskable");
  });
});

describe("charter B (B5) — the icons index.html points at exist too", () => {
  const html = readText(join(root, "index.html"));

  it("resolves every local icon reference in the document head", () => {
    const refs = [...html.matchAll(/(?:href|content)="\/([^"]+\.(?:png|ico|jpg|webp))"/g)].map(
      (m) => m[1]
    );
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(existsSync(join(PUBLIC, ref)), `index.html points at a missing /${ref}`).toBe(true);
    }
  });

  it("declares the apple-touch-icon at the size the file really is", () => {
    const m = html.match(/<link[^>]*rel="apple-touch-icon"[^>]*href="\/([^"]+)"/);
    expect(m, "index.html has no apple-touch-icon").toBeTruthy();
    const { width, height } = pngSize(m[1]);
    // iOS renders this at 180x180 on every supported device; a file that is
    // not 180 square gets resampled by the OS, which is how a soft home-screen
    // icon appears on iPhone and nothing else.
    expect(`${width}x${height}`, `${m[1]} should be 180x180 for iOS`).toBe("180x180");
  });
});
