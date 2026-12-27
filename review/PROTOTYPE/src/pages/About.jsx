import { useState } from "react";
import PageHeader from "../components/ui/PageHeader.jsx";
import Lines from "../components/ui/Lines.jsx";
import { gallerySrcSet } from "../gallery-srcset.js";

/* ==========================================================================
   About  (#/about)
   --------------------------------------------------------------------------
   Production renders three things for this tab (App.jsx:756-762): AboutView,
   ContactView and Contact. This page reproduces the same three in the same
   order — the organisation's story, then the message form, then the contact
   methods — because "#/contact" resolves HERE (route.js:38), so a legacy
   Contact deep link must land on a page that actually has contact on it.

   The 11 `voices` entries are names with nothing attributed to them, so they are
   a name roll, not testimonials. content.js records who has been invited; it
   records nothing that any of them said, and inventing endorsements is exactly
   what the brief forbids.
   ========================================================================== */

export default function About({ t, c, lang, voices }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;

  return (
    <div className="page">
      <PageHeader
        eyebrow={c.aboutEyebrow}
        lines={c.aboutTitle}
        lede={c.aboutLede}
        lang={lang}
        index="04"
      />

      {/* --- the organisation's story, in production's own three blocks --- */}
      <section className="section section-tight">
        <div className="shell shell-text">
          <article className="about-block" data-reveal="up">
            <h2 lang={klang}>{t.aboutWho}</h2>
            {/* The drop capital is suppressed in Kannada by CSS: an enlarged
                initial consonant is not a Kannada convention and would read as a
                typesetting error rather than an ornament. */}
            <div className="prose prose--dropcap" lang={klang}>
              <p>{t.aboutIntro}</p>
            </div>
          </article>

          <div className="about-figure" data-reveal="mask">
            <img
              src="/gallery/F28A4999.webp"
              srcSet={gallerySrcSet("/gallery/F28A4999.webp")}
              sizes="(min-width: 1025px) 62vw, 92vw"
              alt={kn
                ? "ಆಂಜನೇಯ ಪೂಜಾ ಮಹೋತ್ಸವ ೨೦೨೩ — ಭಕ್ತಿಯ ದಿನ"
                : "Anjaneya Pooja Mahotsava 2023 — a day of devotion"}
              loading="lazy"
              decoding="async"
            />
          </div>

          {[
            [t.aboutS2H, t.aboutS2],
            [t.aboutS3H, t.aboutS3],
          ].map(([heading, body], i) => (
            <article className="about-block" key={heading} data-reveal="up" style={{ "--i": i }}>
              <h2 lang={klang}>{heading}</h2>
              <div className="prose" lang={klang}><p>{body}</p></div>
            </article>
          ))}

          {t.aboutAward && (
            <aside className="award" data-reveal="up">
              <span className="award-mark" aria-hidden="true" />
              <p lang={klang}>{t.aboutAward}</p>
            </aside>
          )}
        </div>
      </section>

      {/* --- the people invited, as a name roll --- */}
      <section className="section section-alt">
        <div className="shell">
          <div className="sec-head" data-stagger>
            <div data-reveal="up">
              <p className="eyebrow" lang={klang}>{t.voicesTitle}</p>
              <Lines as="h2" lines={[t.voicesTitle]} lang={klang} />
            </div>
            <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={klang}>{t.voicesIntro}</p>
          </div>

          <div className="names" data-stagger="fast">
            {[
              [t.voicesScholars, voices.filter((v) => v.group === "scholars")],
              [t.voicesArtists, voices.filter((v) => v.group === "artists")],
            ].map(([label, list]) => (
              <div className="name-group" key={label} data-reveal="left">
                <h3 className="label" lang={klang}>{label}</h3>
                <ul>
                  {list.map((v) => <li key={v.id}>{v.name}</li>)}
                </ul>
              </div>
            ))}
          </div>

          <div className="support" data-reveal="up">
            <div>
              <h3 lang={klang}>{t.supportTitle}</h3>
              <p lang={klang}>{t.supportBody}</p>
            </div>
            <a className="btn btn-solid" href={`mailto:${t.contactEmail}`} lang={klang}>
              {t.supportCta}
            </a>
          </div>
        </div>
      </section>

      {/* --- the message form. Local only: see ContactForm. --- */}
      <section className="section" id="contact">
        <div className="shell">
          <div className="contact-grid">
            <div data-stagger>
              <p className="eyebrow" data-reveal="up" lang={klang}>{c.contactAnchor}</p>
              <Lines as="h2" className="contact-title" lines={[t.messageFormTitle]} lang={klang} data-reveal="lines" />
              <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={klang}>{t.contactSub}</p>

              <div className="contact-methods" data-reveal="up" style={{ "--i": 2 }}>
                <h3 className="label" lang={klang}>{t.contactMethods}</h3>
                <a className="contact-mail" href={`mailto:${t.contactEmail}`}>{t.contactEmail}</a>
                <a className="contact-mail contact-mail--alt" href={`mailto:${t.contactEmailAlt}`}>
                  {t.contactEmailAlt}
                </a>
                <p className="contact-where" lang={klang}>{t.footerLocation}</p>
              </div>
            </div>

            <ContactForm t={t} c={c} lang={lang} />
          </div>
        </div>
      </section>
    </div>
  );
}

/**
 * The message form, reproducing production's real fields: a company honeypot,
 * full name, email, subject and message (ContactView.jsx:79-134), with the real
 * labels, placeholders and the real validation message.
 *
 * It performs NO network request. Production posts to an optional endpoint and
 * falls back to a prepared mailto so a message is never lost; this prototype has
 * no endpoint and no credentials, so it validates and reports. Nothing is sent,
 * nothing is stored, and the production messages table is untouched.
 */
function ContactForm({ t, c, lang }) {
  const kn = lang === "kn";
  const klang = kn ? "kn" : undefined;
  const [vals, setVals] = useState({ company: "", name: "", email: "", subject: "", message: "" });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState(false);

  const set = (k) => (e) => setVals({ ...vals, [k]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    // The honeypot: a bot fills it, a person never sees it. Production has the
    // same field, and it stays here so the markup matches what the real form does.
    if (vals.company) return;
    if (!vals.message.trim()) {
      setErr(t.messageRequired);
      setOk(false);
      return;
    }
    if (!vals.name.trim() || !vals.email.trim()) {
      setErr(t.errRequired);
      setOk(false);
      return;
    }
    setErr("");
    setOk(true);
  };

  return (
    <form className="form" onSubmit={submit} noValidate data-reveal="right">
      {/* Hidden from people, present for bots — exactly production's honeypot. */}
      <div className="hp" aria-hidden="true">
        <label htmlFor="ct-company">{kn ? "ಕಂಪನಿ" : "Company"}</label>
        <input
          id="ct-company"
          name="company"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={vals.company}
          onChange={set("company")}
        />
      </div>

      <div className="form-field">
        <label htmlFor="ct-name" lang={klang}>{t.fullName}</label>
        <input id="ct-name" name="name" type="text" autoComplete="name"
          placeholder={t.fullNamePh} value={vals.name} onChange={set("name")} lang={klang} />
      </div>

      <div className="form-field">
        <label htmlFor="ct-email" lang={klang}>{t.emailLabel}</label>
        <input id="ct-email" name="email" type="email" autoComplete="email"
          value={vals.email} onChange={set("email")} />
      </div>

      <div className="form-field">
        <label htmlFor="ct-subject" lang={klang}>{t.subjectLabel}</label>
        <input id="ct-subject" name="subject" type="text"
          placeholder={t.subjectPh} value={vals.subject} onChange={set("subject")} lang={klang} />
      </div>

      <div className="form-field">
        <label htmlFor="ct-message" lang={klang}>{t.messageLabel}</label>
        <textarea id="ct-message" name="message" rows="5"
          placeholder={t.messagePh} value={vals.message} onChange={set("message")} lang={klang} />
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-solid" lang={klang}>{t.sendMessage}</button>
        <p className="form-note" lang={klang}>
          {kn
            ? "ಮಾದರಿ ಪುಟ — ಯಾವುದೇ ಸೇವೆಗೆ ಸಂಪರ್ಕವಿಲ್ಲ, ಸಂದೇಶ ಕಳುಹಿಸಲ್ಪಡುವುದಿಲ್ಲ."
            : "Prototype — connected to no service, so nothing is actually sent."}
        </p>
      </div>

      {err && <p className="form-err" role="alert" lang={klang}>{err}</p>}
      {ok && !err && (
        <p className="form-ok" role="status" lang={klang}>
          {kn
            ? "ಪರಿಶೀಲನೆ ಸರಿಯಾಗಿದೆ. ನಿಜವಾದ ತಾಣದಲ್ಲಿ ಇದು ಸಮಿತಿಗೆ ತಲುಪುತ್ತಿತ್ತು."
            : "Validation passed. On the production site this would be delivered to the Samithi."}
        </p>
      )}
    </form>
  );
}
