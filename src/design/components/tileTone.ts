/** Icon tile colours: the blue family only, so a tile never looks like a status. */
export type TileTone = 'azure' | 'indigo' | 'teal' | 'navy' | 'soft'

export const TILE_TONE: Record<TileTone, string> = {
  azure: 'bg-accent bg-(image:--gradient-tile-azure) text-on-accent',
  indigo: 'bg-accent bg-(image:--gradient-tile-indigo) text-on-accent',
  teal: 'bg-accent bg-(image:--gradient-tile-teal) text-on-accent',
  navy: 'bg-accent bg-(image:--gradient-tile-navy) text-on-accent',
  soft: 'bg-accent-muted text-accent-text',
}

const CYCLE = ['azure', 'indigo', 'teal', 'navy'] as const

/** A steady tone for the nth entry of a menu: neighbours always differ. */
export function tileToneAt(index: number): TileTone {
  return CYCLE[((index % CYCLE.length) + CYCLE.length) % CYCLE.length] ?? 'azure'
}
