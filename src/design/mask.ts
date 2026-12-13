/** The last `count` letters and digits, ignoring spaces and dashes ("1234-5678 9" → "5789"). Empty when the value is not longer than `count`. */
export function lastCharacters(value: string, count: number): string {
  const compact = value.replace(/[\s-]/g, '')
  return compact.length > count ? compact.slice(-count) : ''
}

/** A field label inside a sentence: "Expiry date" → "expiry date"; acronyms keep their capitals ("COC expiry"). */
export function inSentence(label: string): string {
  const [first = '', second = ''] = label
  return second && second === second.toLowerCase() ? first.toLowerCase() + label.slice(1) : label
}
