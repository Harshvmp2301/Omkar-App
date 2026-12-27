import Lines from "./Lines.jsx";

/**
 * The repeating section grammar: eyebrow → headline with an italic accent word →
 * lede. Every section uses it, which is what makes a long site read as one
 * document rather than a stack of unrelated blocks.
 */
export default function SectionHead({ eyebrow, lines, lede, lang, align = "left", id }) {
  return (
    <div className={align === "center" ? "sec-head sec-head--center" : "sec-head"}>
      <div data-reveal="up">
        {eyebrow && (
          <p className="eyebrow" lang={lang === "kn" ? "kn" : undefined}>{eyebrow}</p>
        )}
        <Lines as="h2" lines={lines} lang={lang === "kn" ? "kn" : undefined} id={id} />
      </div>
      {lede && (
        <p className="lede" data-reveal="up" style={{ "--i": 1 }} lang={lang === "kn" ? "kn" : undefined}>
          {lede}
        </p>
      )}
    </div>
  );
}
