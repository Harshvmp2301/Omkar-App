/**
 * Lines — the line-mask headline.
 *
 * Each line is authored, not measured. Splitting text into visual lines needs a
 * layout read per resize and gets Kannada wrong, where a syllable can be longer
 * than the Latin word it replaces; an authored break is cheaper and is better art
 * direction, because the break is then a decision rather than an accident.
 *
 * Accessibility: the words stay in the DOM in reading order inside a single
 * heading element, so a screen reader announces the whole line naturally. The
 * clips are `overflow: hidden` on decorative wrappers, not separate elements, and
 * no text is replaced by an image or an aria-hidden duplicate.
 */
export default function Lines({ as: Tag = "h2", lines, lang, className = "", accentLast = true, ...rest }) {
  return (
    <Tag className={`lines ${className}`} data-reveal="lines" lang={lang} {...rest}>
      {lines.map((line, i) => {
        const isLast = i === lines.length - 1;
        // The accent word is the final line's content when the author marks it.
        const body = accentLast && isLast && typeof line === "string" && line.startsWith("*")
          ? <span className="accent-word">{line.slice(1)}</span>
          : line;
        return (
          <span className="line" key={i} aria-hidden="false">
            <span className="line-i" style={{ "--i": i }}>{body}</span>
          </span>
        );
      })}
    </Tag>
  );
}
