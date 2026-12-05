import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";

/* Charter A Phase 2 (repository hygiene) — what ships, and what must not.

   The finding: nineteen historical delivery patches (`omkar-round39.patch`
   through `omkar-round57.patch`, 5.0 MB including one of 4.1 MB) were sitting
   in `public/`. Vite copies `public/` into `dist/` verbatim, and Vercel serves
   `dist/`, so every one of them was in the deployable surface — the project's
   entire source-diff history, downloadable by anyone who guessed the name, and
   5 MB re-uploaded on every deployment.

   They are now in `patches/archive/`, which is tracked but never deployed.

   Two things made this safe to move rather than merely plausible, and both are
   the owner's own records rather than my inference:
     · TRANSFER-NOTES.md line 10 — "Numbered copies (public/omkar-roundNN.patch)
       are DISCONTINUED as of round 57 … the ones already in the sandbox public/
       folder are history only; no runbook references them any more."
     · AUDIT-2026-10-16.md — a live request for
       https://omkarsamithi.com/omkar-round54.patch returned 404, which the audit
       recorded as confirming no internal patch artifacts are served by
       production.

   So there was no live exposure to close. What these tests do is make the
   deployable surface stay clean, and keep a secret out of it, without anyone
   having to remember that `public/` is not an ordinary folder.

   A secret scan of all nineteen archives was run before the move and is
   recorded here because the answer matters: zero JWT-shaped strings anywhere in
   them, so no Supabase key value was ever in these files. The only key-shaped
   hits were two VAPID PUBLIC keys (public by design — the browser needs one)
   and variable NAMES such as `process.env.CRON_SECRET` appearing in prose and
   in test assertions. Nothing was redacted because nothing needed to be. */

const root = join(new URL("..", import.meta.url).pathname);
const PUBLIC = join(root, "public");
const ARCHIVE = join(root, "patches", "archive");

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]
  );

const publicFiles = walk(PUBLIC);

describe("charter A phase 2 (hygiene) — the deployed surface carries no delivery artifacts", () => {
  it("public/ contains no patch or diff file", () => {
    // This is the whole invariant. Anything in public/ is served to the
    // internet at a guessable URL, so a delivery artifact does not belong here
    // no matter how convenient it once was.
    const offenders = publicFiles.filter((f) => /\.(patch|diff)$/i.test(f));
    expect(offenders.map((f) => f.slice(PUBLIC.length + 1))).toEqual([]);
  });

  it("keeps the archive, outside anything that deploys", () => {
    expect(existsSync(ARCHIVE), "patches/archive/ is missing").toBe(true);
    const archived = readdirSync(ARCHIVE).filter((f) => f.endsWith(".patch"));
    // All nineteen moved; a partial move would silently lose a round's history.
    expect(archived).toHaveLength(19);
    expect(ARCHIVE.startsWith(PUBLIC)).toBe(false);
  });

  it("is not contradicted by the deployment config", () => {
    // vercel.json's output directory is what gets served. If it ever pointed at
    // the repository root or at patches/, the archive would be public again.
    const vercel = JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
    expect(vercel.outputDirectory).toBe("dist");
    expect(vercelText(vercel)).not.toContain("patches/");
  });

  it("leaves the one sanctioned transfer path exactly as it was", () => {
    // vite.config.js injects a dev-only download chip, and its allow-list is
    // pinned by tests/transfer-download.test.js. Hygiene work must not disturb
    // the mechanism the owner actually uses.
    const config = readFileSync(join(root, "vite.config.js"), "utf8");
    expect(config).toContain('const ALLOW = ["omkar-ux-redesign.patch", "TRANSFER-NOTES.md"];');
    expect(existsSync(join(root, "omkar-ux-redesign.patch"))).toBe(true);
    expect(existsSync(join(root, "TRANSFER-NOTES.md"))).toBe(true);
  });
});

describe("charter A phase 2 (hygiene) — no credential can ride along in public/", () => {
  it("has no JWT-shaped string anywhere in the deployed directory", () => {
    // A Supabase anon or service-role key is a JWT: three base64url segments
    // beginning `eyJ`. This is the shape that would actually be a leak, so it is
    // the shape that is asserted absent — rather than a list of variable names,
    // which produces false positives on prose and on tests that check for the
    // name.
    const hits = publicFiles.filter((f) => {
      const buf = readFileSync(f);
      return /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/.test(
        buf.toString("latin1")
      );
    });
    expect(hits.map((f) => f.slice(PUBLIC.length + 1))).toEqual([]);
  });

  it("has no private key block or env file in the deployed directory", () => {
    const bad = publicFiles.filter(
      (f) =>
        /(^|\/)\.env(\.|$)/i.test(f) ||
        /BEGIN [A-Z ]*PRIVATE KEY/.test(readFileSync(f).toString("latin1"))
    );
    expect(bad.map((f) => f.slice(PUBLIC.length + 1))).toEqual([]);
  });
});

describe("charter A phase 2 (hygiene) — the ignore rules still cover what must never be tracked", () => {
  const ignore = readFileSync(join(root, ".gitignore"), "utf8");

  /** Actual ignore rules: comments and blanks stripped, whitespace trimmed. */
  const rules = ignore
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

  it.each([
    ["build output", "dist/"],
    ["dependencies", "node_modules/"],
    ["vercel project ids", ".vercel/"],
    ["environment files", ".env.local"],
    ["the owner's real credentials", "config/.env.local"],
    ["manual transfer staging", "transfer/"],
    ["history backup", ".backup/"],
  ])("ignores %s", (_label, entry) => {
    // Asserted against the parsed rules, not against the file as text. A
    // substring check is satisfiable by a COMMENT: .gitignore says "Credentials
    // live in config/.env.local and are never committed", so deleting the actual
    // `config/.env.local` rule still left the string present — a mutation that
    // re-exposed the owner's credentials passed the test. Only a real rule counts.
    expect(rules, `.gitignore lost the rule "${entry}"`).toContain(entry);
  });

  it("does not ignore the lockfile, because CI installs from it", () => {
    // `npm ci` fails without a lockfile, and the comment in .gitignore says so
    // explicitly. Guarding the guard: an ignore rule added later would break CI
    // in a way that looks like a network problem.
    expect(ignore).toContain("# package-lock.json IS committed");
    expect(rules).not.toContain("package-lock.json");
    expect(existsSync(join(root, "package-lock.json"))).toBe(true);
  });

  it("keeps the archive tracked rather than ignored", () => {
    // patches/archive/ is history the owner may still need. If it were ignored
    // it would survive only in this sandbox.
    expect(rules).not.toContain("patches/");
    expect(statSync(ARCHIVE).isDirectory()).toBe(true);
  });
});

/** Flatten a parsed vercel.json back to text for a substring check. */
function vercelText(vercel) {
  return JSON.stringify(vercel);
}
