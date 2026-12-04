import { useEffect, useState } from "react";
import { checkAdmin, getSupabase } from "./client.js";

/**
 * Tracks the Supabase auth session and whether that person is an allow-listed
 * admin. Returns a single `status` so the UI never has to guess:
 *
 *   loading        — still working it out
 *   unconfigured   — no Supabase URL/key yet (see config/README.md)
 *   signed-out     — show the sign-in screen
 *   not-admin      — signed in, but not on the allowlist
 *   ready          — signed in AND allow-listed; render the dashboard
 */
export default function useAdminSession() {
  const [state, setState] = useState({ status: "loading", session: null, reason: null });

  useEffect(() => {
    let alive = true;
    // Assigned inside the async work below, read by the cleanup at the bottom.
    // It cannot be returned from there: a `return` inside an async function
    // becomes the value of a promise nobody reads, so the subscription this
    // hook opens was never closed and one listener piled up per mount.
    let subscription = null;

    (async () => {
      const supabase = await getSupabase();
      if (!alive) return;

      if (!supabase) {
        setState({ status: "unconfigured", session: null, reason: null });
        return;
      }

      const apply = async (session) => {
        if (!alive) return;
        if (!session) {
          setState({ status: "signed-out", session: null, reason: null });
          return;
        }
        const { isAdmin, reason } = await checkAdmin(session);
        if (!alive) return;
        setState({
          status: isAdmin ? "ready" : "not-admin",
          session,
          reason: reason || null,
        });
      };

      const { data } = await supabase.auth.getSession();
      await apply(data?.session || null);

      // Fires on sign-in, sign-out, and token refresh.
      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
        apply(session);
      });
      subscription = sub?.subscription ?? null;

      // Unmounted while the session was still being read: the cleanup below has
      // already run and will never see this subscription, so drop it here or it
      // leaks exactly as before.
      if (!alive) subscription?.unsubscribe?.();
    })();

    return () => {
      alive = false;
      subscription?.unsubscribe?.();
    };
  }, []);

  return state;
}
