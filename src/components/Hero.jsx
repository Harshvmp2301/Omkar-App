import Diya from "./Diya.jsx";
import { litDiyas } from "../utils/diya.js";

/**
 * The first screen.
 *
 * It answers the three questions a visitor arrives with, in order: who this
 * is, what the Samithi does and where, and what to do next. The logo above
 * carries the brand, so this block does not repeat it or decorate around it —
 * one identity line, one sentence, two ways in. The lamps stay: they are the
 * Samithi's own year, lighting up as each program approaches.
 *
 * The hero's stage is deliberately BLANK for now — no photograph, no
 * watercolor, just the page ground and the ambient halo behind the logo. The
 * backdrop image will be decided later; when it is, this is where it returns.
 * The place sits as an eyebrow between tapered rules and ornaments flank the
 * lamps. Every word below is an existing string from content.js.
 */

export default function Hero({ t, events, onGoToEvents, onGoToAbout }) {
  // Each lamp lights a month before its own program and then STAYS lit — the
  // programs finish, the flames do not. So the row gets brighter through the
  // year and goes dark again on 1 January. See src/utils/diya.js.
  const lamps = events.slice(0, 4);
  const lit = litDiyas(lamps);
  return (
    <section className="hero">
      {/* The logo is intentionally NOT rendered here — it is fixed-positioned
          once at page level (App.jsx) to the centre of the viewport at
          scrollY=0, animating into the navbar as the user scrolls. */}

      <div className="hero-content">
        {/* The place, as an eyebrow between two tapered rules with a diamond at
            each outer end. `footerLocation` already says it in both languages,
            so the eyebrow borrows those exact words. */}
        <p className="hero-eyebrow display">{t.appName}</p>
        <p className="hero-loc display">
          <i className="loc-rule" aria-hidden="true" />
          {t.footerLocation}
          <i className="loc-rule" aria-hidden="true" />
        </p>
        <h1 className="display">Oman Karnataka Aradhana Samithi</h1>
        <p className="hero-sub">{t.tagline}</p>
        <p className="hero-line">{t.heroLine}</p>
        <div className="hero-ctas">
          <button type="button" className="btn-primary btn-inline" onClick={onGoToEvents}>
            {t.heroCtaPrograms}
          </button>
          <button type="button" className="btn-quiet btn-outline" onClick={onGoToAbout}>
            {t.heroCtaAbout}
          </button>
        </div>
        <div className="diya-row">
          <span className="diya-orn diya-orn--left" aria-hidden="true" />
          {lamps.map((e, i) => (
            <Diya key={e.id} lit={lit[i]} onClick={onGoToEvents} label={e.title} />
          ))}
          <span className="diya-orn diya-orn--right" aria-hidden="true" />
        </div>
        {/* No caption under the lamps, on purpose: the row lighting up through
            the year is something to notice, not something to be told. */}
      </div>
    </section>
  );
}
