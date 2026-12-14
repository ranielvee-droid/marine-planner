import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Card, CardHeader, CardTitle, FactList, Figures, ListGroup, ListItem, PageGrid, StatusChip } from '@/design/components'
import { cn } from '@/design/cn'
import { ClipboardList, FileSpreadsheet, FileText, LifeBuoy, ListChecks, type LucideIcon } from '@/design/icons'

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
            <ListItem
              key={s.key}
              data-testid={`ship-section-${s.key}`}
              data-rank={s.rank}
              leadingIcon={ICONS[s.key]}
              title={s.title}
              supporting={<FactList facts={s.facts.map((fact, i) => ({ id: String(i), value: <Figures text={fact} /> }))} />}
              trailing={s.chip ? <StatusChip kind={s.chip.kind} label={s.chip.label} size="sm" /> : undefined}
              chevron
              onSelect={() => void navigate(s.href)}
            />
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
