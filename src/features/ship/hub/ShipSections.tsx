import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import type { KeyboardEvent } from 'react'

import { Card, CardHeader, CardTitle, FactList, Figures, ListGroup, PageGrid, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { ChevronRight, ClipboardList, FileSpreadsheet, FileText, ICON_SIZES, ICON_STROKE, LifeBuoy, ListChecks, type LucideIcon } from '@/design/icons'

import type { SectionKey, SectionSummary } from './summary'

const ICONS: Record<SectionKey, LucideIcon> = {
  equipment: LifeBuoy,
  checklists: ListChecks,
  certificates: FileText,
  defects: ClipboardList,
  reports: FileSpreadsheet,
}

export interface ShipSectionsProps {
  sections: readonly SectionSummary[]
  /** rows: one list of section rows (phone, one panel); tiles: a grid of tiles that open a section (tablet). */
  layout: 'rows' | 'tiles'
}

/**
 * The ship's register sections with what needs doing in each. Phone: one raised list of rows. Tablet: tiles
 * in the page grid, each a different section that opens on tap (never a row of identical icon cards).
 */
export function ShipSections({ sections, layout }: ShipSectionsProps) {
  const { t } = useTranslation('ship-equipment')
  const navigate = useNavigate()
  const heading = (
    <h2 id="ship-sections-title" className="text-title font-strong text-text">
      {t('hub.title')}
    </h2>
  )

  if (layout === 'rows') {
    return (
      <section aria-labelledby="ship-sections-title" className="flex flex-col gap-2" data-testid="ship-sections" data-layout="rows">
        {heading}
        <ListGroup label={t('hub.title')}>
          {sections.map((s) => (
            <SectionRow key={s.key} section={s} onOpen={() => void navigate(s.href)} />
          ))}
        </ListGroup>
      </section>
    )
  }

  return (
    <section aria-labelledby="ship-sections-title" className="flex flex-col gap-3" data-testid="ship-sections" data-layout="tiles">
      {heading}
      <PageGrid columns={2}>
        {sections.map((s) => (
          <Card
            key={s.key}
            interactive
            onClick={() => void navigate(s.href)}
            className={cn(s.key === 'reports' && 'col-span-full')}
            data-testid={`ship-section-${s.key}`}
            data-rank={s.rank}
          >
            <CardHeader trailing={s.chip ? <StatusChip kind={s.chip.kind} label={s.chip.label} size="md" /> : undefined}>
              <CardTitle as="h3">{s.title}</CardTitle>
            </CardHeader>
            <FactList
              layout={s.key === 'reports' ? 'wrap' : 'stack'}
              size="body"
              className="mt-2"
              facts={s.facts.map((fact, i) => ({ id: String(i), value: <Figures text={fact} className={i === 0 && s.rank <= 1 ? 'font-strong' : undefined} /> }))}
            />
          </Card>
        ))}
      </PageGrid>
    </section>
  )
}

/** A section row on phone: the name with its placard on one line, the facts full width under it. */
function SectionRow({ section: s, onOpen }: { section: SectionSummary; onOpen: () => void }) {
  const Icon = ICONS[s.key]
  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onOpen()
    }
  }
  return (
    <li className="list-none" data-testid={`ship-section-${s.key}`} data-rank={s.rank}>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={onKey}
        className="group/row flex min-h-18 w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors duration-(--duration-1) ease-out hover:bg-state-hover active:bg-state-pressed"
      >
        <span className="flex size-10 shrink-0 items-center justify-center text-text-muted">
          <Icon aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} />
        </span>
        <span className="min-w-0 flex-1 py-1">
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="text-body-lg font-strong text-text">{s.title}</span>
            {s.chip ? <StatusChip kind={s.chip.kind} label={s.chip.label} size="sm" /> : null}
          </span>
          <FactList className="mt-1" facts={s.facts.map((fact, i) => ({ id: String(i), value: <Figures text={fact} /> }))} />
        </span>
        <ChevronRight aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="mt-2 shrink-0 text-text-faint group-active/row:text-text-muted" />
      </div>
    </li>
  )
}
