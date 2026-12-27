/**
 * The Samithi's standing programs, defined once.
 *
 * Round 66 freed the dashboard: events can be added, renamed in both
 * languages, and given a time of day. These three remain as the curated
 * FALLBACK the public site shows when the database holds nothing, and as
 * the Kannada pairing the row builder falls back to when a title's Kannada
 * name is left empty.
 *
 * `events.test.js` asserts these strings against the curated `eventsList` in
 * src/data/content.js, so the fallback and the built-in list cannot drift.
 */

import { annualOccurrence, dateOnly } from "./calendar.js";
import { muscatDay } from "./muscat.js";
import { listPublishedEvents, supabaseEnabled } from "./supabase.js";

export const EVENT_TITLES = [
  { en: "Omkar Jnanamrutha", kn: "ಓಂಕಾರ ಜ್ಞಾನಾಮೃತ" },
  { en: "Omkar Naadamrutha", kn: "ಓಂಕಾರ ನಾದಾಮೃತ" },
  { en: "Sri Anjaneya Pooje", kn: "ಶ್ರೀ ಆಂಜನೇಯ ಪೂಜೆ" },
];

/** Every program is held at the temple, so nobody types it. */
export const DEFAULT_VENUE = {
  en: "Sri Krishna Temple, Darsait, Muscat",
  kn: "ಶ್ರೀ ಕೃಷ್ಣ ದೇವಸ್ಥಾನ, ದಾರ್ಸೈಟ್, ಮಸ್ಕತ್",
};

/** Darsait, in the one Kannada spelling the site uses. */
export const DARSAIT_KN = "ದಾರ್ಸೈಟ್";
const DARSAIT_TYPO = "ದಾರ್ಸೈತ್";

/**
 * Fix the town's name in Kannada text that came from the database.
 *
 * The dashboard used to write Darsait with the wrong letter, and that text is
 * still stored in the `location_kn` column of every row saved back then. A
 * row's venue wins over the built-in one, so without this the old spelling
 * walks back onto the Events page no matter what the rest of the site says.
 * Correcting it as the row is read means nobody has to edit rows by hand — and
 * doing it on the way in means fresh rows are clean too.
 *
 * Anything that is not a string (a missing column, for instance) is passed
 * through untouched.
 */
export function correctDarsait(text) {
  if (typeof text !== "string") return text;
  return text.split(DARSAIT_TYPO).join(DARSAIT_KN);
}

export const TITLE_EN = EVENT_TITLES.map((t) => t.en);

/** The Kannada name that belongs to an English title ("" when unknown). */
export function titleKnFor(titleEn) {
  const match = EVENT_TITLES.find((t) => t.en === titleEn);
  return match ? match.kn : "";
}

/**
 * A database row → the shape the public event list already uses
 * ({ id, date, day, mon, title, guest, venue }).
 *
 * Anything the row leaves empty falls back to the Samithi's standing details,
 * so a half-filled row still renders as a complete, correct programme.
 */
export function mapEventRow(row = {}, lang = "en") {
  const kn = lang === "kn";
  const date = dateOnly(row.starts_at);

  return {
    id: row.id || `db-${row.title_en || "event"}`,
    date,
    // Used only when there is no date yet; the row shows "TBA" beside it.
    day: "—",
    mon: "",
    title: correctDarsait((kn ? row.title_kn : row.title_en) || row.title_en || ""),
    // Guest names are stored in the description columns — the dashboard labels
    // the field "Guest" and nothing else writes there.
    guest: correctDarsait((kn ? row.description_kn : row.description_en) || row.description_en || null),
    venue: correctDarsait((kn ? row.location_kn : row.location_en) || DEFAULT_VENUE[kn ? "kn" : "en"]),
    // Round 66: the time of day the dashboard stores beside the date.
    // Free text ("6:30 PM", "ಸಂಜೆ 6:30") — shown wherever the date is shown.
    time: String(row.time_text || "").trim(),
  };
}

/**
 * The dashboard's simplified form → a database row.
 *
 * The form only collects a title (from a dropdown), an optional date and the
 * guest names. Everything else the site needs is filled in here:
 *
 *   · the venue is always the temple
 *   · date_label is cleared — an event without a date shows "TBA" on the site
 *     by itself, so there is no label for anyone to type or forget
 *   · the link field is cleared, and ordering is by date
 */
export function eventRowFromForm(form = {}) {
  const titleEn = String(form.title_en || "").trim();
  const titleKn =
    correctDarsait(String(form.title_kn || "").trim()) || titleKnFor(titleEn) || null;
  const guest = (value) => correctDarsait(String(value || "").trim()) || null;

  return {
    title_en: titleEn,
    title_kn: titleKn,
    description_en: guest(form.guest_en),
    description_kn: guest(form.guest_kn),
    starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
    time_text: String(form.time_text || "").trim() || null,
    date_label_en: null,
    date_label_kn: null,
    location_en: DEFAULT_VENUE.en,
    location_kn: DEFAULT_VENUE.kn,
    url: null,
    published: Boolean(form.published),
  };
}

/**
 * Published rows for the public site. [] when Supabase is not configured, is
 * unreachable, or is empty — the caller then keeps the curated list, the same
 * contract the video and blog feeds use.
 */
export async function fetchEventRows() {
  if (!supabaseEnabled) return [];

  const { ok, rows } = await listPublishedEvents();
  if (!ok || !Array.isArray(rows)) return [];
  return rows.filter((r) => r && r.title_en);
}

/**
 * The three programmes, with anything maintained in the dashboard laid over
 * the top of them.
 *
 * This is a per-programme merge, not a wholesale swap, and that distinction
 * matters: if the Samithi sets a date for Naadamrutha, the other two
 * programmes must stay on the page exactly as they are. A row only ever
 * replaces the programme it names, and only the details it actually carries —
 * so the guest's name can be filled in this month and changed the next, and
 * nothing is lost in between.
 *
 * The date is the one exception: a row with no date means the Samithi has not
 * announced one, and the site says TBA. It does not fall back to the built-in
 * date, which may be a date that has already passed.
 *
 * Rows whose title is not one of the three (a future year, a new programme)
 * are appended rather than dropped.
 */
export function mergeEvents(curated = [], rows = [], lang = "en") {
  if (!Array.isArray(rows) || rows.length === 0) return curated;

  const byTitle = new Map();
  for (const row of rows) {
    const kn = lang === "kn";
    const key = (kn ? row.title_kn : row.title_en) || row.title_en;
    if (key) byTitle.set(key, row);
  }

  const merged = curated.map((entry) => {
    const row = byTitle.get(entry.title);
    if (!row) return entry;
    byTitle.delete(entry.title);

    const live = mapEventRow(row, lang);
    return {
      // Keep the curated id: the reminder bells are stored per id in
      // localStorage, so a new id would silently forget someone's reminder.
      id: entry.id,
      // The row decides the date — empty means TBA, not a fallback.
      date: live.date,
      day: "—",
      mon: "",
      title: live.title || entry.title,
      guest: live.guest || entry.guest,
      venue: live.venue || entry.venue,
      // Round 68: the stored time of day must survive the merge — this is
      // exactly the row the Events page and the homepage render, and the
      // clock chip (and the .ics file) read `time` off it.
      time: live.time || entry.time || "",
    };
  });

  for (const row of byTitle.values()) merged.push(mapEventRow(row, lang));
  return merged;
}

/**
 * Move every program's date onto its occurrence in the current year — the
 * same-year view, past dates included.
 *
 * The Samithi's programs repeat every year, so the year in a stored date is
 * only a starting point: set 1 April once and the site shows 1 April next year
 * too, without anyone opening the dashboard in January. A date already set for
 * a future year is left where it is.
 *
 * This is what the LAMPS render (through diya.js, a lamp stays lit to year end
 * after its programme has finished) and what the panchang calendar pages
 * through. It is deliberately NOT what the program rows render: those use
 * `upcomingEvents`, so a programme that has already happened this year can
 * never be presented as upcoming.
 */
export function rollDates(events = [], now = new Date()) {
  return events.map((event) => {
    const date = annualOccurrence(event.date, now);
    return date === event.date ? event : { ...event, date };
  });
}

/**
 * The programs a visitor may still act on — at the dates the Samithi stored,
 * and at nothing else (round 30).
 *
 * The dashboard is where a committee decision becomes a date. Until this
 * round the public list re-dated a program whose day had passed to the same
 * day NEXT year, so on 10 October 2026 a visitor read "1 Apr 2027, 173 days
 * to go" while the dashboard — correctly — said 01 Apr 2026. Two truths on
 * two screens: the owner's complaint was exactly that drift.
 *
 * The rule now: a dated program appears while its stored date is today or
 * later, and leaves the upcoming list once that date is past — it has
 * happened. No year anybody did not enter ever reaches a visitor. The
 * dashboard keeps every row (it is the record), the lamps keep `rollDates`
 * (a lamp stays lit until New Year), and the festival calendar computes its
 * own dates; only THIS list changed, and it now agrees with the dashboard
 * line for line.
 *
 * A program with no date (TBA) has no place in time: it keeps its order at
 * the end of the list and renders as TBA, exactly as before. Sorting is
 * stable, so programs sharing a date keep their stored order.
 */
export function upcomingEvents(events = [], now = new Date()) {
  const list = Array.isArray(events) ? events : [];
  /* Section 12: this line used to be `dateOnly(now.toISOString())` — today in
     UTC, and in practice the reader's own day once localised. A program that
     has not started yet in Oman could therefore drop off the upcoming list
     while a reader in India was already in the next day. Both sides of this
     comparison are now plain Muscat calendar days. */
  const today = muscatDay(now);

  return list
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => !event || !event.date || dateOnly(event.date) >= today)
    .sort((a, b) => {
      const left = a.event && a.event.date;
      const right = b.event && b.event.date;
      if (left && right) {
        if (left === right) return a.index - b.index;
        return left < right ? -1 : 1;
      }
      if (left) return -1;
      if (right) return 1;
      return a.index - b.index;
    })
    .map(({ event }) => event);
}

/**
 * The one program to put in front of a visitor: the next dated one.
 *
 * The homepage leads with a single featured program, and "next" has to mean
 * next — a program that finished yesterday must not be the headline, and a
 * year nobody entered must not be the headline either. It is the first dated
 * programme of `upcomingEvents`, which is sorted, so the featured card and
 * the first row of the list can never disagree about what is next. With no
 * dated program ahead (this year's programmes are behind the Samithi and the
 * dashboard has not entered the next ones yet) a TBA row may still lead —
 * there is a program, its date is simply not announced — and with nothing at
 * all ahead this returns null and the homepage block steps aside.
 */
export function nextEvent(events = [], now = new Date()) {
  const list = Array.isArray(events) ? events : [];
  const ahead = upcomingEvents(list, now);
  return ahead.find((e) => e && e.date) || ahead[0] || null;
}

/**
 * The public programme list, from the database to the page: the Samithi's
 * published rows laid over the curated list, at the dates exactly as they
 * were stored (round 31 — the year-roll lived here before, and it is gone).
 * App asks this one list the three questions it needs: `sortedByDate` for the
 * Events page (the year's record, past included), `upcomingEvents` for the
 * homepage, the bells and the reminder line, and `rollDates` for the lamps.
 */
export async function loadEvents(curated = [], lang = "en") {
  const rows = await fetchEventRows();
  return mergeEvents(curated, rows, lang);
}

/**
 * The year's record: every program at its stored date, soonest first, undated
 * rows last. This is what the Events tab renders — a visitor who wants to
 * check when a past program was finds it here, marked "Held", exactly as the
 * dashboard stores it.
 */
export function sortedByDate(events = []) {
  const list = Array.isArray(events) ? events : [];
  return list
    .map((event, index) => ({ event, index }))
    .sort((a, b) => {
      const left = a.event && a.event.date;
      const right = b.event && b.event.date;
      if (left && right) {
        if (left === right) return a.index - b.index;
        return left < right ? -1 : 1;
      }
      if (left) return -1;
      if (right) return 1;
      return a.index - b.index;
    })
    .map(({ event }) => event);
}

/**
 * Round 79 (audit phase 6): the accurate schema.org Event markup for one
 * programme row.
 *
 * Built ONLY from what the row actually carries — its stored title, its
 * stored date and its venue — plus the two facts the site states everywhere
 * already: the programmes happen in person at the temple, and who organises
 * them. A row without a date returns null: TBA means the date is not
 * published, and the markup must never invent one (the same ruling the list,
 * the bells and the .ics files follow since round 30). The row's `time` is
 * free-form admin text ("6:30 PM"), never an ISO clock, so `startDate` stays
 * the stored date-only value — honest and valid schema.org. Nothing else is
 * claimed: no offers, no tickets, no end date, no attendance URL.
 */
export function eventSchemaOrg(e, lang = "en") {
  if (!e || !e.date || !e.title) return null;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: e.title,
    startDate: e.date,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: e.venue || DEFAULT_VENUE[lang === "kn" ? "kn" : "en"],
    },
    organizer: {
      "@type": "Organization",
      name: "Omkar Samithi",
      url: "https://omkarsamithi.com/",
    },
    inLanguage: lang === "kn" ? "kn" : "en",
  };
}

/**
 * Serialize a schema.org object for a `<script type="application/ld+json">`
 * data block.
 *
 * `JSON.stringify` escapes quotes and backslashes but NOT `<`, and an HTML
 * parser ends a script element at the first `</script` it sees — it does not
 * care that the characters are inside a JSON string. `name` and `location.name`
 * come straight off an event row, which is dashboard-entered free text, so a
 * title carrying `</script>` would close the block early and the rest would be
 * parsed as markup. Replacing `<` with its JSON escape closes that: `\u003c` is
 * the same character to `JSON.parse`, so the structured data is byte-for-byte
 * equivalent to a crawler, and there is no `<` left in the text to end the
 * element.
 *
 * This is defence in depth, not a hole being exploited today: the CSP in
 * vercel.json has no `'unsafe-inline'` in script-src, so an injected `<script>`
 * or inline event handler is already blocked. What survives that CSP is a
 * `<meta http-equiv="refresh">` redirect and corrupted markup, which is enough
 * to be worth one replace call.
 */
export function jsonLdText(ld) {
  return JSON.stringify(ld).replace(/</g, "\\u003c");
}
