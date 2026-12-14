import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  AutosaveIndicator,
  Button,
  CERTIFICATE_STATUS_KIND,
  DateField,
  FactList,
  FilterChipGroup,
  ImageViewer,
  InlineNotice,
  ListGroup,
  ListItem,
  MaskedValue,
  ScanSlot,
  SearchField,
  StatusChip,
  Tag,
  WORKFLOW_TAG_ICONS,
  type CertificateHealth,
  type ViewerPage,
} from '@/design/components'
import { localTodayYmd } from '@/design/dates'
import {
  Banknote,
  Building2,
  Camera,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  ICON_SIZES,
  ICON_STROKE,
  IdCard,
  Plane,
  RotateCw,
  Ruler,
  ScanLine,
  Share2,
  Shirt,
  Stethoscope,
  Users,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from '@/design/icons'

import backUrl from '../assets/sample-scan-back.svg'
import frontUrl from '../assets/sample-scan-front.svg'
import { GallerySection, Specimen } from '../Specimen'

export function DatesSection() {
  const { t } = useTranslation('dev')
  const today = localTodayYmd()
  const [issue, setIssue] = useState<string | null>(null)
  const issued = '2026-06-13'
  const [expiry, setExpiry] = useState<string | null>('2031-06-12')
  const [expiryNone, setExpiryNone] = useState(false)
  const [noExpiryValue, setNoExpiryValue] = useState<string | null>(null)
  const [noExpiry, setNoExpiry] = useState(true)
  const [courseEnd, setCourseEnd] = useState<string | null>('2026-02-27')
  return (
    <GallerySection id="dates" title={t('kit.sections.dates')}>
      <Specimen label={t('kit.p2.states.empty')} stretch>
        <DateField
          label={t('kit.p2.fields.issueDate')}
          hint={t('kit.p2.fields.issueHint')}
          required
          value={issue}
          max={today}
          quick={['today', 'yesterday']}
          onChange={(value) => setIssue(value)}
        />
      </Specimen>
      <Specimen label={t('kit.p2.states.filled')} stretch>
        <DateField
          label={t('kit.p2.fields.expiryDate')}
          hint={t('kit.p2.fields.expiryHint')}
          value={expiry}
          noExpiry={expiryNone}
          allowNoExpiry
          clearable
          min={issued}
          quick={[
            { label: t('kit.p2.fields.plus6m'), offset: { months: 6, days: -1 }, from: issued },
            { label: t('kit.p2.fields.plus1y'), offset: { years: 1, days: -1 }, from: issued },
            { label: t('kit.p2.fields.plus5y'), offset: { years: 5, days: -1 }, from: issued },
          ]}
          autosave={<AutosaveIndicator status="saved" />}
          onChange={(value, change) => {
            setExpiry(value)
            setExpiryNone(change.noExpiry)
          }}
        />
      </Specimen>
      <Specimen label={t('kit.p2.states.noExpiry')} stretch>
        <DateField
          label={t('kit.p2.fields.expiryDate')}
          value={noExpiryValue}
          noExpiry={noExpiry}
          allowNoExpiry
          onChange={(value, change) => {
            setNoExpiryValue(value)
            setNoExpiry(change.noExpiry)
          }}
        />
      </Specimen>
      <Specimen label={t('kit.p2.states.error')} stretch>
        <DateField label={t('kit.p2.fields.courseEnd')} value={courseEnd} error={t('kit.p2.fields.courseEndError')} onChange={(value) => setCourseEnd(value)} />
      </Specimen>
      <Specimen label={t('kit.p2.states.disabled')} stretch>
        <DateField label={t('kit.p2.fields.revalidation')} value="2027-03-01" hint={t('kit.p2.fields.disabledHint')} disabled onChange={() => undefined} />
      </Specimen>
    </GallerySection>
  )
}

/** Synthetic matches: the register holds 24 sample records; a longer query matches fewer. */
function sampleCount(query: string): number {
  const q = query.trim()
  return q ? Math.max(0, 10 - q.length) : 24
}

export function SearchSection() {
  const { t } = useTranslation('dev')
  const [query, setQuery] = useState('')
  const [query2, setQuery2] = useState(t('kit.p2.search.sampleQuery'))
  const count = sampleCount
  return (
    <GallerySection id="search" title={t('kit.sections.search')}>
      <Specimen label={t('kit.p2.states.searchEmpty')} stretch>
        <SearchField label={t('kit.p2.search.label')} placeholder={t('kit.p2.search.placeholder')} value={query} onChange={setQuery} resultCount={count(query)} slashShortcut />
      </Specimen>
      <Specimen label={t('kit.p2.states.searchResults')} stretch>
        <SearchField
          label={t('kit.p2.search.label')}
          hideLabel={false}
          value={query2}
          onChange={setQuery2}
          resultCount={count(query2)}
          formatResultCount={(n) => t('kit.p2.search.count', { count: n })}
          showResultCount
        />
      </Specimen>
      <Specimen label={t('kit.p2.states.searchDisabled')} stretch>
        <SearchField label={t('kit.p2.search.label')} value="" onChange={() => undefined} disabled />
      </Specimen>
    </GallerySection>
  )
}

export function MaskedSection() {
  const { t } = useTranslation('dev')
  return (
    <GallerySection id="masked" title={t('kit.sections.masked')}>
      <Specimen label={t('kit.p2.states.masked')} stretch>
        <MaskedValue label={t('kit.p2.masked.account')} value={t('kit.p2.masked.accountValue')} />
      </Specimen>
      <Specimen label={t('kit.p2.states.copyable')} stretch>
        <MaskedValue label={t('kit.p2.masked.crewId')} value={t('kit.p2.masked.crewIdValue')} copyable />
      </Specimen>
      <Specimen label={t('kit.p2.states.short')} stretch>
        <MaskedValue label={t('kit.p2.masked.pin')} value={t('kit.p2.masked.pinValue')} />
      </Specimen>
      <Specimen label={t('kit.p2.states.notSet')} stretch>
        <MaskedValue label={t('kit.p2.masked.routing')} value="" />
      </Specimen>
    </GallerySection>
  )
}

type ActionKey = 'none' | 'add' | 'view' | 'replace' | 'remove' | 'retry'

export function ScansSection() {
  const { t } = useTranslation('dev')
  const [last, setLast] = useState<ActionKey>('none')
  const [viewer, setViewer] = useState<{ open: boolean; index: number; pdf: boolean }>({ open: false, index: 0, pdf: false })
  const record = (action: ActionKey) => () => setLast(action)
  const pages: ViewerPage[] = [
    { id: 'front', label: t('kit:scan.slots.front'), src: frontUrl, alt: t('kit.p2.scans.frontAlt'), kind: 'image' },
    { id: 'back', label: t('kit:scan.slots.back'), src: backUrl, alt: t('kit.p2.scans.backAlt'), kind: 'image' },
  ]
  const pdfPages: ViewerPage[] = [{ id: 'pdf', label: t('kit:scan.slots.pdf'), alt: t('kit.p2.scans.pdfName'), kind: 'pdf', fileName: t('kit.p2.scans.pdfName'), meta: t('kit.p2.scans.pdfMeta') }]
  return (
    <GallerySection id="scans" title={t('kit.sections.scans')} columns={3}>
      <Specimen label={t('kit.p2.states.slotEmpty')} stretch>
        <ScanSlot slot="front" state="empty" onAdd={record('add')} />
      </Specimen>
      <Specimen label={t('kit.p2.states.slotFilled')} stretch>
        <ScanSlot
          slot="front"
          state="filled"
          thumbnailSrc={frontUrl}
          thumbnailAlt={t('kit.p2.scans.frontAlt')}
          meta={t('kit.p2.scans.frontMeta')}
          onAdd={record('add')}
          onView={() => {
            setLast('view')
            setViewer({ open: true, index: 0, pdf: false })
          }}
          onReplace={record('replace')}
          onRemove={record('remove')}
        />
      </Specimen>
      <Specimen label={t('kit.p2.states.slotPdf')} stretch>
        <ScanSlot
          slot="pdf"
          state="filled"
          fileName={t('kit.p2.scans.pdfName')}
          meta={t('kit.p2.scans.pdfMeta')}
          onAdd={record('add')}
          onView={() => setViewer({ open: true, index: 0, pdf: true })}
          onReplace={record('replace')}
          onRemove={record('remove')}
        />
      </Specimen>
      <Specimen label={t('kit.p2.states.slotBusy')} stretch>
        <ScanSlot slot="back" state="busy" progress={0.68} onAdd={record('add')} />
      </Specimen>
      <Specimen label={t('kit.p2.states.slotBusyIndeterminate')} stretch>
        <ScanSlot slot="back" state="busy" onAdd={record('add')} />
      </Specimen>
      <Specimen label={t('kit.p2.states.slotError')} stretch>
        <ScanSlot slot="back" state="error" error={t('kit.p2.scans.error')} onAdd={record('add')} onRetry={record('retry')} />
      </Specimen>
      <Specimen label={t('kit.p2.states.slotDisabled')} stretch>
        <ScanSlot slot="pdf" state="empty" disabled onAdd={record('add')} />
      </Specimen>
      <Specimen label={t('kit.p2.states.viewer')} stretch>
        <Button variant="secondary" leadingIcon={ScanLine} onClick={() => setViewer({ open: true, index: 0, pdf: false })}>
          {t('kit.p2.scans.openViewer')}
        </Button>
        <Button variant="secondary" leadingIcon={FileText} onClick={() => setViewer({ open: true, index: 0, pdf: true })}>
          {t('kit.p2.scans.openPdf')}
        </Button>
        <p className="m-0 text-label text-text-muted" aria-live="polite">
          {t('kit.p2.scans.lastAction', { action: t(`kit.p2.scans.actions.${last}`) })}
        </p>
      </Specimen>
      <ImageViewer
        open={viewer.open}
        onClose={() => setViewer((state) => ({ ...state, open: false }))}
        title={t('kit.p2.scans.documentTitle')}
        pages={viewer.pdf ? pdfPages : pages}
        initialIndex={viewer.index}
        pdfAction={
          <Button variant="tonal" leadingIcon={Share2}>
            {t('kit.p2.scans.openFile')}
          </Button>
        }
      />
    </GallerySection>
  )
}

type StatusFilter = 'expired' | 'expiringSoon' | 'valid' | 'noExpiry' | 'inRenewal' | 'submitted'
type TypeFilter = 'all' | 'identity' | 'competency' | 'stcw' | 'medical' | 'company'

export function FilterChipsSection() {
  const { t } = useTranslation('dev')
  const [statuses, setStatuses] = useState<StatusFilter[]>(['expired', 'expiringSoon'])
  const [type, setType] = useState<TypeFilter>('all')
  const counts: Record<StatusFilter, number> = { expired: 2, expiringSoon: 3, valid: 14, noExpiry: 4, inRenewal: 1, submitted: 1 }
  const statusOptions = (Object.keys(counts) as StatusFilter[]).map((value) => ({ value, label: t(`kit.p2.filters.${value}`), count: counts[value] }))
  const typeCounts: Record<TypeFilter, number> = { all: 24, identity: 5, competency: 4, stcw: 9, medical: 3, company: 3 }
  const typeOptions = (Object.keys(typeCounts) as TypeFilter[]).map((value) => ({ value, label: t(`kit.p2.filters.${value}`), count: typeCounts[value] }))
  return (
    <GallerySection id="filter-chips" title={t('kit.sections.filterChips')} columns={1}>
      <Specimen label={t('kit.p2.states.multiCounts')} stretch>
        <FilterChipGroup<StatusFilter> multiple label={t('kit.p2.filters.statusLabel')} options={statusOptions} value={statuses} onChange={setStatuses} />
      </Specimen>
      <Specimen label={t('kit.p2.states.singleScroll')} stretch>
        <div className="max-w-140">
          <FilterChipGroup<TypeFilter> label={t('kit.p2.filters.typeLabel')} options={typeOptions} value={type} onChange={setType} layout="scroll" />
        </div>
      </Specimen>
    </GallerySection>
  )
}

const HEALTH: readonly CertificateHealth[] = ['expired', 'expiringSoon', 'valid', 'noExpiry']

const P2_ICONS: readonly [string, LucideIcon][] = [
  ['FileText', FileText],
  ['IdCard', IdCard],
  ['Stethoscope', Stethoscope],
  ['GraduationCap', GraduationCap],
  ['Building2', Building2],
  ['ScanLine', ScanLine],
  ['Camera', Camera],
  ['Eye', Eye],
  ['EyeOff', EyeOff],
  ['ZoomIn', ZoomIn],
  ['ZoomOut', ZoomOut],
  ['RotateCw', RotateCw],
  ['Share2', Share2],
  ['Download', Download],
  ['FileSpreadsheet', FileSpreadsheet],
  ['History', History],
  ['Plane', Plane],
  ['Banknote', Banknote],
  ['Users', Users],
  ['Ruler', Ruler],
  ['Shirt', Shirt],
]

export function CertStatusSection() {
  const { t } = useTranslation('dev')
  return (
    <GallerySection id="cert-status" title={t('kit.sections.certStatus')}>
      <Specimen label={t('kit.p2.states.health')}>
        {HEALTH.map((health) => (
          <StatusChip key={health} kind={CERTIFICATE_STATUS_KIND[health]} label={t(`kit.p2.cert.${health}`)} />
        ))}
      </Specimen>
      <Specimen label={t('kit.p2.states.healthSolid')}>
        <StatusChip kind="overdue" tone="solid" label={t('kit.p2.cert.expiredSince')} />
        <StatusChip kind="due" label={t('kit.p2.cert.expiringIn')} />
      </Specimen>
      <Specimen label={t('kit.p2.states.tags')}>
        <Tag icon={WORKFLOW_TAG_ICONS.inRenewal} label={t('kit.p2.cert.inRenewal')} />
        <Tag icon={WORKFLOW_TAG_ICONS.submittedToAgency} label={t('kit.p2.cert.submitted')} />
        <Tag size="sm" icon={WORKFLOW_TAG_ICONS.inRenewal} label={t('kit.p2.cert.inRenewal')} />
      </Specimen>
      <Specimen label={t('kit.p2.states.row')} stretch>
        <ListGroup label={t('kit.p2.states.row')}>
          <ListItem
            leadingIcon={Stethoscope}
            title={t('kit.p2.cert.rowTitle')}
            supporting={
              <FactList
                facts={[
                  { id: 'number', label: t('kit.p2.cert.rowNumberLabel'), value: t('kit.p2.cert.rowNumber'), numeric: true },
                  { id: 'expires', label: t('kit.p2.cert.rowExpiresLabel'), value: t('kit.p2.cert.rowExpires'), numeric: true },
                ]}
              />
            }
            trailing={
              <span className="flex flex-col items-end gap-1">
                <StatusChip kind="overdue" size="sm" label={t('kit.p2.cert.expired')} />
                <Tag size="sm" icon={WORKFLOW_TAG_ICONS.inRenewal} label={t('kit.p2.cert.inRenewal')} />
              </span>
            }
            onSelect={() => undefined}
          />
        </ListGroup>
      </Specimen>
      <Specimen label={t('kit.p2.states.icons')}>
        <ul className="m-0 grid w-full list-none grid-cols-3 gap-2 p-0 medium:grid-cols-4 expanded:grid-cols-6">
          {P2_ICONS.map(([name, Icon]) => (
            <li key={name} className="flex min-h-12 items-center gap-2 text-label text-text-muted">
              <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text" />
              {/* Lucide component names are identifiers, shown as-is for reviewers. */}
              <span className="truncate">{name}</span>
            </li>
          ))}
        </ul>
      </Specimen>
    </GallerySection>
  )
}

export function ListDetailSection() {
  const { t } = useTranslation('dev')
  return (
    <GallerySection id="list-detail" title={t('kit.sections.listDetail')} columns={1}>
      <Specimen label={t('kit.p2.listDetail.title')} stretch>
        <InlineNotice kind="info">{t('kit.p2.listDetail.body')}</InlineNotice>
        <div aria-hidden className="hidden h-40 overflow-hidden rounded-card border border-border medium:flex">
          <div className="flex w-36 shrink-0 items-start border-r border-divider bg-surface p-3 text-label text-text-muted">{t('kit.p2.listDetail.list')}</div>
          <div className="flex min-w-0 flex-1 items-start bg-bg p-3 text-label text-text-muted">{t('kit.p2.listDetail.detail')}</div>
          <div className="flex w-40 shrink-0 flex-col items-start gap-2 border-l border-divider bg-surface p-3 text-label text-text-muted">
            <ScanLine size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
            {t('kit.p2.listDetail.tool')}
          </div>
        </div>
      </Specimen>
    </GallerySection>
  )
}
