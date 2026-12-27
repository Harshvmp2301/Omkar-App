/**
 * Reveal — the markup half of the motion system.
 *
 * A component declares its entrance in markup (`variant`, `index`) and never
 * touches JS timing. The single observer in useReveal adds `.is-in`; the CSS in
 * motion.css does the rest. Keeping timing out of components is what makes the
 * rhythm consistent across the site instead of per-section.
 */
export default function Reveal({
  as: Tag = "div",
  variant = "up",
  index = 0,
  className = "",
  stagger,
  children,
  ...rest
}) {
  return (
    <Tag
      data-reveal={variant}
      className={className}
      style={index ? { "--i": index } : undefined}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** A container that staggers its revealed children. */
export function Stagger({ as: Tag = "div", speed, className = "", children, ...rest }) {
  return (
    <Tag data-stagger={speed || ""} className={className} {...rest}>
      {children}
    </Tag>
  );
}
