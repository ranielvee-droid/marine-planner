
/** Units that stay on the line of their number ("12 d", "30 s", "68 %", "9,000 kW"). */
const UNIT = String.raw`(?:%|°C|°|d|h|min|s|ms|m|cm|mm|km|nm|NM|kn|kt|kW|hp|t|kg|GRT|NRT|DWT|hPa|mo|days?|hours?|weeks?|months?|years?|araw|buwan|taon)(?![\p{L}\d])`
/** Short month names in English and Filipino, for "29 Apr 2027" written by hand in a string. */
const MONTH = String.raw`(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Ene|Peb|Abr|Mayo|Hun|Hul|Ago|Set|Okt|Nob|Dis)\.?`
/**
 * A run of figures. A "13 Dec 2026" date, with an optional ", 16:00" or " 08:30:00" time after it,
 * is one run, so it reads as one unit and its month is not set apart from its digits. Otherwise:
 * digits with their decimal, thousands and time separators, an optional sign, ° and '.
 */
const FIGURE_RUN = new RegExp(
  String.raw`(\d{1,2}[ \u00A0]${MONTH}[ \u00A0]\d{4}(?:,?[ \u00A0]\d{1,2}:\d{2}(?::\d{2})?)?|[-−+]?\d+(?:[.,:]\d+)*[°']?)`,
  'u',
)
const NUMBER_UNIT = new RegExp(String.raw`(\d)[ \t]+(?=${UNIT})`, 'gu')
const DAY_MONTH_YEAR = new RegExp(String.raw`\b(\d{1,2})[ \t]+(${MONTH})[ \t]+(\d{4})\b`, 'gu')

/**
 * Holds a number and its unit, and a "29 Apr 2027" date, together with no-break spaces (U+00A0), so a
 * line never breaks inside them (polish review #5). Other spaces are left alone.
 */
export function keepTogether(text: string): string {
  return text.replace(DAY_MONTH_YEAR, '$1\u00A0$2\u00A0$3').replace(NUMBER_UNIT, '$1\u00A0')
}

/**
 * Splits a sentence into words and figure runs: `["17", " of ", "25"]`. Even indexes are words, odd
 * indexes are figures (String.split with one capture group), so callers can style them apart.
 */
export function splitFigures(text: string): string[] {
  return text.split(FIGURE_RUN)
}
