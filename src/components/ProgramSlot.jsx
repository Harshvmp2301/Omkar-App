import { ArrowRight } from "lucide-react";
import { upcomingEvents } from "../utils/events.js";
import { dateParts, countdownLabel } from "../utils/calendar.js";

/**
 * The homepage's upcoming-programmes slot.
 *
 * The homepage used to show nothing at all when every stored programme date
 * had passed — the feature card stepped aside and the visitor was left with no
 * sense of where the next programme would appear. This section is always
 * present: with real upcoming programmes it lists the next few as slots; with
 * none announced it holds ONE clearly-badged demo slot so the space reads as a
 * slot waiting for content rather than as a hole in the page.
 *
 * The demo slot carries no invented programme: it shows the badge and the
 * site's own "nothing announced yet" sentence, in the visitor's language.
 */
export default function ProgramSlot({ t, lang, events = [], onOpenCalendar }) {
  const list = upcomingEvents(events)
    .filter((e) => e && e.date)
    .slice(0, 3);

  return (
    <section className="section slot-section" aria-labelledby="upcoming-slot-title">
      <div className="section-head section-head--plain">
        <h2 className="section-title display" id="upcoming-slot-title">
          {t.upcomingPrograms}
        </h2>
      </div>

      {list.length > 0 ? (
        <ul className="slot-list">
          {list.map((e) => {
            const parts = dateParts(e.date, lang);
            return (
              <li className="program-slot" key={e.id}>
                <span className="slot-date" aria-hidden="true">
                  <b>{parts.day}</b>
                  <i>{parts.mon}</i>
                </span>
                <span className="slot-body">
                  <strong>{e.title}</strong>
                  {e.venue ? <em>{e.venue}</em> : null}
                </span>
                <span className="slot-count">{countdownLabel(e.date, t)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="program-slot program-slot--demo">
          <span className="slot-badge">{t.demoBadge}</span>
          <p className="note">{t.noUpcoming}</p>
        </div>
      )}

      <button type="button" className="about-link slot-cal" onClick={onOpenCalendar}>
        {t.viewCalendar} <ArrowRight size={14} aria-hidden="true" />
      </button>
    </section>
  );
}
