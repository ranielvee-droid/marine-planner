/** The Settings hub: which sections exist, in which group, and where each one opens. */
import { Bug, HardDrive, Info, Languages, Lock, Palette, Ruler, Bell, Globe, Ship, type LucideIcon } from '@/design/icons'

export type SettingsSectionId = 'appearance' | 'language' | 'units' | 'time' | 'alerts' | 'security' | 'backup' | 'ship' | 'errors' | 'about'

/** Sections shown inside the Settings screen (the others are links to another area). */
export const INLINE_SECTIONS = ['appearance', 'language', 'units', 'time', 'alerts', 'security', 'errors', 'about'] as const
export type InlineSectionId = (typeof INLINE_SECTIONS)[number]

export interface SettingsSection {
  id: SettingsSectionId
  icon: LucideIcon
  /** Where the row goes. Inline sections: `/settings/<id>`; links: another area. */
  path: string
  /** True when the row leaves Settings. */
  external: boolean
}

export interface SettingsGroup {
  id: 'display' | 'safety' | 'data' | 'app'
  sections: readonly SettingsSection[]
}

const inline = (id: InlineSectionId, icon: LucideIcon): SettingsSection => ({ id, icon, path: `/settings/${id}`, external: false })

export const SETTINGS_GROUPS: readonly SettingsGroup[] = [
  { id: 'display', sections: [inline('appearance', Palette), inline('language', Languages), inline('units', Ruler), inline('time', Globe)] },
  { id: 'safety', sections: [inline('alerts', Bell), inline('security', Lock)] },
  {
    id: 'data',
    sections: [
      { id: 'backup', icon: HardDrive, path: '/backup', external: true },
      { id: 'ship', icon: Ship, path: '/ship', external: true },
      inline('errors', Bug),
    ],
  },
  { id: 'app', sections: [inline('about', Info)] },
]

export function isInlineSection(id: string | undefined): id is InlineSectionId {
  return id !== undefined && (INLINE_SECTIONS as readonly string[]).includes(id)
}

/** Section shown in the detail panel when the URL names none (two-panel layouts). */
export const DEFAULT_SECTION: InlineSectionId = 'appearance'

/** `/settings/units` -> `units`; anything else (the hub, unknown names) -> undefined. */
export function sectionFromPath(pathname: string): InlineSectionId | undefined {
  const match = /^\/settings\/([^/?#]+)\/?$/.exec(pathname)
  return match && isInlineSection(match[1]) ? match[1] : undefined
}
