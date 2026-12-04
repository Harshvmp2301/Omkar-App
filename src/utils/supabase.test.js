import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  insertSubmission,
  listMessages,
  messageRow,
  photoUrl,
  rowFor,
  supabaseEnabled,
  supabaseMissing,
} from "./supabase.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Zero-config contract: with no project URL / key the module stays switched
 * off and every call reports it, so the forms keep their mailto behaviour.
 */
describe("supabase — zero-config contract", () => {
  it("is disabled without credentials", () => {
    expect(supabaseEnabled).toBe(false);
  });

  it("names what is missing, for the dashboard's own check", () => {
    expect(supabaseMissing).toEqual([
      "VITE_SUPABASE_URL",
      "VITE_SUPABASE_ANON_KEY",
    ]);
  });

  it("reports not-configured instead of throwing or reaching the network", async () => {
    await expect(insertSubmission("contact", { message: "A" })).resolves.toEqual({
      ok: false,
      reason: "not-configured",
    });
  });

  it("reads return an empty list rather than an error", async () => {
    const res = await listMessages();
    expect(res.ok).toBe(false);
    expect(res.rows).toEqual([]);
  });

  it("builds no photo URL when there is no project", () => {
    expect(photoUrl("2026/a.webp")).toBe("");
  });
});

/**
 * The payloads below are copied from what the real forms actually send
 * (ContactView), so this pins the contract between
 * the UI and the database rather than an invented shape.
 */
describe("supabase — row mapping", () => {
  it("maps a contact message", () => {
    const row = messageRow({
      name: "Anand",
      email: "anand@example.com",
      subject: "Question",
      message: "When is the next program?",
    });

    expect(row).toEqual({
      name: "Anand",
      email: "anand@example.com",
      subject: "Question",
      message: "When is the next program?",
      lang: null,
      source: null,
    });
  });

  it("falls back to Anonymous and never sends an empty name", () => {
    // The database requires a non-empty name; blank would be rejected.
    expect(messageRow({}).name).toBe("Anonymous");
  });

  it("strips empty strings to null so blanks are not stored as ''", () => {
    const row = messageRow({ name: "A", email: "   ", subject: "" });
    expect(row.email).toBeNull();
    expect(row.subject).toBeNull();
  });

  it("truncates over-long values instead of letting the insert fail", () => {
    const row = messageRow({ name: "A", subject: "x".repeat(500) });
    expect(row.subject).toHaveLength(200);
    expect(messageRow({ name: "y".repeat(500) }).name).toHaveLength(120);
  });

  it("refuses an unknown form rather than writing somewhere wrong", () => {
    expect(rowFor("nonsense", {})).toBeNull();
  });
});

/**
 * The configured path. There is no live Supabase to talk to from here, so
 * `fetch` is mocked and the actual request is asserted: wrong URL, missing
 * apikey header or a wrong body would be invisible until a real submission
 * was silently lost. This is the highest-risk code in the module.
 */
describe("supabase — the request it actually sends", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  /** Re-import with credentials present, as if config/.env.local were filled. */
  async function loadConfigured() {
    vi.resetModules();
    vi.stubEnv("VITE_SUPABASE_URL", "https://demo.supabase.co/");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon-test-key");
    return import("./supabase.js");
  }

  it("POSTs to the right table with the anon key and the mapped row", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal("fetch", fetchMock);

    const mod = await loadConfigured();
    expect(mod.supabaseEnabled).toBe(true);
    expect(mod.supabaseMissing).toEqual([]);

    const res = await mod.insertSubmission(
      "contact",
      { name: "Ravi", email: "ravi@x.com", subject: "Query", message: "note" },
      { lang: "en", source: "https://example.org/#/about" }
    );

    expect(res).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    // The trailing slash in the configured URL must not become a double slash.
    expect(url).toBe("https://demo.supabase.co/rest/v1/messages");
    expect(init.method).toBe("POST");
    expect(init.headers.apikey).toBe("anon-test-key");
    expect(init.headers.Authorization).toBe("Bearer anon-test-key");
    // return=minimal matters: we cannot read back what we just wrote.
    expect(init.headers.Prefer).toBe("return=minimal");

    const body = JSON.parse(init.body);
    expect(body.name).toBe("Ravi");
    expect(body.message).toBe("note");
    expect(body.subject).toBe("Query");
    expect(body.lang).toBe("en");
  });

  it("routes each form to its own table", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal("fetch", fetchMock);
    const mod = await loadConfigured();

    await mod.insertSubmission("contact", { name: "A", message: "Hi" });

    expect(fetchMock.mock.calls[0][0]).toContain("/rest/v1/messages");
  });

  it("surfaces the database's own explanation when it rejects a row", async () => {
    // A constraint violation must not read as a generic failure: the message
    // is what tells you which rule was broken.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ message: "new row violates row-level security policy" }),
      })
    );
    const mod = await loadConfigured();

    const res = await mod.insertSubmission("contact", { name: "A", message: "Hi" });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("http-400");
    expect(res.detail).toContain("row-level security");
  });

  it("treats a thrown fetch as a network failure, never an exception", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const mod = await loadConfigured();

    await expect(
      mod.insertSubmission("contact", { message: "A" })
    ).resolves.toMatchObject({ ok: false, reason: "network" });
  });

  it("never puts the anon key in the error it returns", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) })
    );
    const mod = await loadConfigured();

    const res = await mod.insertSubmission("contact", { message: "A" });
    expect(JSON.stringify(res)).not.toContain("anon-test-key");
  });

  it("builds a public photo URL", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const mod = await loadConfigured();
    expect(mod.photoUrl("2026/a b.webp")).toBe(
      "https://demo.supabase.co/storage/v1/object/public/photos/2026/a%20b.webp"
    );
  });
});

/**
 * Drift guard. The SQL could not be executed in this environment, so this
 * cross-checks the code against the migration text instead: every field the
 * app sends must exist as a column in the matching CREATE TABLE. A rename
 * on either side fails here rather than in production.
 */
describe("supabase — schema drift guard", () => {
  const sql = readFileSync(
    join(root, "supabase", "migrations", "0001_init.sql"),
    "utf8"
  );

  function columnsOf(table) {
    const match = sql.match(
      new RegExp(
        `create table if not exists public\\.${table}\\s*\\(([\\s\\S]*?)\\n\\);`,
        "i"
      )
    );
    if (!match) throw new Error(`no CREATE TABLE found for ${table}`);
    return match[1]
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("--") && !/^constraint\b/i.test(line))
      .map((line) => line.split(/\s+/)[0].replace(/,$/, ""))
      .filter(Boolean);
  }

  const CASES = [
    ["contact", "messages", () => messageRow({ name: "A" })],
  ];

  for (const [form, table, build] of CASES) {
    it(`every field sent to "${table}" is a real column`, () => {
      const columns = columnsOf(table);
      const sent = Object.keys(build());
      expect(columns.length).toBeGreaterThan(0);
      for (const field of sent) {
        expect(columns, `"${field}" is sent by the ${form} form but is not a column of ${table}`).toContain(field);
      }
    });
  }

  it("keeps the admin gate and the service_role warning in place", () => {
    // RLS is the only thing standing between the public anon key and the
    // submissions, so its absence must fail loudly.
    expect(sql).toMatch(/enable row level security/i);
    expect(sql).toMatch(/function public\.is_admin\(\)/i);
    expect(sql.match(/enable row level security/gi).length).toBeGreaterThanOrEqual(5);
  });

  it("has no donations table (the Samithi does not accept donations)", () => {
    expect(sql).not.toMatch(/create table if not exists public\.donations/i);
    expect(sql).not.toMatch(/donation_totals/i);
  });

  it("documents how to add the first admin", () => {
    expect(sql).toMatch(/insert into public\.admins/i);
  });
});

/**
 * Charter A phase 1 — push subscriptions are written through SECURITY DEFINER
 * RPCs, never by a direct table write.
 *
 * These are behavioural tests on purpose. The old guard for this area grepped
 * the source for `method: "PATCH"` and the string "push_subscriptions", which
 * pinned one implementation of the idea rather than the idea: it could not tell
 * a correct RPC call from a wrong one, and it broke the moment the transport
 * changed. What actually matters is observable in the request — the URL, the
 * verb, the body, and how many round trips a re-enable costs — so that is what
 * is asserted here, with a stubbed fetch, against the real module.
 */
describe("supabase — push subscriptions go through RPCs", () => {
  const SUB = {
    endpoint: "https://fcm.googleapis.com/fcm/send/device-abc123",
    p256dh: "BP2sKf7dGVqL4vX0yZ3nQ8mR1tU5wY9aB2cD6eF0gHiJkLmNoPqRsTuVwXyZ1aB3cD5eF7gHiJk",
    auth: "x9K2mN4pQ6rS8tU0",
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  /** Re-import with credentials present, as if config/.env.local were filled. */
  async function loadConfigured() {
    vi.resetModules();
    vi.stubEnv("VITE_SUPABASE_URL", "https://demo.supabase.co/");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon-test-key");
    return import("./supabase.js");
  }

  /** A stubbed fetch answering `response`, returned so calls can be inspected. */
  function stubFetch(response) {
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  const NO_CONTENT = Object.freeze({ ok: true, status: 204 });

  it("reports not-configured without touching the network", async () => {
    const fetchMock = stubFetch(NO_CONTENT);
    // Deliberately NOT loadConfigured(): the module is imported with no
    // credentials, which is how every public visitor loads it.
    const mod = await import("./supabase.js");
    expect(mod.supabaseEnabled).toBe(false);

    await expect(mod.savePushSubscription(SUB)).resolves.toEqual({
      ok: false,
      reason: "not-configured",
    });
    await expect(mod.deletePushSubscription(SUB.endpoint)).resolves.toEqual({
      ok: false,
      reason: "not-configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an incomplete subscription before making a request", async () => {
    const fetchMock = stubFetch(NO_CONTENT);
    const mod = await loadConfigured();

    // A PushSubscription whose keys are missing is what an expired or revoked
    // browser registration looks like; storing it would create a row the
    // sender can never deliver to.
    await expect(
      mod.savePushSubscription({ endpoint: SUB.endpoint, p256dh: "", auth: SUB.auth })
    ).resolves.toEqual({ ok: false, reason: "bad-subscription" });
    await expect(mod.savePushSubscription({})).resolves.toEqual({
      ok: false,
      reason: "bad-subscription",
    });
    await expect(mod.deletePushSubscription("")).resolves.toEqual({
      ok: false,
      reason: "bad-subscription",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stores a device with one POST to push_subscribe and nothing else", async () => {
    const fetchMock = stubFetch(NO_CONTENT);
    const mod = await loadConfigured();

    await expect(mod.savePushSubscription(SUB)).resolves.toEqual({ ok: true });

    // ONE round trip. The old path was POST-then-PATCH-on-409, two requests
    // with a window in between where the device was half-stored.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://demo.supabase.co/rest/v1/rpc/push_subscribe");
    expect(init.method).toBe("POST");
    expect(init.headers.apikey).toBe("anon-test-key");
    expect(init.headers.Authorization).toBe("Bearer anon-test-key");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toMatchObject({
      endpoint: SUB.endpoint,
      p256dh: SUB.p256dh,
      auth: SUB.auth,
    });
  });

  it("never writes the table directly — no PATCH, no DELETE, no endpoint filter", async () => {
    const fetchMock = stubFetch(NO_CONTENT);
    const mod = await loadConfigured();

    await mod.savePushSubscription(SUB);
    await mod.deletePushSubscription(SUB.endpoint);

    for (const [url, init] of fetchMock.mock.calls) {
      // The anon key can no longer INSERT/UPDATE/DELETE this table (the grants
      // are revoked in 0004), so any direct write would be a 403 in production.
      expect(url).not.toContain("/rest/v1/push_subscriptions");
      expect(url).not.toContain("endpoint=eq.");
      expect(init.method).toBe("POST");
      expect(init.headers.Prefer).toBeUndefined();
    }
    // The upsert header that tripped RLS for anon in round 34 stays gone.
    const raw = fetchMock.mock.calls.map((c) => JSON.stringify(c)).join("\n");
    expect(raw).not.toContain("resolution=merge-duplicates");
  });

  it("sends the device language, and defaults to English", async () => {
    const fetchMock = stubFetch(NO_CONTENT);
    const mod = await loadConfigured();

    vi.stubGlobal("navigator", { language: "kn-IN" });
    await mod.savePushSubscription(SUB);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).lang).toBe("kn");

    vi.stubGlobal("navigator", { language: "en-US" });
    await mod.savePushSubscription(SUB);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).lang).toBe("en");

    // An unrecognised locale must still produce a usable value: the sender
    // asks whether it starts with "kn" and otherwise sends English.
    vi.stubGlobal("navigator", { language: "ta-IN" });
    await mod.savePushSubscription(SUB);
    expect(JSON.parse(fetchMock.mock.calls[2][1].body).lang).toBe("en");
  });

  it("lets the database stamp updated_at rather than the device's clock", async () => {
    const fetchMock = stubFetch(NO_CONTENT);
    const mod = await loadConfigured();

    vi.stubGlobal("navigator", { language: "en-GB" });
    await mod.savePushSubscription(SUB);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);

    // A phone with the wrong date used to write a row that looked newer (or
    // years older) than it was. push_subscribe() calls now() itself.
    expect(Object.keys(body).sort()).toEqual(["auth", "endpoint", "lang", "p256dh"]);
    expect(body).not.toHaveProperty("updated_at");
  });

  it("surfaces the database's own refusal text to the panel", async () => {
    // push_subscribe raises 22023 with a readable message on an over-long
    // value; PostgREST puts that message in the body, and PushAdmin shows it.
    stubFetch({
      ok: false,
      status: 400,
      json: async () => ({
        code: "22023",
        message: "push_subscribe: endpoint must be 1-1000 characters",
      }),
    });
    const mod = await loadConfigured();

    await expect(
      mod.savePushSubscription({ ...SUB, endpoint: "x".repeat(2000) })
    ).resolves.toEqual({
      ok: false,
      reason: "http-400",
      detail: "push_subscribe: endpoint must be 1-1000 characters",
    });
  });

  it("does not retry on a conflict, because there is nothing to reconcile", async () => {
    const fetchMock = stubFetch({ ok: false, status: 409, json: async () => ({}) });
    const mod = await loadConfigured();

    // The function's own ON CONFLICT DO UPDATE means a re-enable is a success,
    // so a 409 can only come from somewhere unexpected: report it, do not
    // paper over it with a second request the way the old code did.
    await expect(mod.savePushSubscription(SUB)).resolves.toEqual({
      ok: false,
      reason: "http-409",
      detail: undefined,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("answers a network failure without throwing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const mod = await loadConfigured();

    await expect(mod.savePushSubscription(SUB)).resolves.toEqual({
      ok: false,
      reason: "network",
    });
    await expect(mod.deletePushSubscription(SUB.endpoint)).resolves.toEqual({
      ok: false,
      reason: "network",
    });
  });

  it("forgets a device with one POST to push_unsubscribe", async () => {
    const fetchMock = stubFetch(NO_CONTENT);
    const mod = await loadConfigured();

    await expect(mod.deletePushSubscription(SUB.endpoint)).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://demo.supabase.co/rest/v1/rpc/push_unsubscribe");
    expect(init.method).toBe("POST");
    expect(init.headers.apikey).toBe("anon-test-key");
    expect(JSON.parse(init.body)).toEqual({ endpoint: SUB.endpoint });
  });

  it("reports a failed unsubscribe instead of implying the device is gone", async () => {
    stubFetch({ ok: false, status: 403, json: async () => ({ message: "permission denied" }) });
    const mod = await loadConfigured();

    // PushAdmin's Disable button continues either way, so a silent failure here
    // would leave a row the sender keeps trying to reach.
    await expect(mod.deletePushSubscription(SUB.endpoint)).resolves.toEqual({
      ok: false,
      reason: "http-403",
      detail: "permission denied",
    });
  });
});
