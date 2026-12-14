import { useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'
import { InlineNotice, SearchField, Sheet } from '@/design/components'
import { cn } from '@/design/cn'
import { fieldBoxClass } from '@/design/components/styles'
import { Check, ChevronDown, ICON_SIZES, ICON_STROKE } from '@/design/icons'
import type { BodyId } from '@/lib/astro'

import type { Astro } from '../astro'
import { bodyOptions, matchesBody, useBodyName, type BodyGroup } from '../bodies'

export interface BodyPickerProps {
  astro: Astro
  label: string
  value: BodyId | null
  onChange: (id: BodyId) => void
  groups?: readonly BodyGroup[]
  error?: string
  testId?: string
}

/**
 * The body field: a 56 dp select that opens a sheet with a search box and the bodies grouped as Sun and
 * Moon, planets, and the 57 navigational stars with Polaris (searchable by name or almanac number). Sirius
 * and Rigil Kentaurus carry the caution note, in the list and under the field once chosen.
 */
export function BodyPicker({ astro, label, value, onChange, groups = ['sunMoon', 'planets', 'stars'], error, testId = 'nav-body' }: BodyPickerProps) {
  const { t } = useTranslation('navigation')
  const name = useBodyName(astro)
  const id = useId()
  const fieldId = `body-${id}`
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const options = useMemo(() => bodyOptions(astro, groups, name), [astro, groups, name])
  const shown = options.filter((o) => matchesBody(o, query))
  const selected = options.find((o) => o.id === value) ?? null
  const caution = selected?.caution ?? false

  const choose = (next: BodyId): void => {
    if (next !== value) void haptics.selection()
    onChange(next)
    setOpen(false)
    setQuery('')
  }
  const groupTitle: Record<BodyGroup, string> = { sunMoon: t('bodyPicker.sunMoon'), planets: t('bodyPicker.planets'), stars: t('bodyPicker.stars') }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="group/field flex min-w-0 flex-col gap-1">
        <span id={`${fieldId}-label`} className="text-label font-strong text-text-muted">
          {label}
        </span>
        <button
          id={fieldId}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-labelledby={`${fieldId}-label ${fieldId}-value`}
          aria-invalid={error ? true : undefined}
          data-testid={testId}
          data-value={value ?? ''}
          onClick={() => setOpen(true)}
          className={cn(fieldBoxClass({ error: Boolean(error) }), 'cursor-pointer text-left hover:bg-state-hover')}
        >
          <span id={`${fieldId}-value`} className={cn('min-w-0 flex-1 truncate text-body', selected ? 'text-inherit' : 'text-text-muted')}>
            {selected ? (
              <>
                {selected.no !== undefined && selected.no > 0 ? <span className="numerals mr-2 text-text-muted">{selected.no}</span> : null}
                {selected.name}
              </>
            ) : (
              t('bodyPicker.placeholder')
            )}
          </span>
          <ChevronDown aria-hidden size={ICON_SIZES.md} strokeWidth={ICON_STROKE} className="shrink-0 text-text-muted" />
        </button>
        {error ? <p className="text-label font-strong text-status-overdue-fg">{error}</p> : null}
      </div>
      {caution ? (
        <InlineNotice kind="caution" compact data-testid="nav-body-caution">
          {t('bodyPicker.cautionFull', { name: selected?.name ?? '' })}
        </InlineNotice>
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} title={t('bodyPicker.title')} initialFocusRef={searchRef}>
        <div className="flex flex-col gap-3 pb-2" data-testid="nav-body-sheet">
          <SearchField ref={searchRef} label={t('bodyPicker.search')} hideLabel placeholder={t('bodyPicker.searchPlaceholder')} value={query} onChange={setQuery} debounceMs={0} />
          {shown.length === 0 ? <p className="px-1 text-body text-text-muted">{t('bodyPicker.none', { query })}</p> : null}
          {groups
            .filter((g) => shown.some((o) => o.group === g))
            .map((g) => (
              <section key={g} aria-labelledby={`${fieldId}-${g}`}>
                <h3 id={`${fieldId}-${g}`} className="px-1 pt-2 pb-1 text-label font-strong text-text-muted">
                  {groupTitle[g]}
                </h3>
                <div role="radiogroup" aria-labelledby={`${fieldId}-${g}`} className="-mx-2 flex flex-col">
                  {shown
                    .filter((o) => o.group === g)
                    .map((o) => {
                      const isSelected = o.id === value
                      return (
                        <button
                          key={o.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          data-body={o.id}
                          onClick={() => choose(o.id)}
                          className={cn(
                            'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-button px-3 py-2 text-left transition-colors duration-(--duration-1)',
                            isSelected ? 'bg-selection text-accent-text night:ring-2 night:ring-selection-edge night:ring-inset' : 'text-text hover:bg-state-hover active:bg-state-pressed',
                          )}
                        >
                          {g === 'stars' ? (
                            <span className="numerals w-8 shrink-0 text-right text-body text-text-muted">{o.no ? o.no : ''}</span>
                          ) : null}
                          <span className="min-w-0 flex-1">
                            <span className={cn('block text-body-lg', isSelected && 'font-strong')}>{o.name}</span>
                            {o.caution ? <span className="block text-label text-text-muted">{t('bodyPicker.caution')}</span> : null}
                          </span>
                          {o.mag !== undefined ? (
                            <span className="numerals shrink-0 text-label text-text-muted" aria-label={t('bodyPicker.magnitude', { mag: o.mag.toFixed(1) })}>
                              {o.mag.toFixed(1)}
                            </span>
                          ) : null}
                          {isSelected ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
                        </button>
                      )
                    })}
                </div>
              </section>
            ))}
        </div>
      </Sheet>
    </div>
  )
}
