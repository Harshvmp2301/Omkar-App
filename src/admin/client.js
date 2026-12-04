/**
 * Supabase client for the admin dashboard — loaded LAZILY.
 *
 * The public site deliberately does not use the supabase-js SDK (it only
 * needs to insert a row; see src/utils/supabase.js). Here we do need it, for
 * sign-in sessions, token refresh and Storage uploads.
 *
 * Everything in src/admin/ is reached through a dynamic import from the
 * router, so this SDK and the whole dashboard land in a separate chunk that a
 * normal visitor never downloads. `npm run build` shows it as its own file.
 */

let clientPromise = null;

const URL_BASE = String(import.meta.env.VITE_SUPABASE_URL || "")
  .trim()
  .replace(/\/+$/, "");
const ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

export const adminConfigured = Boolean(URL_BASE && ANON_KEY);

/** Which variables are missing, so the dashboard can say so plainly. */
export const adminMissing = [
  !URL_BASE ? "VITE_SUPABASE_URL" : null,
  !ANON_KEY ? "VITE_SUPABASE_ANON_KEY" : null,
].filter(Boolean);

/** Resolve the shared client, importing the SDK on first use. */
export function getSupabase() {
  if (!adminConfigured) return Promise.resolve(null);
  if (!clientPromise) {
    clientPromise = import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(URL_BASE, ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          // Google sends the session back in the URL fragment, which the
          // SDK reads automatically. This keeps the hash clean afterwards.
          detectSessionInUrl: true,
        },
      })
    );
  }
  return clientPromise;
}

/** Sign in with Google, returning to the dashboard afterwards. */
export async function signInWithGoogle() {
  const supabase = await getSupabase();
  if (!supabase) return { ok: false, reason: "not-configured" };

  // Come back to ?admin=1, NOT to #/admin.
  //
  // Supabase appends the result of the sign-in to this URL — with the implicit
  // flow it adds "#access_token=…" to the fragment. If we asked to return to
  // "#/admin" the browser would receive "…/#/admin#access_token=…", which is
  // not a route the app can read and would drop the visitor on the hub page
  // with no dashboard. A query marker survives both flows cleanly and is read
  // by tabFromHash() in src/App.jsx.
  const redirectTo =
    typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}?admin=1`
      : undefined;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });
  return error ? { ok: false, reason: error.message } : { ok: true };
}

export async function signOut() {
  const supabase = await getSupabase();
  if (!supabase) return;
  await supabase.auth.signOut();
}

/**
 * Is the signed-in person on the allowlist?
 *
 * The admins table only exposes a row to an admin (RLS), so a signed-in
 * non-admin gets an empty list. That is why "no data" and "not an admin"
 * look alike — this check exists to tell them apart, and to give the person
 * a clear message instead of a mysteriously empty dashboard.
 *
 * VITE_ADMIN_EMAILS is only used to show a friendlier message before the
 * database round-trip. It is NOT the security boundary: the allowlist in the
 * database is what actually decides.
 */
export async function checkAdmin(session) {
  // Trimmed and lowercased on BOTH sides of the comparison below: a row typed
  // into the dashboard by hand can carry a stray space, and the two sides must
  // be normalised the same way or they will not meet.
  const email = String(session?.user?.email || "").trim().toLowerCase();
  if (!email) return { isAdmin: false, reason: "no-email" };

  const supabase = await getSupabase();
  if (!supabase) return { isAdmin: false, reason: "not-configured" };

  // Ordered and capped rather than `.limit(1)`: for a person who IS an admin,
  // the policy's `is_admin()` branch is true for EVERY row, so the read returns
  // the whole allowlist in whatever order Postgres chooses. Taking one row at
  // random and then asking "is this me?" could pick a colleague's row and lock
  // a real admin out. The allowlist is a committee, not a mailing list; 64 is
  // far above any plausible size and the ordering makes it deterministic.
  const { data, error } = await supabase
    .from("admins")
    .select("email")
    .order("email")
    .limit(64);

  if (error) return { isAdmin: false, reason: error.message };

  // MEMBERSHIP, not readability. RLS already scopes this read to the caller
  // (`using (public.is_admin() or lower(email) = public.current_email())` in
  // 0001_init.sql), so `data.length > 0` has always meant "this person is
  // listed" — but it meant that only by accident of the policy, and the
  // function is named checkAdmin. If that policy is ever loosened (a debugging
  // session, a migration that forgets it), a bare length check would open the
  // dashboard to every signed-in user. So the comparison is made here too.
  //
  // Case-insensitive ON PURPOSE, mirroring `is_admin()`'s
  // `lower(a.email) = lower(jwt ->> 'email')`: `admins.email` is plain text
  // with no normalisation and no trigger, so a row stored as "Ash@Gmail.com"
  // must still match a session email of "ash@gmail.com". Filtering in the query
  // instead would be wrong both ways — `.eq()` compares case-sensitively in
  // Postgres and would lock that admin out, and `.ilike()` would treat the `_`
  // in an ordinary address as a single-character wildcard.
  const listed =
    Array.isArray(data) &&
    data.some((row) => String(row?.email || "").trim().toLowerCase() === email);

  if (listed) return { isAdmin: true };

  // Nothing matched: either not an admin, or the allowlist is empty. Both need
  // the same fix — add the address to public.admins.
  return { isAdmin: false, reason: "not-listed" };
}
