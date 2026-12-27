import { useCallback, useEffect, useState } from "react";

/* ==========================================================================
   Routing
   --------------------------------------------------------------------------
   The production app routes on the FRAGMENT ("#/gallery"), decided in one place
   by src/utils/route.js. This mirrors that contract exactly, because the brief
   is explicit that deep links and browser history must not break:

     TABS                 hub · events · gallery · about      (the real four)
     "#/contact"      →   about      legacy deep link: Contact was merged into
                                     About, and production still resolves it
     "#/donate"       →   hub        retired deep link; falls through rather
                                     than landing on a dead route
     unknown hash     →   hub

   Two differences from production, both deliberate and both out of scope for a
   design prototype:
     - "#/admin" and "?admin=1" are NOT handled. The dashboard is behind Google
       sign-in, and this prototype has no credentials and must not acquire any.
       An "#/admin" link therefore resolves to the hub instead of a dead route.
     - The Supabase auth callback markers ("#access_token=…") are not parsed,
       for the same reason.

   The public tab list and its labels come from the real app:
   Header.jsx lines 21-24 use t.contentHub / t.events / t.galleryTab / t.aboutTab,
   which are "Home", "Events", "Gallery", "About".
   ========================================================================== */

export const TABS = ["hub", "events", "gallery", "about"];

/** Address bar → tab. Same precedence and same aliases as production. */
export function tabFromHash(location = typeof window !== "undefined" ? window.location : null) {
  if (!location) return "hub";

  const hash = location.hash || "";
  const search = location.search || "";

  // "#/gallery" → "gallery". Splitting on the auth markers matches production,
  // so a callback the SDK has not cleaned out of the fragment cannot hijack a
  // real navigation click.
  const h = hash.replace(/^#\/?/, "").split(/[?#&]/)[0];

  if (TABS.includes(h)) return h;
  if (h === "contact") return "about"; // legacy deep link
  if (h === "donate") return "hub";    // retired deep link

  if (new URLSearchParams(search).get("admin") === "1") return "hub";

  return "hub";
}

/** The URL a tab lives at. Written out so nav, footer and page links agree. */
export const hrefFor = (tab) => `#/${tab}`;

/**
 * Fragment routing with real history entries.
 *
 * `push` writes a new hash, so the browser's Back button walks the visitor back
 * through the pages they actually visited — the production app behaves the same
 * way, and a prototype that broke Back would be hiding a regression.
 */
export function useRoute() {
  const [tab, setTabState] = useState(tabFromHash);

  useEffect(() => {
    const onHash = () => setTabState(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = useCallback((next) => {
    const target = TABS.includes(next) ? next : "hub";
    if (tabFromHash() === target) return;
    // Assigning to location.hash creates a history entry; replaceState would
    // silently swallow Back.
    window.location.hash = `/${target}`;
  }, []);

  return [tab, navigate];
}
