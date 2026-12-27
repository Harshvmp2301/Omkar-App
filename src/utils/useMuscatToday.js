import { useEffect, useState } from "react";
import { msUntilMuscatMidnight, muscatDay } from "./muscat.js";

/**
 * Today's date in Muscat, as state that updates itself.
 *
 * `muscatDay()` on its own is correct but STATIC: a page opened at 23:50 and
 * left open would keep claiming that day is today for as long as the tab lived,
 * which is exactly when a festival eve is being watched. This hook re-reads the
 * clock at the moment the answer actually changes — midnight in Muscat — so the
 * program list, the countdowns and the calendar highlight all turn over on their
 * own, with no refresh.
 *
 * Three triggers, because a timeout alone is not enough on a phone:
 *
 *  · the timeout, aimed at the next Muscat midnight (plus a small margin, so a
 *    timer that fires a few milliseconds early re-reads the same day and simply
 *    re-arms instead of showing yesterday).
 *  · `visibilitychange` — a backgrounded tab throttles timers to once a minute
 *    or worse, and iOS suspends them entirely, so the timer cannot be trusted to
 *    have fired while the tab was away. On return, re-read immediately.
 *  · `pageshow` with `persisted` — a page restored from the back/forward cache
 *    resumes with its old JavaScript heap and none of its timers, so it would
 *    otherwise come back showing the day it was first opened on.
 *
 * Both listeners and the timer are re-armed after every change, and everything
 * is torn down on unmount.
 */

/* Timers can fire a hair early; asking again one second later is always the new
   day, and costs nothing. */
const MARGIN_MS = 1000;

export function useMuscatToday(now = () => new Date()) {
  const [today, setToday] = useState(() => muscatDay(now()));

  useEffect(() => {
    let alive = true;
    let timer = 0;

    const refresh = () => {
      if (!alive) return;
      const day = muscatDay(now());
      setToday((previous) => (previous === day ? previous : day));
      arm();
    };

    const arm = () => {
      if (timer) clearTimeout(timer);
      // A long timeout is clamped by some engines (~24.8 days is the documented
      // ceiling), and this one is always under a day, so no chaining is needed.
      timer = setTimeout(refresh, msUntilMuscatMidnight(now()) + MARGIN_MS);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const onPageShow = (event) => {
      // Only a restored page needs this; a fresh load has just read the clock.
      if (event && event.persisted) refresh();
    };

    arm();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    // The date is re-read on the first effect run too, so a page hydrated from
    // server-rendered HTML cannot keep yesterday's date.
    refresh();

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
    // `now` is a caller-supplied clock for tests; identity changes re-arm it.
  }, [now]);

  return today;
}

export default useMuscatToday;
