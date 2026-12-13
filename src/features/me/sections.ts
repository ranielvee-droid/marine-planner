import { Banknote, Download, Building2, CalendarDays, FileText, LayoutGrid, Lock, ShipWheel, UserRound, Users, type LucideIcon } from '@/design/icons'

export type MeSectionId = 'overview' | 'profile' | 'certificates' | 'seaService' | 'contract' | 'nextOfKin' | 'employers' | 'bank' | 'exports' | 'security'

export interface MeSection {
  id: MeSectionId
  /** Absolute path the row opens. */
  path: string
  icon: LucideIcon
  /** `me:sections.<id>.title` / `.supporting`. */
  key: string
}

/** The Me sections, in the hub's order (brief: profile, certificates, sea service, contract, ...). */
export const ME_SECTIONS: readonly MeSection[] = [
  { id: 'overview', path: '/me', icon: LayoutGrid, key: 'overview' },
  { id: 'profile', path: '/me/profile', icon: UserRound, key: 'profile' },
  { id: 'certificates', path: '/me/certificates', icon: FileText, key: 'certificates' },
  { id: 'seaService', path: '/me/sea-service', icon: ShipWheel, key: 'seaService' },
  { id: 'contract', path: '/me/contract', icon: CalendarDays, key: 'contract' },
  { id: 'nextOfKin', path: '/me/next-of-kin', icon: Users, key: 'nextOfKin' },
  { id: 'employers', path: '/me/employers', icon: Building2, key: 'employers' },
  { id: 'bank', path: '/me/bank', icon: Banknote, key: 'bank' },
  { id: 'exports', path: '/me/exports', icon: Download, key: 'exports' },
  { id: 'security', path: '/settings/security', icon: Lock, key: 'security' },
]

/** The section a pathname belongs to (`/me/profile` → profile); overview for `/me`. */
export function sectionForPath(pathname: string): MeSectionId {
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/me/home-leave') return 'contract'
  const match = ME_SECTIONS.filter((s) => s.id !== 'overview').find((s) => clean === s.path || clean.startsWith(`${s.path}/`))
  return match?.id ?? 'overview'
}
