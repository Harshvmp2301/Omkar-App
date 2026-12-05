import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import yaml from "js-yaml";

/* Charter A Phase 2 (CI/CD) — the pipelines are parsed, not grep-matched.

   A workflow is configuration that only ever runs somewhere else, so the usual
   feedback loop does not exist: a typo in an `if:` is not a build failure, it
   is a gate that silently never fires, and the first anyone knows is a commit
   that deployed without being verified — or one that never deployed at all.
   Parsing the YAML and asserting the resolved structure catches that class.

   `js-yaml` is not a declared dependency and deliberately does not become one.
   It resolves transitively through eslint → @eslint/eslintrc, and eslint is a
   pinned devDependency, so it is present in every install this project makes.
   If a future npm resolution stops hoisting it, the import below fails and this
   whole file fails loudly — which is the intended behaviour, and the reason
   there is no try/catch around it.

   WHAT THIS CANNOT PROVE: nothing here executes a workflow. GitHub's own
   expression evaluation, the availability of an action version, and the
   repository's branch-protection settings are all outside reach. These tests
   assert that the configuration says what it is meant to say. */

/* CRLF folded to LF on read, the house pattern (navigation-guards.test.js:99).
   Without it a `core.autocrlf=true` checkout breaks every assertion that
   spans a line boundary - and a fence-delimited block regex then matches
   nothing at all, which is how one test in this phase came to fail on the
   owner's machine and in a CRLF tree here. */
const read = (p) =>
  readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const ciText = read(".github/workflows/ci.yml");
const deployText = read(".github/workflows/deploy-vercel.yml");
const pkg = JSON.parse(read("package.json"));

const ci = yaml.load(ciText);
const deploy = yaml.load(deployText);

/* YAML 1.1 reads the bare key `on` as the boolean true. js-yaml 4 implements
   1.2, where it stays a string, but the fallback costs nothing and keeps this
   working if the parser ever changes. */
const triggers = (doc) => doc.on ?? doc[true];

/** Every step name in a job, in order, skipping bare `uses:` steps. */
const stepNames = (job) => job.steps.map((s) => s.name).filter(Boolean);

/** Every `run:` script in a job, joined. */
const runScripts = (job) => job.steps.map((s) => s.run || "").join("\n");

describe("charter A phase 2 (CI/CD) — both workflows are valid YAML", () => {
  it("parses, and has the shape GitHub expects", () => {
    for (const [label, doc] of [
      ["ci.yml", ci],
      ["deploy-vercel.yml", deploy],
    ]) {
      expect(typeof doc.name, `${label} has no workflow name`).toBe("string");
      expect(triggers(doc), `${label} has no triggers`).toBeTruthy();
      expect(Object.keys(doc.jobs).length, `${label} has no jobs`).toBeGreaterThan(0);
    }
  });
});

describe("charter A phase 2 (CI/CD) — the two names branch protection points at", () => {
  it("still calls the workflow exactly CI", () => {
    // deploy-vercel.yml's production gate matches on
    // `github.event.workflow_run.name == 'CI'`. Rename this and every push to
    // main stops deploying, with no error anywhere.
    expect(ci.name).toBe("CI");
    expect(deploy.jobs["ci-gate"].if).toContain("github.event.workflow_run.name == 'CI'");
  });

  it("still has exactly one job, still called verify", () => {
    // Round 78's contract: ci.yml's job and check names do not move, so required
    // status checks keep pointing at a check that still reports.
    expect(Object.keys(ci.jobs)).toEqual(["verify"]);
  });

  it("keeps the four original steps, in their original order", () => {
    const names = stepNames(ci.jobs.verify);
    expect(names.slice(0, 4)).toEqual([
      "Install (locked)",
      "Lint",
      "Unit tests",
      "Production build",
    ]);
  });
});

describe("charter A phase 2 (CI/CD) — the gates actually run the whole suite", () => {
  it("installs from the lockfile, so CI and a local install cannot diverge", () => {
    expect(runScripts(ci.jobs.verify)).toContain("npm ci");
    expect(runScripts(ci.jobs.verify)).not.toMatch(/npm install(?! -g)/);
  });

  it("`npm test` reaches BOTH tiers, node and DOM", () => {
    // The single most consequential line in this file: if `test` ran only the
    // node tier, 123 DOM interaction tests — the drawer, the focus trap, the
    // bell panel's failure recovery — would never be gated by anything.
    expect(pkg.scripts.test).toContain("test:node");
    expect(pkg.scripts.test).toContain("test:dom");
    expect(pkg.scripts["test:dom"]).toContain("tests/dom/vitest.config.js");
  });

  it("validates the service worker's syntax, which the build never does", () => {
    // public/sw.js is copied into dist verbatim by Vite and never parsed, so a
    // syntax error passes lint and build and ships as a worker that silently
    // fails to register.
    expect(runScripts(ci.jobs.verify)).toContain("node --check public/sw.js");
    // The manual-dispatch path has no CI run behind it, so it needs its own.
    expect(runScripts(deploy.jobs["dispatch-verify"])).toContain("node --check public/sw.js");
  });

  it("re-runs the suite against a CRLF working tree", () => {
    const script = ci.jobs.verify.steps.find((s) =>
      String(s.name).includes("Line-ending")
    ).run;
    // Order matters: autocrlf must be set BEFORE the checkout that materialises
    // the files, and the suite must run AFTER, or the gate proves nothing.
    const iConfig = script.indexOf("core.autocrlf true");
    const iCheckout = script.indexOf("git checkout -- .");
    const iTest = script.lastIndexOf("npm test");
    expect(iConfig).toBeGreaterThan(-1);
    expect(iCheckout).toBeGreaterThan(iConfig);
    expect(iTest).toBeGreaterThan(iCheckout);
  });
});

describe("charter A phase 2 (CI/CD) — least privilege and bounded runs", () => {
  it("asks for read-only contents, and nothing else", () => {
    expect(ci.permissions).toEqual({ contents: "read" });
    expect(ciText).not.toMatch(/:\s*write/);
  });

  it("cancels superseded runs on pull requests only, never on main", () => {
    // Cancelling a main run would give that commit a `cancelled` conclusion, and
    // the deploy gate requires `conclusion == 'success'` — a fast second push
    // could cancel the very run the deploy is waiting for.
    expect(ci.concurrency["cancel-in-progress"]).toBe(
      "${{ github.event_name == 'pull_request' }}"
    );
    expect(ci.concurrency.group).toContain("github.ref");
  });

  it("puts a ceiling on every job, so nothing sits for the six-hour default", () => {
    for (const [id, job] of Object.entries({ ...ci.jobs, ...deploy.jobs })) {
      expect(typeof job["timeout-minutes"], `${id} has no timeout`).toBe("number");
    }
  });

  it("pins every action to a major version, not a branch", () => {
    const uses = [...ciText.matchAll(/uses:\s*(\S+)/g), ...deployText.matchAll(/uses:\s*(\S+)/g)].map(
      (m) => m[1]
    );
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) {
      // A floating tag or a branch lets an upstream push change what CI does
      // without a commit in this repository.
      expect(u, u).toMatch(/@v\d+$/);
    }
  });
});

describe("charter A phase 2 (CI/CD) — production still deploys only when verified", () => {
  const gate = deploy.jobs["ci-gate"].if;
  const deployJob = deploy.jobs.deploy;

  it("keeps every condition on the push-to-main gate", () => {
    for (const required of [
      "github.event_name == 'workflow_run'",
      "github.repository == 'Harshvmp2301/Omkar-App'",
      "github.event.workflow_run.repository.full_name == 'Harshvmp2301/Omkar-App'",
      "github.event.workflow_run.event == 'push'",
      "github.event.workflow_run.head_branch == 'main'",
      "github.event.workflow_run.conclusion == 'success'",
    ]) {
      expect(gate, `ci-gate lost: ${required}`).toContain(required);
    }
    // A fork's pull_request run must never reach this privileged path.
    expect(gate).not.toContain("pull_request");
  });

  it("deploys only behind a gate that reported exactly success", () => {
    expect(deployJob.needs).toEqual(["ci-gate", "dispatch-verify"]);
    // `always()` is what lets an arena push skip both gates and still deploy a
    // preview; the two privileged paths must therefore name 'success' exactly.
    expect(deployJob.if).toContain("always()");
    expect(deployJob.if).toContain("needs.ci-gate.result == 'success'");
    expect(deployJob.if).toContain("needs.dispatch-verify.result == 'success'");
  });

  it("passes --prod if and only if the deployment ref is main", () => {
    const script = runScripts(deployJob);
    expect(script).toContain('if [ "$DEPLOY_REF" = "main" ]; then EXTRA="--prod"; fi');
    // The logged decision and the executed decision read the same variable, so
    // they cannot diverge.
    expect(deployText).toContain("github.event.workflow_run.head_branch || github.ref_name");
  });

  it("deploys the exact commit CI verified, not the branch tip", () => {
    expect(deployText).toContain("github.event.workflow_run.head_sha || github.sha");
  });

  it("reports the token's length and never its value", () => {
    const script = runScripts(deployJob);
    expect(script).toContain("length=${#VERCEL_TOKEN}");
    // Writing to $GITHUB_ENV is not a log line, so the bare-value check excludes
    // that redirect; what must never happen is echoing the secret to stdout.
    expect(script).not.toMatch(/echo\s+"\$\{?VERCEL_TOKEN\}?"/);
  });
});
