import { Fragment } from "react";
import { User, MapPin, Bell, BellRing, CalendarPlus, Clock } from "lucide-react";
import { eventSchemaOrg, jsonLdText } from "../utils/events.js";
import { dateParts, countdownLabel, formatFullDate, downloadIcs } from "../utils/calendar.js";
import FestivalCalendar from "./FestivalCalendar.jsx";
import { useMuscatToday } from "../utils/useMuscatToday.js";

/**
 * The program list and the festival calendar below it.
 *
 * `events` arrives already merged from App: the Samithi's stored dates laid
 * over the curated list, each at its NEXT occurrence (App asks for
 * `upcomingEvents`). Everything on this page reads that one list — the rows,
 * the times a reminder can be set for, the .ics downloads and the program chips
 * in the calendar — so none of them can contradict another.
 *
 * This view deliberately does not fetch them itself — doing so is what let
 * the calendar show a date the list had already replaced. The rows carry
 * exactly the dates the dashboard stores (round 30): a programme whose date
 * has passed has happened, so it leaves the upcoming list rather than being
 * re-dated into a year nobody entered. With nothing ahead, one plain line
 * says so, in both languages.
 */
export default function EventsView({ t, lang, events, notify, onToggleNotify, flash }) {
  /* Section 12: "past" is judged against today IN MUSCAT, and it stays correct
     on a page left open overnight — the hook re-reads the date at Muscat
     midnight. `new Date().toISOString().slice(0, 10)` answered in UTC, so for
     four hours every evening an Indian reader saw a program that had not yet
     happened in Oman marked as already past. */
  const today = useMuscatToday();

  const handleIcs = (e) => {
    const ok = downloadIcs({
      title: e.title,
      dateISO: e.date,
      venue: e.venue,
      description: `${t.appName}${e.guest ? ` — ${e.guest}` : ""}`,
      // Round 68: the saved time of day rides into the calendar file.
      timeText: e.time,
    });
    flash(ok ? t.icsDownloaded : t.tbaDate);
  };

  return (
    <div className="section section--narrow">
      <div className="section-head reveal">
        <h1 className="section-title display">{t.allPrograms}</h1>
        <span className="note">{t.sampleDates}</span>
      </div>

      {events.length === 0 ? <p className="note events-empty">{t.noUpcoming}</p> : null}

      <div className="event-list">
        {events.map((e) => {
          const parts = e.date ? dateParts(e.date, lang) : { day: e.day, mon: e.mon };
          const countdown = countdownLabel(e.date, t);
          const past = Boolean(e.date) && e.date < today;
          // Round 79: accurate schema.org Event markup rides beside each row
          // that carries a stored date — and only those (eventSchemaOrg
          // returns null for a TBA row, which must never get an invented
          // date in the document head either).
          const ld = eventSchemaOrg(e, lang);
          return (
            <Fragment key={e.id}>
              {ld && (
                <script
                  type="application/ld+json"
                  dangerouslySetInnerHTML={{ __html: jsonLdText(ld) }}
                />
              )}
              <div className="event-row">
              <div className="event-date">
                <span className="event-day display">{parts.day}</span>
                <span className="event-mon">{parts.mon}</span>
              </div>
              <div className="event-info">
                <p className="event-title display">{e.title}</p>
                <div className="event-sub">
                  {e.time && (
                    <span>
                      <Clock size={12} aria-hidden="true" /> {e.time}
                    </span>
                  )}
                  {e.guest && (
                    <span>
                      <User size={12} aria-hidden="true" /> {e.guest}
                    </span>
                  )}
                  <span>
                    <MapPin size={12} aria-hidden="true" /> {e.venue}
                  </span>
                  {past ? (
                    <span className="countdown-chip muted-chip">{t.held}</span>
                  ) : countdown ? (
                    <span className="countdown-chip" title={formatFullDate(e.date, lang)}>
                      ⏳ {countdown}
                    </span>
                  ) : (
                    !e.date && <span className="countdown-chip muted-chip">{t.tbaDate}</span>
                  )}
                </div>
              </div>
              {past ? null : (
              <div className="event-actions">
                <button
                  type="button"
                  className="bell-btn"
                  onClick={() => onToggleNotify(e.id, e.title)}
                  title={notify[e.id] ? t.remindersOn : t.remindersOff}
                  aria-label={notify[e.id] ? t.remindersOn : t.remindersOff}
                  aria-pressed={!!notify[e.id]}
                >
                  {notify[e.id] ? (
                    <BellRing size={18} color="var(--gold-bright)" aria-hidden="true" />
                  ) : (
                    <Bell size={18} color="var(--muted)" aria-hidden="true" />
                  )}
                </button>
                {/* Add-to-Calendar is always present; dimmed until the date is known */}
                <button
                  type="button"
                  className={`ics-btn ${e.date ? "" : "dimmed"}`}
                  onClick={() => handleIcs(e)}
                  title={e.date ? t.addToCalendar : t.tbaDate}
                  aria-label={`${t.addToCalendar}: ${e.title}`}
                >
                  <CalendarPlus size={15} aria-hidden="true" />
                  <span className="ics-label">{t.addToCalendar}</span>
                </button>
              </div>
              )}
              </div>
            </Fragment>
          );
        })}
      </div>

      {/* Full month-grid festival calendar (yellow wall-calendar style) */}
      <div className="section-head section-head--gap reveal">
        <h2 className="section-title display">{t.festivalCalendar}</h2>
        <span className="note">{t.festivalNote}</span>
      </div>
      <FestivalCalendar t={t} lang={lang} events={events} flash={flash} />
    </div>
  );
}
