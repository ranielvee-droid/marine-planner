/** `row`: one row of segments. `list`: the radio-list fallback. */
export type SegmentedLayout = 'row' | 'list'

/**
 * Picks the layout from measured widths: `need` is the widest segment at its natural size (selected look,
 * strong weight, Check slot), `avail` the group's inner width. Measured in px, so 130 % / 200 % root font
 * and longer translations are handled the same way. Anything that does not fit one row becomes a list.
 */
export function layoutFor(count: number, need: number, avail: number): SegmentedLayout {
  if (need <= 0 || avail <= 0 || count <= 0) return 'row'
  if (need * count <= avail + 1) return 'row'
  return 'list'
}
