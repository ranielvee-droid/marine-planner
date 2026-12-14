import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Card, EmptyState, FactList, Figures, ListGroup, ListItem, PageContainer, PRESS_LIFT, Tag, useToastStore } from '@/design/components'
import { cn } from '@/design/cn'
import { formatYmdDisplay } from '@/design/dates'
import { Check, CircleDashed, ClipboardList, Plus } from '@/design/icons'

import { useHiddenOnScrollDown } from '@/features/certificates/layoutHooks'
import { type DefectEntry, defectSections } from './model'

export interface DefectListProps {
  entries: readonly DefectEntry[]
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  layout: 'phone' | 'panel'
}

/** Open defects first (they stay visible until closed), then the closed ones. */
export function DefectList({ entries, selectedId, onSelect, onAdd, layout }: DefectListProps) {
  const { t } = useTranslation('ship-equipment')
  const rootRef = useRef<HTMLDivElement>(null)
  const phone = layout === 'phone'
  const fabHidden = useHiddenOnScrollDown(rootRef, phone && entries.length > 0)
  const toastShowing = useToastStore((s) => s.toasts.length > 0)

  if (entries.length === 0) {
    return (
      <div className="relative flex min-h-full flex-col" data-testid="defect-list">
        <PageContainer variant="dashboard" className="flex flex-1 flex-col justify-center">
          <EmptyState
            data-testid="defects-empty"
            icon={ClipboardList}
            title={t('defects.emptyTitle')}
            body={t('defects.emptyBody')}
            action={
              <Button variant="tonal" leadingIcon={Plus} onClick={onAdd} data-testid="defect-add-first">
                {t('defects.add')}
              </Button>
            }
          />
        </PageContainer>
      </div>
    )
  }

  const { open, closed } = defectSections(entries)
  return (
    <div ref={rootRef} className="relative flex min-h-full flex-col" data-testid="defect-list">
      <PageContainer variant="dashboard" className={cn('flex flex-col gap-6', phone && 'pb-24')}>
        {phone ? null : (
          <div className="flex">
            <Button variant="primary" leadingIcon={Plus} onClick={onAdd} data-testid="defect-add">
              {t('defects.add')}
            </Button>
          </div>
        )}
        <Group id="open" title={t('defects.open')} entries={open} empty={t('defects.noneOpen')} selectedId={selectedId} onSelect={onSelect} />
        {closed.length > 0 ? <Group id="closed" title={t('defects.closed')} entries={closed} selectedId={selectedId} onSelect={onSelect} /> : null}
      </PageContainer>
      {phone ? (
        <div
          className={cn(
            'fixed right-[calc(var(--spacing)*4+var(--safe-right))] bottom-[calc(var(--spacing)*20+var(--safe-bottom))] z-30 transition-[translate,opacity] duration-(--duration-2) ease-out motion-reduce:transition-none',
            (fabHidden || toastShowing) && 'pointer-events-none translate-y-[calc(100%+var(--spacing)*24)] opacity-0',
          )}
          aria-hidden={fabHidden || toastShowing || undefined}
        >
          <Button {...PRESS_LIFT} variant="primary" size="lg" leadingIcon={Plus} onClick={onAdd} tabIndex={fabHidden || toastShowing ? -1 : undefined} className="rounded-fab" data-testid="defect-add">
            {t('defects.add')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function Group({ id, title, entries, empty, selectedId, onSelect }: { id: string; title: string; entries: DefectEntry[]; empty?: string; selectedId: string | null; onSelect: (id: string) => void }) {
  const { t, i18n } = useTranslation('ship-equipment')
  const headingId = `defect-group-${id}-title`
  return (
    <section aria-labelledby={headingId} data-testid={`defect-group-${id}`}>
      <h2 id={headingId} className="mb-2 flex items-baseline gap-2 px-1 text-label font-strong text-text">
        <span>{title}</span>
        <span className="numerals font-figure text-text-muted">{entries.length}</span>
      </h2>
      {entries.length === 0 ? (
        <p className="px-1 text-body text-text-muted">{empty}</p>
      ) : (
        <Card padding="none" className="overflow-hidden">
          <ListGroup variant="plain" inset={false} label={title}>
            {entries.map(({ defect, itemLabel, link }) => {
              const date = defect.closedDate ? t('defects.closedOn', { date: formatYmdDisplay(defect.closedDate, i18n.language) }) : t('defects.openedOn', { date: formatYmdDisplay(defect.openedDate, i18n.language) })
              return (
                <ListItem
                  key={defect.id}
                  data-testid="defect-row"
                  data-defect-id={defect.id}
                  data-open={defect.closedDate === null ? 'true' : 'false'}
                  title={<span className="line-clamp-2">{defect.description}</span>}
                  supporting={<FactList facts={[itemLabel, <Figures key="d" text={date} />, link ? t('defects.fromChecklist', { title: link.templateTitle }) : null]} />}
                  trailing={<Tag size="sm" icon={defect.closedDate ? Check : CircleDashed} label={defect.closedDate ? t('defectWords.closed') : t('defectWords.open')} />}
                  selected={defect.id === selectedId}
                  onSelect={() => onSelect(defect.id)}
                />
              )
            })}
          </ListGroup>
        </Card>
      )}
    </section>
  )
}
