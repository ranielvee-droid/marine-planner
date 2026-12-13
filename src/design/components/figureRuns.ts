/** A run of figures: digits with their decimal, thousands and time separators, an optional sign, ° and '. */
const FIGURE_RUN = /([-−+]?\d+(?:[.,:]\d+)*[°']?)/

/**
 * Splits a sentence into words and figure runs: `["17", " of ", "25"]`. Even indexes are words, odd
 * indexes are figures (String.split with one capture group), so callers can style them apart.
 */
export function splitFigures(text: string): string[] {
  return text.split(FIGURE_RUN)
}
