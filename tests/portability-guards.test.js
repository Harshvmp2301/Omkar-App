import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/* WINDOWS PORTABILITY GUARDS — added after the owner's machine found two
   defects that this sandbox could not.

   Both were delivered in work that passed every gate here, and both are the
   kind of thing a Linux-only sandbox will never surface:

   1. Deriving a filesystem path from a URL object's pathname property returns
      "/C:/Users/..." on Windows. Joining that yields "C:\C:\Users\...", so
      every read in the file threw ENOENT and vitest reported the suite as ZERO
      tests — not a failure, a silence. Two files did this:
      tests/manifest-icons.test.js (Charter B, B5) and
      tests/repo-hygiene.test.js (Charter A Phase 2). The repository already had
      the correct pattern — tests/round39-webpush-vector.test.js:18 uses
      fileURLToPath(new URL("..", import.meta.url)) — so the defect was
      inventing a variant instead of copying the house style.

   2. A core.autocrlf=true checkout puts CRLF in every text file. An assertion
      written against a bare line feed then fails, or — worse — a block-delimited
      regex matches nothing and the test passes vacuously. One test in
      tests/deferred-defects.test.js did fail loudly, and only because it
      asserted sqlBlocks.length > 0 before using the blocks. That guard turned a
      silent hole into an error worth reporting.

   Class 2 was reproducible here and was reproduced: converting 162 text files to
   CRLF made that one test fail with the exact message the owner saw, and made
   these guards pass only after the four read helpers folded CRLF on read.
   Class 1 is not reproducible on Linux at all, which is why it needs a static
   guard rather than a test run.

   Note the process failure behind class 2, recorded so it is not repeated: the
   CRLF gate in .github/workflows/ci.yml was validated when the suite had 988
   tests, and a later phase added test files without re-running it. The gate
   would have caught this on the next push — the fix is to run your own gate
   after every phase, not only when you add it. */

const root = fileURLToPath(new URL("..", import.meta.url));

/** Every test file in the repository, recursively. */
function testFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : testFiles(p);
    return /\.test\.(js|jsx|ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

const all = [...testFiles(join(root, "tests")), ...testFiles(join(root, "src"))];
const readText = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");

/** Code with block and line comments removed. A file may mention the forbidden
    construction in prose explaining why it is forbidden; only its executable
    text matters. This guard file is itself the reason: its first version failed
    on its own regex literal and its own comment. */
function codeOf(p) {
  return readText(p)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\/\/[^\r\n"']*$/gm, "");
}

/* Assembled from parts so this file's own source never contains the literal
   text it forbids. Matches `import.meta.url).pathname`. */
const FORBIDDEN = new RegExp(["import", "\\.meta\\.url", "\\)", "\\.pathname"].join(""));

describe("portability — no test may build a filesystem path from a URL pathname", () => {
  it("finds test files to check, so the sweep cannot pass vacuously", () => {
    // Without this, a glob that silently matched nothing would report success.
    expect(all.length).toBeGreaterThan(50);
  });

  it("none of them derives a filesystem path from a URL pathname", () => {
    const offenders = all
      .filter((f) => FORBIDDEN.test(codeOf(f)))
      .map((f) => f.slice(root.length + 1));
    expect(offenders).toEqual([]);
  });

  it.each(["tests/manifest-icons.test.js", "tests/repo-hygiene.test.js"])(
    "%s uses the house fileURLToPath conversion",
    (f) => {
      const src = readText(join(root, f));
      expect(src, `${f} lost the house conversion`).toContain(
        'fileURLToPath(new URL("..", import.meta.url))'
      );
      expect(codeOf(join(root, f)), `${f} still builds a path from a URL`).not.toMatch(FORBIDDEN);
    }
  );
});

describe("portability — text read for assertions must survive a CRLF checkout", () => {
  /* These five own a read helper that feeds text assertions, including regexes
     that span line boundaries and code-fence block extraction. Each folds CRLF
     on read, the pattern navigation-guards.test.js:99 and
     round80-behaviour.test.jsx:34 already used. Binary reads (the PNG icon
     bytes in manifest-icons, the private-key scan in repo-hygiene) are
     deliberately excluded — folding would corrupt them. */
  const READERS = [
    "tests/csp-coverage.test.js",
    "tests/ci-workflow.test.js",
    "tests/repo-hygiene.test.js",
    "tests/deferred-defects.test.js",
    "tests/manifest-icons.test.js",
  ];

  it.each(READERS)("%s folds CRLF to LF on read", (f) => {
    const src = readText(join(root, f));
    expect(src, `${f} reads text without normalising line endings`).toContain(
      '.replace(/\\r\\n/g, "\\n")'
    );
  });

  it("the fence-block extraction that failed is not LF-only any more", () => {
    // Regression pin for the exact defect: a /```sql\n(...)```/ pattern matched
    // nothing on a CRLF file, so the "never tells the reader to select the
    // command" test had zero blocks to inspect. Assert the readme still yields
    // blocks when its line endings are CRLF, which is what the owner's checkout
    // has on a core.autocrlf=true clone.
    const readme = readFileSync(join(root, "config", "README.md"), "utf8");
    const asCrlf = readme.replace(/\r?\n/g, "\r\n");
    const fence = /```sql\r?\n([\s\S]*?)```/g;
    const blocks = [...asCrlf.matchAll(fence)].map((m) => m[1]);
    expect(blocks.length).toBeGreaterThan(0);

    // And the LF-only form is precisely what broke, kept here so the fix cannot
    // be quietly reverted to something that works on one platform only.
    const lfOnly = /```sql\n([\s\S]*?)```/g;
    expect([...asCrlf.matchAll(lfOnly)]).toHaveLength(0);
    expect([...readme.replace(/\r\n/g, "\n").matchAll(lfOnly)].length).toBeGreaterThan(0);
  });
});
