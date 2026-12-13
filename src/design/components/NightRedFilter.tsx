/** The id `.night-media` (tokens.css) references: `filter: url(#sa-night-red)`. */
export const NIGHT_RED_FILTER_ID = 'sa-night-red'

/**
 * Night rule 3, exact: one SVG colour matrix, defined once at the app root (RootLayout), that turns any
 * image into red-only light. R = 0.55 x luminance (Rec. 709 weights, sRGB), G = B = 0 for every pixel,
 * including the anti-aliased edges of a clipped round photo (clipping happens after the filter, against
 * a red-only background). Alpha passes through. Not rendered visibly; aria-hidden.
 */
export function NightRedFilter() {
  return (
    <svg aria-hidden focusable="false" width="0" height="0" className="pointer-events-none absolute size-0 overflow-hidden">
      <filter id={NIGHT_RED_FILTER_ID} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values="0.1169 0.3934 0.0397 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
      </filter>
    </svg>
  )
}
