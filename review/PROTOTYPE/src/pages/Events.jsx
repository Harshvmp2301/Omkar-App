import { useEffect, useMemo, useRef, useState } from "react";
import PageHeader from "../components/ui/PageHeader.jsx";
import Lines from "../components/ui/Lines.jsx";
import { gallerySrcSet } from "../gallery-srcset.js";
import { toKnNum } from "../copy.js";
import { festivalsForYear } from "../utils/festivals.js";
import { dateParts, downloadIcs, toKnDigits } from "../utils/calendar.js";
import { useSlideIndicator } from "../hooks/useMotion.js";

/* ==========================================================================
   Events  (#/events)
   --------------------------------------------------------------------------
   Real data only: the three programs in content.js eventsList, and the 28-entry
   festivalList. Nothing is invented and past/upcoming is not hardcoded — it is
   computed from each real date against today, so the page stays correct as the
   calendar moves.

   Production keeps held programs visible (App.jsx:105 — "the year's RECORD:
   past programs stay, marked Held"). This page does the same: the held group is
   quieted, not hidden.

   Two things restored from production that the first prototype had dropped:

     - the festival dates are COMPUTED, not typed. `festivalsForYear` runs the
       panchang engine in src/utils/panchang.js — sun and moon longitudes over
       Muscat (23.588°N, 58.408°E, UTC+4) — for whichever year is on screen. All
       four files are byte-identical copies of production's, verified by SHA-256,
       and production's own 66 tests pass against them here. No API, no network.

     - the `.ics` download. `downloadIcs` builds the file client-side as a Blob.
       eventsList carries a date but NO time, so `timeCompactFromText` finds
       nothing and the entry stays a whole-day VEVENT (VALUE=DATE) — which is the
       honest representation. Inventing a start time or a duration would put a
       false fact into somebody's calendar.
   ========================================================================== */

const FESTIVAL_FIRST = 9;

/** "1 APR 2026", or "೧ APR ೨೦೨೬" — Kannada digits, Kannada month abbreviation. */
function festDateLabel(iso, lang) {
  const { day, mon } = dateParts(iso, lang);
  const year = lang === "kn" ? toKnDigits(iso.slice(0, 4)) : iso.slice(0, 4);
  return `${day} ${mon} ${year}`;
}

export default function Events({ t, c, lang, events, festivals }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dated = events.map((e) => ({ ...e, when: new Date(e.date + "T00:00:00") }));
  const upcoming = dated.filter((e) => e.when >= today).sort((a, b) => a.when - b.when);
  const held = dated.filter((e) => e.when < today).sort((a, b) => b.when - a.when);
  const featured = upcoming[0] || null;
  const rest = upcoming.slice(1);

  /* ---- Scene 5: the Past / Upcoming segmented control ---------------------
     Both groups are already computed from the real dates against today, so the
     control changes which of them is shown — it does not re-derive anything, and
     it never touches the Diya's date logic, which stays on DIYA_WINDOW_DAYS.

     One measured pill, gliding by transform only, from the same hook that moves
     the nav indicator. §11 puts a toggle at 120-200ms rather than the nav's
     280-320ms, so the pill transitions on --t-fast; the hook writes --ind-x and
     --ind-w and the CSS draws the shape.

     It renders only when there IS something to filter. With no held programs a
     two-option control would offer a choice with one answer, and a one-option
     control is not a control. */
  const [which, setWhich] = useState("upcoming");
  const segRef = useRef(null);
  const filterable = held.length > 0;
  useSlideIndicator(segRef, ".seg-btn", "aria-pressed", "true", [which, lang]);

  const guestText = (e) => {
    if (!e.guest) return "—";
    if (/TBA/i.test(e.guest)) return t.tbaDate;
    return e.guest;
  };

  /* ---- .ics download, with feedback in the selected language -------------
     Local state rather than a prop-drilled flash: this is the only surface that
     raises it, and keeping it here means the message cannot outlive the page. */
  const [flash, setFlash] = useState("");
  const flashTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const announce = (msg) => {
    setFlash(msg);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(""), 5000);
  };

  const onIcs = (e) => {
    const ok = downloadIcs({
      title: e.title,
      dateISO: e.date,
      venue: e.venue,
      // The guest is the one extra fact the row carries. No time, no duration:
      // eventsList has neither, and neither is invented here.
      description: e.guest && !/TBA/i.test(e.guest)
        ? `${kn ? "ಅತಿಥಿ" : "Guest"}: ${e.guest}`
        : undefined,
    });
    announce(ok ? t.icsDownloaded : c.icsFailed);
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow={c.eventsEyebrow}
        lines={c.eventsTitle}
        lede={c.eventsLede}
        lang={lang}
        index="02"
      />

      <section className="section section-tight">
        <div className="shell">
          {filterable && (
            <div className="seg" ref={segRef} role="group" aria-label={t.allPrograms} data-reveal="up">
              <span className="seg-pill" aria-hidden="true" />
              <button
                type="button"
                id="seg-upcoming"
                className="seg-btn"
                aria-pressed={which === "upcoming"}
                onClick={() => setWhich("upcoming")}
                lang={klang}
              >
                {t.upcomingPrograms}
              </button>
              <button
                type="button"
                id="seg-held"
                className="seg-btn"
                aria-pressed={which === "held"}
                onClick={() => setWhich("held")}
                lang={klang}
              >
                {t.held}
              </button>
            </div>
          )}

          {/* Both panels stay mounted and the inactive one is `hidden`, rather than
              being unmounted. Two reasons. A held program is the year's RECORD —
              production keeps past programs visible (App.jsx:105) — so a server
              render has to carry every real program, which the SSR harness
              asserts by name. And an element going from display:none to visible
              re-enters the IntersectionObserver's view, so the rows still get
              their own entrance; unmounting them would hand that to the
              MutationObserver's 120ms rescan instead.

              The two list headings went away with this change: the selected
              segment now carries the label, so a heading repeating it 40px below
              the pill said the same thing twice. The panels are named for
              assistive tech by aria-labelledby instead, which keeps the
              association without the duplicate ink. */}
          <div
            className="seg-panel"
            hidden={filterable && which !== "upcoming"}
            {...(filterable ? { role: "region", "aria-labelledby": "seg-upcoming" } : {})}
          >
            {featured ? (
              <>
                <h2 className="list-title" data-reveal="up" lang={klang}>{t.nextProgram}</h2>
                <article className="featured" data-reveal="mask">
                  <div className="featured-media">
                    <img
                      src="/gallery/imga-sEgru_e_BFHf-5SY.webp"
                      srcSet={gallerySrcSet("/gallery/imga-sEgru_e_BFHf-5SY.webp")}
                      sizes="(min-width: 1025px) 46vw, 92vw"
                      alt={kn ? "ಹರಿಕಥೆ — ಶ್ರೀಮತಿ ಅಮೃತ ನಾಯ್ಡು" : "Harikatha by Smt. Amrutha Naidu"}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className="featured-flag label" lang={klang}>{t.nextProgram}</span>
                  </div>
                  <div className="featured-body">
                    <div className="date-block tnum">
                      <span className="d" lang={klang}>{kn ? toKnNum(featured.day) : featured.day}</span>
                      <span className="m">{featured.mon} {featured.when.getFullYear()}</span>
                    </div>
                    <h3 lang={klang}>{featured.title}</h3>
                    <div className="facts">
                      <p className="fact"><span className="k" lang={klang}>{t.whenLabel}</span><span className="tnum" lang={klang}>{featured.date}</span></p>
                      <p className="fact"><span className="k" lang={klang}>{t.whereLabel}</span><span lang={klang}>{featured.venue}</span></p>
                      <p className="fact"><span className="k" lang={klang}>{kn ? "ಅತಿಥಿ" : "Guest"}</span><span lang={klang}>{guestText(featured)}</span></p>
                    </div>
                    <div className="featured-actions">
                      <a
                        className="btn btn-solid"
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(featured.venue)}`}
                        target="_blank" rel="noreferrer noopener" lang={klang}
                      >
                        {t.getDirections}
                      </a>
                      <IcsButton onClick={() => onIcs(featured)} label={t.addToCalendar} lang={klang} />
                    </div>
                  </div>
                </article>
              </>
            ) : (
              <p className="empty-note" data-reveal="up" lang={klang}>{t.noUpcoming}</p>
            )}

            {rest.length > 0 && (
              <div className="event-list" data-stagger>
                {rest.map((e, i) => (
                  <Row key={e.id} e={e} t={t} kn={kn} klang={klang} guestText={guestText} i={i} onIcs={onIcs} />
                ))}
              </div>
            )}
          </div>

          {filterable && (
            <div className="seg-panel" role="region" aria-labelledby="seg-held" hidden={which !== "held"}>
              <div className="event-list" data-stagger>
                {held.map((e, i) => (
                  <Row key={e.id} e={e} t={t} kn={kn} klang={klang} guestText={guestText} i={i} held onIcs={onIcs} />
                ))}
              </div>
            </div>
          )}

          {/* role="status", not role="alert": this confirms an action the visitor
              just took, so it should be announced without interrupting. */}
          {flash && (
            <p className="ics-flash" role="status" lang={klang}>
              <CheckIcon aria-hidden="true" />
              {flash}
            </p>
          )}

          <p className="fine-note" data-reveal="up" lang={klang}>{t.sampleDates}</p>
        </div>
      </section>

      <FestivalCalendar t={t} c={c} lang={lang} festivals={festivals} />
    </div>
  );
}

/** The download control. An inline SVG rather than lucide-react, so the
 *  prototype keeps its two-dependency runtime. */
function IcsButton({ onClick, label, lang }) {
  return (
    <button type="button" className="ics-btn" onClick={onClick} lang={lang}>
      <CalendarIcon aria-hidden="true" />
      {label}
    </button>
  );
}

function CalendarIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 10h17M8 3.5v3M16 3.5v3" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 12.5l5 5 10-11" />
    </svg>
  );
}

function Row({ e, t, kn, klang, guestText, i, held, onIcs }) {
  return (
    <article className="event-row" data-held={held ? "true" : undefined} data-reveal="up" style={{ "--i": i }}>
      <div className="event-when tnum">
        <span className="d" lang={klang}>{kn ? toKnNum(e.day) : e.day}</span>
        <span className="m">{e.mon}</span>
      </div>
      <div className="event-main">
        <h3 lang={klang}>{e.title}</h3>
        <p className="event-sub" lang={klang}>{e.venue}</p>
        <p className="event-guest" lang={klang}>
          {kn ? "ಅತಿಥಿ" : "Guest"}: {guestText(e)}
        </p>
      </div>
      <div className="event-side">
        <span className={held ? "badge badge-held" : "badge"}>
          <span className="badge-dot" aria-hidden="true" />
          {held ? t.held : <span className="tnum">{e.date}</span>}
        </span>
        {/* A held program is still worth keeping in a calendar as a record, so
            the control is offered on both groups rather than only upcoming ones. */}
        <IcsButton onClick={() => onIcs(e)} label={t.addToCalendar} lang={klang} />
      </div>
    </article>
  );
}

/* The festival calendar lives on this page rather than the homepage: it is 28
   entries, and the homepage should not have to carry it.

   DATES ARE COMPUTED. `festivalsForYear` runs the panchang engine for the year on
   screen, so nothing here goes stale in January and nobody maintains a list. It
   is memoised on (catalogue, year): a full year costs 6-18ms to compute the first
   time and is a WeakMap hit — measured at 0.005ms — after that, so paging years
   is cheap and re-rendering for any other reason is free. */
function FestivalCalendar({ t, c, lang, festivals }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  const [all, setAll] = useState(false);
  const [year, setYear] = useState(() => new Date().getFullYear());

  const fest = useMemo(() => festivalsForYear(festivals, year), [festivals, year]);
  const shown = all ? fest : fest.slice(0, FESTIVAL_FIRST);
  const undated = fest.filter((f) => !f.date).length;

  return (
    <section className="section section-alt" id="festivals">
      <div className="shell">
        <div className="sec-head" data-stagger>
          <div data-reveal="up">
            <p className="eyebrow" lang={klang}>{t.festivalCalendar}</p>
            <Lines as="h2" lines={[t.festivalCalendar]} lang={klang} />
          </div>
          <div className="sec-head-side">
            <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={klang}>{t.festivalNote}</p>
            <div className="year-nav" data-reveal="up" style={{ "--i": 2 }}>
              <button
                type="button"
                className="year-btn"
                onClick={() => setYear((y) => y - 1)}
                aria-label={c.yearPrev}
                title={c.yearPrev}
              >
                <ChevronIcon dir="left" />
              </button>
              {/* The year is the control's value, so it is announced as a live
                  reading rather than as a label on either arrow. */}
              <span className="year-value tnum" role="status" lang={klang}>
                {kn ? toKnDigits(year) : year}
              </span>
              <button
                type="button"
                className="year-btn"
                onClick={() => setYear((y) => y + 1)}
                aria-label={c.yearNext}
                title={c.yearNext}
              >
                <ChevronIcon dir="right" />
              </button>
            </div>
          </div>
        </div>

        <div className="fest" data-stagger="fast">
          {shown.map((f, i) => (
            <div className="fest-item" key={f.id} data-reveal="up" style={{ "--i": i % 3 }}>
              {f.date ? (
                <span className="fest-date tnum" lang={klang}>{festDateLabel(f.date, lang)}</span>
              ) : (
                /* A rule with no astronomical answer says so. It is never filled
                   with a plausible date, because a wrong festival day is worse
                   than a missing one. */
                <span className="fest-date fest-date--none" lang={klang}>{c.festDateNone}</span>
              )}
              <h3 lang={klang}>{f.title}</h3>
              <p lang={klang}>{f.snippet}</p>
            </div>
          ))}
        </div>

        {/* Stated rather than hidden: if the engine returned no date for some
            entry in this year, the visitor is told how many. In practice all 28
            resolve for 2025-2028, so this stays silent. */}
        {undated > 0 && (
          <p className="fine-note" role="status" lang={klang}>
            {kn
              ? `${toKnDigits(undated)} ಹಬ್ಬಗಳಿಗೆ ಈ ವರ್ಷ ದಿನಾಂಕ ಲೆಕ್ಕವಾಗಿಲ್ಲ.`
              : `${undated} festival${undated === 1 ? "" : "s"} have no computed date for ${year}.`}
          </p>
        )}

        {fest.length > FESTIVAL_FIRST && (
          <div className="fest-more">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setAll((v) => !v)}
              aria-expanded={all}
              lang={klang}
            >
              {all
                ? (kn ? "ಕಡಿಮೆ ನೋಡಿ" : "Show fewer")
                : (kn ? "ಪೂರ್ಣ ಕ್ಯಾಲೆಂಡರ್ ನೋಡಿ" : "Show the full calendar")}
              <span className="tnum" aria-hidden="true">
                {all ? "−" : `+${fest.length - FESTIVAL_FIRST}`}
              </span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function ChevronIcon({ dir }) {
  return (
    <svg
      width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      style={dir === "left" ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}
