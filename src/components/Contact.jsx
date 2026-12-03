import { Mail } from "lucide-react";

/**
 * Contact details (emails). Shown ONLY inside the merged About tab —
 * the social/feedback links moved into the Pranaams footer.
 * Round 79: both addresses come from the central content config
 * (src/data/content.js) — this file hardcodes no contact details.
 */
export default function Contact({ t }) {
  return (
    <section className="contact-section reveal">
      <h2 className="contact-title display">{t.contactUs}</h2>
      <p className="contact-sub">{t.contactMethods}</p>

      <div className="contact-grid">
        <div className="contact-card reveal">
          <Mail size={28} className="icon" aria-hidden="true" />
          <div className="label">{t.emailUs}</div>
          <div className="contact-emails">
            <span className="value">
              <a href={`mailto:${t.contactEmail}`}>{t.contactEmail}</a>
            </span>
            {t.contactEmailAlt && (
              <span className="value">
                <a href={`mailto:${t.contactEmailAlt}`}>{t.contactEmailAlt}</a>
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
