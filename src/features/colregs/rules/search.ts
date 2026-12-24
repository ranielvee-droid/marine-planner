import { RULES, type RuleCard } from './content'

/** Every word has to be found; a number means the number of a Rule first ("rule 15"), else a number in the text. */
export function searchRules(text: string): readonly RuleCard[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return RULES
  const numbered = words.filter((w) => /^\d+$/.test(w) && RULES.some((r) => r.id === w || (r.id === '39-41' && ['39', '40', '41'].includes(w))))
  return RULES.filter((r) => {
    const all = [r.part === 'annex' ? 'annex' : 'rule', r.id, r.title, ...r.summary, ...r.keys].join(' ').toLowerCase()
    return words.every((w) => (numbered.includes(w) ? r.id === w || (r.id === '39-41' && ['39', '40', '41'].includes(w)) : all.includes(w)))
  })
}
