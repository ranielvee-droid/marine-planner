/** A point `r` from the middle at a bearing from straight up, clockwise, as "x y". */
export const polar = (degrees: number, r: number): string => {
  const a = (degrees * Math.PI) / 180
  return `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`
}

/** A sector between two bearings, from the middle or from `inner` out to `r`. */
export function wedge([from, to]: readonly [number, number], r: number, inner = 0): string {
  if (to - from >= 359.9) return `M0 ${-r} A${r} ${r} 0 1 1 -0.01 ${-r} Z`
  const large = to - from > 180 ? 1 : 0
  return inner === 0 ? `M0 0 L${polar(from, r)} A${r} ${r} 0 ${large} 1 ${polar(to, r)} Z` : `M${polar(from, inner)} L${polar(from, r)} A${r} ${r} 0 ${large} 1 ${polar(to, r)} L${polar(to, inner)} A${inner} ${inner} 0 ${large} 0 ${polar(from, inner)} Z`
}
