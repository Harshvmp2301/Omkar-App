/**
 * One clock for the whole site: the sky over Muscat.
 *
 * The Samithi's programs happen in Oman, but the site is read from anywhere —
 * a committee member in Bengaluru, a visitor in Chennai, a phone in London.
 * Every "is this today?", "has this passed?" and "how many days to go?" answer
 * used to come from `new Date()`, which is the READER's clock. Four hours ahead
 * of Muscat, that is already tomorrow: at 22:00 in Chennai the site said a
 * program starting tomorrow in Oman was starting today, and after midnight in
 * India it listed a program that had not yet begun in Oman as already past.
 * Around every festival date — exactly when the answer matters — the site
 * disagreed with the ground it describes.
 *
 * So the calendar day is resolved in `Asia/Muscat`, always, whatever the
 * device's own timezone is. Nothing here reads the device timezone at all.
 *
 * Muscat is UTC+4 and has never observed daylight saving, but this module does
 * not hard-code that: every answer is derived from the IANA zone through
 * `Intl.DateTimeFormat`, so if the rule ever changed the arithmetic would
 * follow it instead of silently drifting.
 *
 * The engine functions stay PURE and take an injectable `now`, exactly like the
 * calendar and events modules they feed — so a test can still ask "what would
 * this say at 23:30 on 31 March?" without touching the real clock. The reactive
 * half lives beside them in useMuscatToday.js.
 */

export const MUSCAT_TIME_ZONE = "Asia/Muscat";

const MS_PER_DAY = 86400000;

/* One formatter, built once. Constructing an Intl.DateTimeFormat is expensive
   relative to a date comparison, and these are called per event row. */
let dayFormatter = null;

function partsFormatter() {
  if (!dayFormatter) {
    dayFormatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: MUSCAT_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  }
  return dayFormatter;
}

/**
 * The calendar day in Muscat as { year, month (1-12), day } — the single place
 * the zone is consulted. Everything else below is arithmetic on these numbers.
 */
export function muscatParts(now = new Date()) {
  const parts = {};
  for (const part of partsFormatter().formatToParts(now)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour === 24 ? 0 : parts.hour, // some engines report midnight as 24
    minute: parts.minute,
    second: parts.second,
  };
}

/**
 * Today in Muscat as "YYYY-MM-DD" — the form every stored program date uses, so
 * the two can be compared as strings without either being parsed as a
 * timestamp. This is the replacement for `new Date().toISOString().slice(0,10)`,
 * which answered in UTC and so in the reader's own local day.
 */
export function muscatDay(now = new Date()) {
  const { year, month, day } = muscatParts(now);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The year in Muscat. Not `new Date().getFullYear()` — see muscatDay. */
export function muscatYear(now = new Date()) {
  return muscatParts(now).year;
}

/**
 * Muscat's offset from UTC in milliseconds, AT a given instant.
 *
 * Derived by asking the zone what its own local wall-clock reads there and
 * comparing that with the same instant in UTC. No hard-coded +4: the answer is
 * whatever the IANA database says for that moment, which keeps this correct
 * through any future rule change and correct at a zone boundary if one existed.
 */
export function muscatOffsetMs(now = new Date()) {
  const p = muscatParts(now);
  const asIfUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  // Truncate the instant's own milliseconds: formatToParts does not report them,
  // so they would otherwise show up as a spurious sub-second offset.
  return asIfUtc - (now.getTime() - (now.getTime() % 1000));
}

/**
 * The instant the next day begins in Muscat.
 *
 * Solved by iteration rather than by subtracting a fixed offset, because the
 * offset has to be measured at the moment being aimed at, not at the moment we
 * start from — near a midnight those differ. Two passes converge on any real
 * zone (the first guess lands within an hour of the answer, the second is
 * exact); a third is a guard that costs nothing.
 */
export function nextMuscatMidnight(now = new Date()) {
  const p = muscatParts(now);
  // The next local day, expressed as a wall-clock target in Muscat.
  const target = Date.UTC(p.year, p.month - 1, p.day + 1, 0, 0, 0);
  let instant = target - muscatOffsetMs(now);
  for (let i = 0; i < 3; i += 1) {
    const corrected = target - muscatOffsetMs(new Date(instant));
    if (corrected === instant) break;
    instant = corrected;
  }
  return instant;
}

/**
 * Milliseconds from `now` until the next midnight in Muscat — the moment every
 * "today" answer on the site changes. Always in (0, 24h]; never negative, so a
 * caller can hand it straight to setTimeout.
 *
 * This is what makes the date reactive instead of merely correct-on-load: a
 * page left open overnight re-reads the calendar at the right instant rather
 * than continuing to claim yesterday is today.
 */
export function msUntilMuscatMidnight(now = new Date()) {
  const from = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const until = nextMuscatMidnight(new Date(from));
  return Math.max(0, Math.min(MS_PER_DAY, until - from));
}

/**
 * Midnight in Muscat that begins the day `now` falls in — the local equivalent
 * of `new Date(y, m, d)`, which used the reader's own midnight. Subtracting two
 * of these gives whole Muscat calendar days, which is the unit every countdown
 * on the site is expressed in.
 */
export function muscatDayStart(now = new Date()) {
  const p = muscatParts(now);
  const target = Date.UTC(p.year, p.month - 1, p.day, 0, 0, 0);
  let instant = target - muscatOffsetMs(now);
  for (let i = 0; i < 3; i += 1) {
    const corrected = target - muscatOffsetMs(new Date(instant));
    if (corrected === instant) break;
    instant = corrected;
  }
  return instant;
}
