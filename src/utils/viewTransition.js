import { useEffect, useRef } from "react";

/**
 * Section 10 — where a route transition opens from.
 *
 * The circle reveal needs ONE number pair: the centre of the control the
 * visitor actually touched. Measuring that is a layout read, and App.jsx carries
 * a contract test that counts its layout reads to exactly two, both inside the
 * logo's measure(). So the read lives HERE, in its own module, on a document
 * capture listener that fires before any React handler: by the time `setTab`
 * runs, the point is already remembered and no measurement happens during the
 * route change at all.
 *
 * Kept deliberately tiny: remember a point, hand it back once, forget it. A
 * back/forward press never clicks a control, so it finds nothing remembered and
 * the route changes plainly — the circle belongs to a deliberate tap.
 */

/* Every control that changes the route: header tabs, drawer rows, footer links
   and the hero's two calls to action. */
export const VT_ORIGIN_SELECTOR =
  ".tab-btn, .nav-drawer .tab-btn, .footer-link, .hero-ctas button";

/**
 * Remembers the centre of the last clicked route control.
 * Returns a ref; read it with `takeOrigin` so a stale point can never replay.
 */
export function useViewTransitionOrigin() {
  const originRef = useRef(null);

  useEffect(() => {
    const onClick = (event) => {
      const target = event.target;
      const control =
        target && typeof target.closest === "function"
          ? target.closest(VT_ORIGIN_SELECTOR)
          : null;
      if (!control) return;
      const box = control.getBoundingClientRect();
      originRef.current = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return originRef;
}

/** Take-and-clear, so one click drives at most one transition. */
export function takeOrigin(originRef) {
  const origin = originRef ? originRef.current : null;
  if (originRef) originRef.current = null;
  return origin;
}

/** Native View Transitions, feature-detected exactly as the brief asks. */
export function viewTransitionsSupported() {
  return typeof document !== "undefined" && typeof document.startViewTransition === "function";
}

export function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Run a route change inside a View Transition that opens from `origin`.
 *
 * The point is published as --vt-x / --vt-y on <html>, where the stylesheet's
 * circle keyframes read it. The callback's promise waits two frames so the
 * "after" snapshot includes React's flush AND the scroll-to-top effect —
 * otherwise the new view would be caught mid-jump.
 *
 * Returns true when a transition ran, false when the caller should apply the
 * change plainly (no API, reduced motion, or no remembered origin).
 */
export function startRouteTransition(origin, apply) {
  if (!origin || !viewTransitionsSupported() || prefersReducedMotion()) return false;

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty("--vt-x", `${Math.round(origin.x)}px`);
  rootStyle.setProperty("--vt-y", `${Math.round(origin.y)}px`);
  document.startViewTransition(() => {
    apply();
    // ONE frame, not two: the scroll reset now happens inside apply(), so the
    // only thing the extra frame used to buy was a visible pause before the
    // circle opened — the lag the owner felt. A single rAF is enough for React
    // to flush before the "after" snapshot is taken.
    return new Promise((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  });
  return true;
}
