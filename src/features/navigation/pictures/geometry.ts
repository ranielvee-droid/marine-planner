const RAD = Math.PI / 180
/** A point `r` out at `deg` clockwise from up. */
export const polar = (deg: number, r: number): [number, number] => [Math.sin(deg * RAD) * r, -Math.cos(deg * RAD) * r]

/** An arc of radius `r` round the origin from one angle to another, clockwise from up. */
export function arc(from: number, to: number, r: number): string {
  const [a, b] = [polar(from, r), polar(to, r)]
  return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}A${r} ${r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${to > from ? 1 : 0} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`
}

export const line = (points: readonly (readonly [number, number])[]): string => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

/** The value of a sampled curve between its samples. */
export function sampleAt<T extends { minutes: number }>(curve: readonly T[], minutes: number, key: keyof T & string): number {
  const i = Math.max(1, curve.findIndex((c) => c.minutes >= minutes))
  const [a, b] = [curve[i - 1]!, curve[i]!]
  const f = (minutes - a.minutes) / (b.minutes - a.minutes || 1)
  return Number(a[key]) + (Number(b[key]) - Number(a[key])) * f
}
