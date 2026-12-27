import { useId } from "react";

/**
 * The lamp, redrawn to the owner's reference: a traditional brass-stand diya,
 * not a boat and not a lens.
 *
 *   · a FLARED RIM at the top — the widest point, curving outward like the lip
 *     of a shallow chalice, drawn as its own band in the lightest tone so it
 *     reads as light catching a polished lip;
 *   · a body that curves inward and narrows from that rim into a smaller
 *     bulbous base;
 *   · a short narrow pedestal and a tiny flat foot beneath, like a brass stand
 *     — the shape never simply ends at the bottom;
 *   · shading by GRADIENT, never flat fill: dark brown/maroon at the outer
 *     edges and the foot, warming to golden-amber through the centre;
 *   · a CRISP teardrop flame — clean edges, no blur, no external glow — whose
 *     warmth comes entirely from an internal gradient, deep orange-red at the
 *     base to near-white at the pointed tip.
 *
 * The silhouette and the no-blur rule are identical in both themes; only the
 * colour values change, through the --diya-* tokens. The flicker animation,
 * the props and the click behaviour are exactly as they were.
 *
 * Gradient ids are per-instance (useId) because several lamps share a page and
 * a shared id would let the first lamp's gradient win for all of them.
 */
export default function Diya({ lit, onClick, label }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const body = `diya-body-${uid}`;
  const rim = `diya-rim-${uid}`;
  const flame = `diya-flame-${uid}`;

  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className="diya-btn"
      type="button"
    >
      <svg width="26" height="32" viewBox="0 0 26 32" aria-hidden="true">
        <defs>
          {/* edges dark, centre lit — as if the flame above warms the metal */}
          <linearGradient id={body} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={{ stopColor: "var(--diya-body-edge)" }} />
            <stop offset="0.5" style={{ stopColor: "var(--diya-body-mid)" }} />
            <stop offset="1" style={{ stopColor: "var(--diya-body-edge)" }} />
          </linearGradient>
          {/* the rim band: the lightest tone in the whole lamp */}
          <linearGradient id={rim} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={{ stopColor: "var(--diya-rim-edge)" }} />
            <stop offset="0.5" style={{ stopColor: "var(--diya-rim-mid)" }} />
            <stop offset="1" style={{ stopColor: "var(--diya-rim-edge)" }} />
          </linearGradient>
          {/* flame warmth from base to tip; no blur anywhere */}
          <linearGradient id={flame} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" style={{ stopColor: "var(--diya-flame-base)" }} />
            <stop offset="0.55" style={{ stopColor: "var(--diya-flame-mid)" }} />
            <stop offset="1" style={{ stopColor: "var(--diya-flame-tip)" }} />
          </linearGradient>
        </defs>

        {/* pedestal stem + tiny flat foot */}
        <path d="M11.5 24.4 h3 v2.9 h-3 Z" fill="var(--diya-foot)" />
        <path
          d="M9.7 27.1 h6.6 a0.95 0.95 0 0 1 0 1.9 h-6.6 a0.95 0.95 0 0 1 0 -1.9 Z"
          fill="var(--diya-foot)"
        />

        {/* the body: narrows from the rim into a bulbous base */}
        <path
          d="M6.2 18.6
             C 6.6 22.0, 9.3 24.9, 13 24.9
             C 16.7 24.9, 19.4 22.0, 19.8 18.6
             C 17.7 19.5, 15.4 20.0, 13 20.0
             C 10.6 20.0, 8.3 19.5, 6.2 18.6 Z"
          fill={`url(#${body})`}
        />

        {/* the flared rim: widest point, its own lighter band */}
        <path
          d="M2.6 15.4
             C 5.9 17.5, 9.3 18.6, 13 18.6
             C 16.7 18.6, 20.1 17.5, 23.4 15.4
             C 23.1 17.2, 21.7 18.6, 19.6 19.3
             C 17.5 19.9, 15.3 20.2, 13 20.2
             C 10.7 20.2, 8.5 19.9, 6.4 19.3
             C 4.3 18.6, 2.9 17.2, 2.6 15.4 Z"
          fill={`url(#${rim})`}
        />

        {lit ? (
          <g className="diya-flicker">
            {/* crisp teardrop, gradient only — edges stay clean */}
            <path
              d="M13 3.4
                 C 10.5 7.8, 9.7 10.9, 10.8 13.4
                 C 11.5 14.9, 12.2 15.8, 13 16.5
                 C 13.8 15.8, 14.5 14.9, 15.2 13.4
                 C 16.3 10.9, 15.5 7.8, 13 3.4 Z"
              fill={`url(#${flame})`}
            />
          </g>
        ) : (
          <path
            d="M13 9.0 C 12.2 10.9, 12.2 12.6, 13 14.1 C 13.8 12.6, 13.8 10.9, 13 9.0 Z"
            fill="transparent"
            stroke="var(--muted)"
            strokeWidth="1"
          />
        )}
      </svg>
    </button>
  );
}
