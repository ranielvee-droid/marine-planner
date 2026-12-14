import { useTranslation } from 'react-i18next'

/** The ranks a job order usually comes from, offered before any have been typed. */
export const DEFAULT_GIVERS = ['chiefMate', 'master'] as const

/** Recent names first, then the Chief Mate and the Master; no repeats (case-insensitive), at most 6. */
export function useGiverOptions(suggestions: readonly string[]): string[] {
  const { t } = useTranslation('planner')
  const defaults = DEFAULT_GIVERS.map((key) => t(`givenBy.${key}`))
  const seen = new Set<string>()
  const out: string[] = []
  for (const name of [...suggestions, ...defaults]) {
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(name)
  }
  return out.slice(0, 6)
}
