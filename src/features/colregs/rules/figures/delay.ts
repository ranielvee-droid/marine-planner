import type { CSSProperties } from 'react'

/** When a part of a picture comes in, after the card opened (`.pic-draw` and `.pic-in` in motion.css). */
export const delay = (ms: number): CSSProperties => ({ '--pic-delay': `${ms}ms` }) as CSSProperties
