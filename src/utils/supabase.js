/**
 * Supabase data layer — stores form submissions in the database.
 *
 * Deliberately built on plain `fetch` against Supabase's REST (PostgREST)
 * endpoint rather than the supabase-js SDK. The public website only ever
 * needs to INSERT a row, and shipping a whole SDK to every visitor to do
 * that would bloat the bundle for no benefit. The admin dashboard, which
 * needs sign-in sessions and file uploads, uses the SDK instead — and loads
 * it lazily, so public visitors never download it.
 *
 *   VITE_SUPABASE_URL       https://<project>.supabase.co
 *   VITE_SUPABASE_ANON_KEY  the "anon" / publishable key
 *
 * ⛔ NEVER the service_role key. It ignores every rule in the database and
 *    would hand your messages to anyone who views the page
 *    source. The anon key is safe precisely because the schema's Row Level
 *    Security refuses to let it READ these tables — it may only add rows.
 *
 * Zero-config and never fatal: with no URL/key this module stays switched
 * off and every call reports `not-configured`, so the forms keep their
 * existing mailto behaviour. Any network or server error resolves rather
 * than throws, so a database problem can never lose a visitor's message
 * without the caller being told.
 */

const URL_BASE = String(import.meta.env.VITE_SUPABASE_URL || "")
  .trim()
  .replace(/\/+$/, "");
const KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

const URL_OK = /^https?:\/\/[^\s]+$/i.test(URL_BASE);

export const supabaseEnabled = Boolean(URL_OK && KEY);

/** Which environment variables are missing, for the dashboard's own check. */
export const supabaseMissing = [
  !URL_OK ? "VITE_SUPABASE_URL" : null,
  !KEY ? "VITE_SUPABASE_ANON_KEY" : null,
].filter(Boolean);

const TIMEOUT_MS = 12000;

/* ----------------------------------------------------------------- mapping */
/* Pure functions, exported for tests. Field names mirror exactly what each
   form sends — see the payload in ContactView. */

function trimOrNull(value, max = 4000) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (!s) return null;
  return s.slice(0, max);
}

function baseRow(meta = {}) {
  return {
    lang: trimOrNull(meta.lang, 8),
    source: trimOrNull(meta.source, 500),
  };
}

export function messageRow(payload = {}, meta = {}) {
  return {
    ...baseRow(meta),
    name: trimOrNull(payload.name, 120) || "Anonymous",
    email: trimOrNull(payload.email, 200),
    subject: trimOrNull(payload.subject, 200),
    message: trimOrNull(payload.message || payload.body, 8000) || "(no message)",
  };
}

const TABLE_FOR = {
  contact: "messages",
};

const MAPPER_FOR = {
  contact: messageRow,
};

/** Build the row a given form would store — used by tests and diagnostics. */
export function rowFor(form, payload, meta) {
  const mapper = MAPPER_FOR[form];
  return mapper ? mapper(payload, meta) : null;
}

/* ------------------------------------------------------------------ insert */

export async function insertSubmission(form, payload = {}, meta = {}) {
  const table = TABLE_FOR[form];
  const row = rowFor(form, payload, meta);
  if (!table || !row) return { ok: false, reason: "unknown-form" };
  if (!supabaseEnabled) return { ok: false, reason: "not-configured" };

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;

  try {
    const res = await fetch(`${URL_BASE}/rest/v1/${table}`, {
      method: "POST",
      headers: {
        apikey: KEY,
        Authorization: `Bearer ${KEY}`,
        "Content-Type": "application/json",
        // Ask for nothing back: we have no permission to read the row we
        // just wrote, and wanting it back would turn a success into an error.
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
      signal: controller ? controller.signal : undefined,
    });

    if (res.ok) return { ok: true };

    // Supabase explains rejections in the body (a constraint, a policy).
    // It is safe to surface: it never contains the key.
    let detail = "";
    try {
      const body = await res.json();
      detail = body?.message || body?.hint || body?.error || "";
    } catch {
      /* non-JSON error body — the status is enough */
    }
    return { ok: false, reason: `http-${res.status}`, detail: detail || undefined };
  } catch (err) {
    const aborted = err && err.name === "AbortError";
    return { ok: false, reason: aborted ? "timeout" : "network" };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ------------------------------------------------------------ admin reads */
/* Used by the dashboard once someone is signed in. The anon key alone gets
   nothing back — Row Level Security returns an empty list for non-admins,
   which is why a failed sign-in looks like "no data" rather than an error. */

function authHeaders(accessToken) {
  return {
    apikey: KEY,
    Authorization: `Bearer ${accessToken || KEY}`,
    "Content-Type": "application/json",
  };
}

async function selectRows(table, { accessToken, query = "", limit = 200 } = {}) {
  if (!supabaseEnabled) return { ok: false, reason: "not-configured", rows: [] };

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null;

  try {
    const search = query ? `?${query}&limit=${limit}` : `?select=*&limit=${limit}`;
    const res = await fetch(`${URL_BASE}/rest/v1/${table}${search}`, {
      headers: authHeaders(accessToken),
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) return { ok: false, reason: `http-${res.status}`, rows: [] };
    const rows = await res.json();
    return { ok: true, rows: Array.isArray(rows) ? rows : [] };
  } catch (err) {
    const aborted = err && err.name === "AbortError";
    return { ok: false, reason: aborted ? "timeout" : "network", rows: [] };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Every row of a table, fetched a page at a time (section 11).
 *
 * `selectRows` asks for at most `limit` rows and PostgREST simply stops there,
 * so a single capped request SILENTLY DROPS everything past the cap: no error,
 * no short list the visitor can see, just the oldest photographs never arriving.
 * A cap of 200 on a table that the fortnightly blog sync keeps filling is a
 * countdown to that happening.
 *
 * This walks the table instead. It stops on the first short page — the only
 * reliable end-of-table signal PostgREST gives without a count query — and it
 * caps the WALK (not the table) so a server that ignored `offset` and returned
 * the same page forever could not spin here. Rows are de-duplicated by id, so
 * if a row is inserted or re-sorted mid-walk and shifts a page boundary, no
 * photograph is rendered twice.
 *
 * Pages are fetched in sequence, not in parallel: the number of pages is not
 * known until a short one arrives, and a burst of concurrent requests against
 * the project's rate limit would trade a silent cap for a visible failure.
 */
export async function selectRowsPaged(
  table,
  { accessToken, query = "", pageSize = 200, maxPages = 25 } = {},
) {
  if (!supabaseEnabled) return { ok: false, reason: "not-configured", rows: [] };

  const rows = [];
  const seen = new Set();
  let ok = true;
  let reason = "";
  let truncated = false;

  for (let page = 0; page < maxPages; page += 1) {
    const offset = page * pageSize;
    const result = await selectRows(table, {
      accessToken,
      // `offset` rides on the same query string as the caller's ordering, so
      // page 2 is the next slice of the SAME order and not a re-shuffle.
      query: query ? `${query}&offset=${offset}` : `select=*&offset=${offset}`,
      limit: pageSize,
    });
    if (!result.ok) {
      // A failure on the FIRST page is the old behaviour exactly: nothing, with
      // the reason. A failure part-way keeps what already arrived — a gallery
      // with the newest photographs is better than an empty one, and the
      // truncated flag says so.
      ok = rows.length > 0;
      reason = result.reason;
      truncated = rows.length > 0;
      break;
    }
    for (const row of result.rows) {
      const key = row && row.id !== undefined && row.id !== null ? String(row.id) : null;
      if (key !== null) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      rows.push(row);
    }
    if (result.rows.length < pageSize) break; // short page = end of the table
    if (page === maxPages - 1) truncated = true; // hit the walk cap, not the end
  }

  return { ok, reason, rows, truncated };
}

export const listMessages = (opts) =>
  selectRows("messages", { query: "select=*&order=created_at.desc", ...opts });

/** Public content — readable with the anon key alone.
 *
 * Both of these readers walk the table rather than taking one capped slice: the
 * brief's point 11 is that no old photograph may ever silently drop off the
 * gallery, and a fixed `limit` is exactly how that happens. */
export const listPublishedPhotos = (opts) =>
  selectRowsPaged("photos", {
    query: "select=*&published=eq.true&order=sort_order.asc,created_at.desc",
    ...opts,
  });

export const listPublishedEvents = (opts) =>
  selectRowsPaged("events", {
    query: "select=*&published=eq.true&order=sort_order.asc,starts_at.asc",
    ...opts,
  });

/**
 * The blog photograph stream (round 54): every image the fortnightly
 * /api/gallery-sync pull found in every post of the Samithi's blogs,
 * newest post first. Public read, like the events and photos tables;
 * the writes happen server-side with the service role, never here.
 * The limit rides high on purpose — the whole point is ALL of them.
 */
export const listBlogImages = (opts) =>
  selectRowsPaged("gallery_blog_images", {
    query: "select=*&order=published_at.desc,pos.asc",
    // A wide first page keeps the common case — a table under the cap — at ONE
    // request, exactly as before, and only a table that has outgrown it walks on.
    pageSize: 500,
    maxPages: 40,
    ...opts,
  });

/** Build the public URL for a file stored in the photos bucket. */
export function photoUrl(storagePath) {
  if (!supabaseEnabled || !storagePath) return "";
  return `${URL_BASE}/storage/v1/object/public/photos/${String(storagePath)
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

/* ------------------------------------------------------- push subscriptions */

/** The refusal text PostgREST puts in an error body, for the panel's note. */
async function detailOf(res) {
  try {
    const body = await res.json();
    return body?.message || body?.hint || body?.error || "";
  } catch {
    return "";
  }
}

/**
 * Call one of the database's push functions over plain `fetch`.
 *
 * The exact SQL — tables, row level security, and these three functions — is
 * migration `supabase/migrations/0004_push_and_hardening.sql`, which is in this
 * repository and applies idempotently to a fresh or a live database.
 */
async function callRpc(name, args) {
  const res = await fetch(`${URL_BASE}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  // A void function answers 204 with no body, so `res.ok` is the whole test.
  if (res.ok) return { ok: true };
  return {
    ok: false,
    reason: `http-${res.status}`,
    detail: (await detailOf(res)) || undefined,
  };
}

/**
 * Store (or refresh) one device's push subscription, round 29.
 *
 * Goes through the SECURITY DEFINER function `push_subscribe`, not a direct
 * write to the table. The anon key can no longer INSERT, UPDATE or DELETE a
 * row in `push_subscriptions` at all — those grants are revoked in 0004 —
 * because a key that is in every visitor's page source should not be able to
 * rewrite or delete somebody else's device tokens.
 *
 * This also retires the round-34 workaround. That workaround sent a plain
 * INSERT and, on a 409, a PATCH by endpoint, because PostgREST's
 * upsert-on-conflict Prefer header ran ON CONFLICT DO UPDATE *as anon*, which
 * row-level security refused (401/42501) while the plain insert sailed through
 * — so every re-enable died at "storing the device failed".
 *
 * The function keeps the same insert-then-update shape, but it runs as the
 * table owner inside a SECURITY DEFINER function, where row-level security does
 * not apply — so the very update that anon was refused now succeeds. From the
 * browser it is still one request with no status-code branch, and because both
 * statements sit inside one function call they are atomic: no window in which a
 * device is half-stored.
 *
 * It is deliberately NOT written as ON CONFLICT, and cannot be: inside plpgsql
 * the conflict target has to name the column bare, and that column shares its
 * name with the function's own `endpoint` parameter, which Postgres rejects as
 * ambiguous — SQLSTATE 42702, which reached production before it was caught.
 *
 * `updated_at` is no longer sent: the function stamps it with the database's
 * own clock, so a phone with a wrong date cannot make itself look newer than
 * the row it is replacing.
 */
export async function savePushSubscription({ endpoint, p256dh, auth }) {
  if (!supabaseEnabled) return { ok: false, reason: "not-configured" };
  if (!endpoint || !p256dh || !auth) return { ok: false, reason: "bad-subscription" };
  const lang = String(
    typeof navigator !== "undefined" ? navigator.language || "" : ""
  )
    .toLowerCase()
    .startsWith("kn")
    ? "kn"
    : "en";
  try {
    return await callRpc("push_subscribe", { endpoint, p256dh, auth, lang });
  } catch {
    return { ok: false, reason: "network" };
  }
}

/**
 * Forget a device (the admin panel's "Disable"): delete by exact endpoint.
 *
 * Also an RPC now, for the same reason as above. Knowing the endpoint is what
 * authorises it, exactly as it was when the anon key could DELETE by endpoint
 * directly: an endpoint URL carries a per-device token, is never returned to
 * any caller, and cannot be enumerated — but it no longer needs a table-wide
 * DELETE grant to work.
 */
export async function deletePushSubscription(endpoint) {
  if (!supabaseEnabled) return { ok: false, reason: "not-configured" };
  if (!endpoint) return { ok: false, reason: "bad-subscription" };
  try {
    return await callRpc("push_unsubscribe", { endpoint });
  } catch {
    return { ok: false, reason: "network" };
  }
}
