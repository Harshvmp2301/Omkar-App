import { describe, expect, it, vi, beforeEach } from "vitest";

/**
 * Round 83 — the dashboard gate, exercised rather than grepped.
 *
 * `checkAdmin` used to ask the database "can I read any row of public.admins?"
 * and treat a non-empty answer as "this person is an admin". That was correct
 * ONLY because the RLS policy happens to scope the read to the caller
 * (`using (public.is_admin() or lower(email) = public.current_email())` in
 * 0001_init.sql). The function's own name and doc comment claim it checks
 * membership, so it now does — and these tests pin the behaviour that claim
 * implies.
 *
 * Everything here is behavioural: a fake PostgREST query builder records what
 * the component asked for and answers with rows the test chooses. Nothing reads
 * the source text.
 *
 * The environment is stubbed BEFORE the module is imported because
 * `adminConfigured` is computed once, at import time, from `import.meta.env`.
 * Stubbing afterwards would leave the client unconfigured and every test would
 * pass vacuously against the `not-configured` branch.
 */

/** Shared recorder: `vi.hoisted` so the mock factory below can close over it. */
const fake = vi.hoisted(() => ({
  rows: [],
  error: null,
  tables: [],
  ops: [],
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from(table) {
      fake.tables.push(table);
      // A thenable builder: the production code awaits
      // `from(...).select(...).order(...).limit(...)`, so the chain has to
      // resolve to `{ data, error }` exactly as the real SDK does.
      const builder = {
        select: (cols) => (fake.ops.push(`select:${cols}`), builder),
        order: (col) => (fake.ops.push(`order:${col}`), builder),
        limit: (n) => (fake.ops.push(`limit:${n}`), builder),
        eq: (col, val) => (fake.ops.push(`eq:${col}=${val}`), builder),
        ilike: (col, val) => (fake.ops.push(`ilike:${col}=${val}`), builder),
        then: (resolve, reject) =>
          Promise.resolve({ data: fake.rows, error: fake.error }).then(resolve, reject),
      };
      return builder;
    },
  }),
}));

// Obviously fake values: the anon key is public by design, and no real project
// URL or key appears anywhere in this file.
vi.stubEnv("VITE_SUPABASE_URL", "https://round83-test.supabase.co");
vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon-public-test-key");

const { checkAdmin, adminConfigured } = await import("../src/admin/client.js");

/** The smallest session object the code reads: `session.user.email`. */
const sessionFor = (email) => ({ user: { email } });

beforeEach(() => {
  fake.rows = [];
  fake.error = null;
  fake.tables.length = 0;
  fake.ops.length = 0;
});

describe("round 83 — the module under test is really configured", () => {
  it("sees the stubbed environment, so the tests below are not vacuous", () => {
    // Without this, every assertion below could pass against the
    // `not-configured` early return and prove nothing.
    expect(adminConfigured).toBe(true);
  });
});

describe("round 83 — checkAdmin decides by MEMBERSHIP, not by readability", () => {
  it("admits the person whose own row is in the allowlist", async () => {
    fake.rows = [{ email: "asha@omkarsamithi.com" }];

    const result = await checkAdmin(sessionFor("asha@omkarsamithi.com"));

    expect(result).toEqual({ isAdmin: true });
    expect(fake.tables).toEqual(["admins"]);
  });

  it("refuses a signed-in person when the visible row belongs to somebody else", async () => {
    // THE regression this round exists for. Before the fix this returned
    // `{ isAdmin: true }`: the query had no filter, so any readable row at all
    // was taken as proof. Today RLS would not hand a non-admin anybody's row,
    // but the client no longer depends on that staying true.
    fake.rows = [{ email: "chair@omkarsamithi.com" }];

    const result = await checkAdmin(sessionFor("visitor@gmail.com"));

    expect(result.isAdmin).toBe(false);
    expect(result.reason).toBe("not-listed");
  });

  it("refuses when the allowlist is empty", async () => {
    fake.rows = [];

    const result = await checkAdmin(sessionFor("asha@omkarsamithi.com"));

    expect(result).toEqual({ isAdmin: false, reason: "not-listed" });
  });

  it("matches a mixed-case row, the way is_admin() does", async () => {
    // `admins.email` is plain text with no normalisation and no trigger, while
    // the SQL compares with lower() on both sides. A row typed as
    // "Asha@Gmail.com" in the dashboard must still admit asha@gmail.com.
    fake.rows = [{ email: "Asha@Gmail.com" }];

    const result = await checkAdmin(sessionFor("asha@gmail.com"));

    expect(result.isAdmin).toBe(true);
  });

  it("does not filter case-sensitively in the query, which would lock that admin out", async () => {
    fake.rows = [{ email: "Asha@Gmail.com" }];

    await checkAdmin(sessionFor("asha@gmail.com"));

    // `.eq("email", …)` compares case-sensitively in Postgres and would miss
    // the row above; `.ilike` would treat the `_` in an ordinary address as a
    // single-character wildcard. Neither is used — the comparison happens in
    // JS, against the rows RLS already scoped to the caller.
    expect(fake.ops.some((op) => op.startsWith("eq:"))).toBe(false);
    expect(fake.ops.some((op) => op.startsWith("ilike:"))).toBe(false);
  });

  it("finds its own row when an admin can see the whole allowlist", async () => {
    // For a person who IS an admin, the policy's is_admin() branch is true for
    // every row, so the read returns the entire allowlist in Postgres's order.
    // The old `.limit(1)` could take a colleague's row; with the comparison in
    // JS and a generous cap, the caller's own row is always considered.
    fake.rows = [
      { email: "chair@omkarsamithi.com" },
      { email: "secretary@omkarsamithi.com" },
      { email: "asha@omkarsamithi.com" },
      { email: "treasurer@omkarsamithi.com" },
    ];

    const result = await checkAdmin(sessionFor("asha@omkarsamithi.com"));

    expect(result.isAdmin).toBe(true);
    // Ordered and capped, not "whatever one row comes back first".
    expect(fake.ops).toContain("order:email");
    expect(fake.ops.some((op) => op.startsWith("limit:"))).toBe(true);
    expect(fake.ops.find((op) => op.startsWith("limit:"))).not.toBe("limit:1");
  });

  it("tolerates a row with no email, and junk from the database", async () => {
    fake.rows = [null, {}, { email: null }, { email: 42 }, { email: "asha@omkarsamithi.com" }];

    const result = await checkAdmin(sessionFor("asha@omkarsamithi.com"));

    expect(result.isAdmin).toBe(true);
  });

  it("reports a database error instead of guessing", async () => {
    fake.error = { message: "permission denied for table admins" };

    const result = await checkAdmin(sessionFor("asha@omkarsamithi.com"));

    expect(result).toEqual({
      isAdmin: false,
      reason: "permission denied for table admins",
    });
  });

  it("never treats a thrown error shape as an admission", async () => {
    fake.error = { message: "row-level security" };
    fake.rows = [{ email: "asha@omkarsamithi.com" }];

    // The error is checked first: rows arriving alongside an error must not
    // be believed.
    const result = await checkAdmin(sessionFor("asha@omkarsamithi.com"));

    expect(result.isAdmin).toBe(false);
  });
});

describe("round 83 — the short-circuits never reach the database", () => {
  it("no email on the session", async () => {
    const result = await checkAdmin({ user: {} });
    expect(result).toEqual({ isAdmin: false, reason: "no-email" });
    expect(fake.tables).toEqual([]);
  });

  it("no session at all", async () => {
    const result = await checkAdmin(null);
    expect(result).toEqual({ isAdmin: false, reason: "no-email" });
    expect(fake.tables).toEqual([]);
  });

  it("normalises the address it compares, so a capitalised login still matches", async () => {
    fake.rows = [{ email: "asha@omkarsamithi.com" }];

    const result = await checkAdmin(sessionFor("  ASHA@OmkarSamithi.com  "));

    // The session side is lowercased by the function; the stored side by the
    // comparison. Whitespace is trimmed on both.
    expect(result.isAdmin).toBe(true);
  });
});
