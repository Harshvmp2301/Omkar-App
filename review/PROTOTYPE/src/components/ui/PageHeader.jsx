import Lines from "./Lines.jsx";

/**
 * The header every inner page opens with.
 *
 * Deliberately compact — about half a viewport, not a full one. A visitor who
 * clicked "Gallery" came for photographs, and a full-height header on every
 * inner page is exactly the padding that makes a site feel like it is stalling.
 * The homepage keeps the full-height hero; inner pages do not.
 *
 * The rule beneath and the section index on the right are the only ornament.
 */
export default function PageHeader({ eyebrow, lines, lede, lang, index, children }) {
  const kn = lang === "kn";
  return (
    <header className="page-head">
      <div className="shell">
        <div className="page-head-grid">
          <div className="hero-stagger">
            {eyebrow && <p className="eyebrow" lang={kn ? "kn" : undefined}>{eyebrow}</p>}
            <Lines as="h1" className="page-title" lines={lines} lang={kn ? "kn" : undefined} />
            {lede && <p className="lede" lang={kn ? "kn" : undefined}>{lede}</p>}
          </div>
          {index && (
            <p className="page-head-index tnum" aria-hidden="true">{index}</p>
          )}
        </div>
        {children}
      </div>
    </header>
  );
}
