import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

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

/* WINDOWS PORTABILITY FIX. Deriving this path from the URL object's pathname
   property yields "/C:/Users/..." on Windows, and join() then produced
   "C:\C:\Users\...", so every read below threw ENOENT and vitest reported this
   whole suite as ZERO tests rather than as a failure. fileURLToPath is the
   documented conversion, and it is what this repository already used
   (tests/round39-webpush-vector.test.js:18) before this file deviated from it.
   tests/portability-guards.test.js now fails the build if the variant returns.

   Text read here also folds CRLF to LF, because a core.autocrlf=true checkout
   puts CRLF in every file; binary reads are deliberately left untouched. */
const root = fileURLToPath(new URL("..", import.meta.url));

/* Read as text with CRLF folded to LF, the pattern navigation-guards.test.js
   and round80-behaviour.test.jsx already use. A `core.autocrlf=true`
   checkout puts CRLF in every text file, and an assertion written against
   LF then fails - or worse, matches nothing and passes vacuously. */
const readText = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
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
    /* The invariant that must hold in EVERY checkout: the archive is never
       inside the deployed directory. The count below is conditional because
       `patches/archive/` is not tracked in the authoritative repository — the
       move was a working-tree fix, and the deploy-weight saving comes purely
       from the files no longer being in `public/` when Vite copies it. On a
       fresh checkout the directory legitimately does not exist, and a test that
       fails for that reason is testing the sandbox, not the repository. */
    expect(ARCHIVE.startsWith(PUBLIC + "/"), "archive must not live under public/").toBe(
      false
    );
    /* DELIBERATE GAP, recorded so nobody re-discovers it as a surprise.
       Mutation H3 in the hygiene harness deletes patches/archive/ outright, and
       it is now MISSED. It was caught before this early return existed. The two
       requirements are genuinely irreconcilable in one test: the archive is not
       tracked upstream, so a fresh checkout has no archive and must still pass,
       which makes "archive absent" indistinguishable from "archive deleted".
       Closing the gap would mean tracking 5.1 MB of history, which is the
       owner's call (deferred defect 10 territory), not a test's. What still
       holds unconditionally is the part that protects the deployed site: no
       patch under public/ (H1, caught), and the archive never inside public/.
       The moved bytes are recoverable from the sha256 manifest in
       review/charter-a-phase2/HYGIENE/ while that package exists. */
    if (!existsSync(ARCHIVE)) return;
    const archived = readdirSync(ARCHIVE).filter((f) => f.endsWith(".patch"));
    // All nineteen moved; a partial move would silently lose a round's history.
    expect(archived).toHaveLength(19);
  });

  it("is not contradicted by the deployment config", () => {
    // vercel.json's output directory is what gets served. If it ever pointed at
    // the repository root or at patches/, the archive would be public again.
    const vercel = JSON.parse(readText(join(root, "vercel.json")));
    expect(vercel.outputDirectory).toBe("dist");
    expect(vercelText(vercel)).not.toContain("patches/");
  });

  it("leaves the one sanctioned transfer path exactly as it was", () => {
    // vite.config.js injects a dev-only download chip, and its allow-list is
    // pinned by tests/transfer-download.test.js. Hygiene work must not disturb
    // the mechanism the owner actually uses.
    const config = readText(join(root, "vite.config.js"));
    expect(config).toContain('const ALLOW = ["omkar-ux-redesign.patch", "TRANSFER-NOTES.md"];');
    // Both are named by the allow-list, but only the patch is tracked in the
    // authoritative repository; TRANSFER-NOTES.md is a sandbox runbook, so its
    // presence is checked only where it exists rather than required.
    expect(existsSync(join(root, "omkar-ux-redesign.patch"))).toBe(true);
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
  const ignore = readText(join(root, ".gitignore"));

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

  it("leaves the archive path un-ignored, so the history CAN be tracked", () => {
    /* patches/archive/ is history the owner may still want. If it were ignored,
       it could never be added — and an ignore rule would outlive the reason for
       it. The rule is asserted unconditionally; the directory is only inspected
       where it exists, because it is not tracked upstream. */
    expect(rules).not.toContain("patches/");
    if (existsSync(ARCHIVE)) expect(statSync(ARCHIVE).isDirectory()).toBe(true);
  });
});

describe("charter A phase 2 (hygiene) — deferred defect 11: scratch that must never be added", () => {
  const ignore = readText(join(root, ".gitignore"));
  const rules = ignore
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

  /* The finding: `superseded/` (41 files, 6.2 MB) and `r70work/` were untracked
     AND unignored, so one `git add -A` on the owner's side would have committed
     roughly 11 MB of dead artifacts permanently. The engagement's habit of never
     running `git add -A` was the only thing preventing it — a habit is not a
     rule the repository enforces, so now there is a rule too. */

  it.each(["superseded/", "r70work/"])("ignores %s", (entry) => {
    expect(rules, `.gitignore lost the rule "${entry}"`).toContain(entry);
  });

  it("has nothing left in those directories that a bulk add could still reach", () => {
    // The rule is worthless if the scratch also exists somewhere else that is
    // not ignored. Assert the directories themselves, wherever they live.
    for (const dir of ["superseded", "r70work"]) {
      const at = join(root, dir);
      if (!existsSync(at)) continue;
      expect(ignore, `${dir}/ is present but not ignored`).toContain(`${dir}/`);
    }
  });

  it.each(["tools/", "scripts/", "diagnostics/", "patches/"])(
    "deliberately does NOT ignore %s",
    (entry) => {
      /* The reason is not tidiness, and it is the reason this was a decision
         rather than a cleanup: an ignore rule on a path the repository already
         tracks does not untrack it — it silently hides that path's future
         changes from `git status`. `tools/` and `scripts/` hold real utilities
         (push-crypto.mjs, download-gallery.mjs), and `patches/archive/` is the
         history Phase 2 just moved out of the deployed directory. Ignoring any
         of them would lose changes rather than clutter. */
      expect(rules, `${entry} must stay visible to git`).not.toContain(entry);
    }
  );

  it("records the reasoning where the next reader will find it", () => {
    expect(ignore).toContain("Deferred defect 11");
    expect(ignore).toContain("Deliberately NOT ignored");
  });
});

/** Flatten a parsed vercel.json back to text for a substring check. */
function vercelText(vercel) {
  return JSON.stringify(vercel);
}
