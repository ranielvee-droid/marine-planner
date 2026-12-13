/**
 * Default inspection checklists (Phase 3 brief, lead interpretation 3): weekly and monthly, for LSA
 * and for FFA. Created per ship on first use (`ensureDefaultChecklistTemplates`) or when the user
 * asks to load the defaults (`loadDefaultChecklistTemplates`); after that they are the ship's own
 * rows and can be edited, reordered and deleted.
 *
 * The lines are written fresh in plain language for this app. Nothing is copied from SOLAS, the
 * LSA or FSS Codes, makers' manuals or any company's SMS. Every default carries the note
 * "Verify against your ship's SMS and PMS" (`CHECKLIST_VERIFY_NOTE_KEY`).
 *
 * The English text lives in `src/i18n/locales/en/shipregister.json` under
 * `checklists.templates.<key>`; it is read here as the fallback, so a template can be created
 * without i18next (seed, tests).
 */
import en from '@/i18n/locales/en/shipregister.json'
import type { ChecklistFrequency, LsaCategory } from './types'

export const CHECKLIST_VERIFY_NOTE_KEY = 'shipregister:verifyNoteChecklist'

export const DEFAULT_CHECKLIST_KEYS = ['lsa_weekly', 'lsa_monthly', 'ffa_weekly', 'ffa_monthly'] as const
export type DefaultChecklistKey = (typeof DEFAULT_CHECKLIST_KEYS)[number]

export interface DefaultChecklistItem {
  /** i18n key of the line (`shipregister:checklists.templates.<template>.items.<nn>`). */
  textKey: string
  /** English text (fallback). */
  text: string
  /** i18n key of the section heading the line sits under, or null. */
  sectionKey: string | null
  /** English section heading (fallback), or null. */
  section: string | null
  /** Equipment type a defect on this line is usually about (an LSA/FFA preset key). */
  linkedTypeKey: string | null
}

export interface DefaultChecklistTemplate {
  key: DefaultChecklistKey
  kind: LsaCategory
  frequency: ChecklistFrequency
  titleKey: string
  /** English title (fallback). */
  title: string
  items: readonly DefaultChecklistItem[]
  /** Always true: show `CHECKLIST_VERIFY_NOTE_KEY`. */
  verify: true
}

/** Equipment links per line (by line number); lines not listed have none. */
const LINKS: Record<DefaultChecklistKey, Record<string, string>> = {
  lsa_weekly: { '02': 'lifeboat', '03': 'rescue_boat', '04': 'lifeboat', '05': 'liferaft', '06': 'davit_falls', '08': 'lifebuoy' },
  lsa_monthly: {
    '01': 'lifeboat',
    '02': 'rescue_boat',
    '03': 'hand_flare',
    '04': 'lifejacket',
    '05': 'immersion_suit',
    '06': 'tpa',
    '07': 'epirb',
    '08': 'sart',
    '10': 'line_throwing_appliance',
    '11': 'lifebuoy_light',
  },
  ffa_weekly: { '04': 'firemans_outfit', '05': 'scba_cylinder', '06': 'eebd', '07': 'portable_extinguisher', '08': 'fixed_co2', '09': 'fire_hose' },
  ffa_monthly: {
    '01': 'portable_extinguisher',
    '02': 'fire_hose',
    '04': 'firemans_outfit',
    '05': 'scba_cylinder',
    '06': 'eebd',
    '07': 'fixed_co2',
    '10': 'intl_shore_connection',
  },
}

/** Section of each line: [first line number, section key], in order (long lists are split into sections). */
const SECTIONS: Record<DefaultChecklistKey, ReadonlyArray<readonly [string, string]>> = {
  lsa_weekly: [['01', 'survival_craft'], ['08', 'lifebuoys'], ['09', 'alarms']],
  lsa_monthly: [['01', 'craft_equipment'], ['04', 'personal'], ['07', 'radio'], ['10', 'other_lsa']],
  ffa_weekly: [['01', 'detection'], ['04', 'ffe'], ['08', 'fixed_escape']],
  ffa_monthly: [['01', 'extinguishers_hoses'], ['04', 'breathing'], ['07', 'systems']],
}

function sectionOf(key: DefaultChecklistKey, line: string): string | null {
  let found: string | null = null
  for (const [from, section] of SECTIONS[key]) if (line >= from) found = section
  return found
}

const SECTION_TEXT = en.checklists.sections as Record<string, string>

const SHAPE: Record<DefaultChecklistKey, { kind: LsaCategory; frequency: ChecklistFrequency }> = {
  lsa_weekly: { kind: 'lsa', frequency: 'weekly' },
  lsa_monthly: { kind: 'lsa', frequency: 'monthly' },
  ffa_weekly: { kind: 'ffa', frequency: 'weekly' },
  ffa_monthly: { kind: 'ffa', frequency: 'monthly' },
}

function build(key: DefaultChecklistKey): DefaultChecklistTemplate {
  const source = en.checklists.templates[key]
  const items = Object.entries(source.items as Record<string, string>)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([n, text]) => {
      const section = sectionOf(key, n)
      return {
        textKey: `shipregister:checklists.templates.${key}.items.${n}`,
        text,
        sectionKey: section ? `shipregister:checklists.sections.${section}` : null,
        section: section ? (SECTION_TEXT[section] ?? null) : null,
        linkedTypeKey: LINKS[key][n] ?? null,
      }
    })
  return { key, ...SHAPE[key], titleKey: `shipregister:checklists.templates.${key}.title`, title: source.title, items, verify: true }
}

/** The four defaults, in display order. */
export const DEFAULT_CHECKLIST_TEMPLATES: readonly DefaultChecklistTemplate[] = DEFAULT_CHECKLIST_KEYS.map(build)

export function getDefaultChecklistTemplate(key: string | null | undefined): DefaultChecklistTemplate | null {
  return DEFAULT_CHECKLIST_TEMPLATES.find((t) => t.key === key) ?? null
}

export function isDefaultChecklistKey(key: unknown): key is DefaultChecklistKey {
  return typeof key === 'string' && (DEFAULT_CHECKLIST_KEYS as readonly string[]).includes(key)
}

/** Translate function shape (i18next's `t`, or any key → text function). */
export type TextLookup = (key: string) => string

/**
 * Text of a default line or title in the user's language: `t(key)` when it gives a real
 * translation, else the English fallback (a missing key comes back unchanged from i18next).
 */
export function localizedDefault(key: string, english: string, t?: TextLookup): string {
  if (!t) return english
  const text = t(key)
  return typeof text === 'string' && text.trim() !== '' && text !== key && !text.endsWith(key.split(':').pop() ?? key) ? text : english
}
