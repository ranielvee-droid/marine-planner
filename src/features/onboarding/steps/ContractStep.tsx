import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { Card, FilterPill, NumberField, Readout, SettingRow } from '@/design/components'
import { isValidYmd } from '@/domain/ymd'
import { formatYmd, todayYmd } from '@/lib/dates'

import { MONTH_SUGGESTIONS, derivedSignOff, parseMonths, plannedSignOff } from '../model'
import { DateField, StepHeader, SuggestionPills } from '../parts'
import { FIELD_ATTR } from '../stepProps'
import type { StepProps } from '../stepProps'

export function ContractStep({ draft, update, errorFor, touch, headingId }: StepProps) {
  const { t, i18n } = useTranslation('onboarding')
  const { settings } = useSettings()
  const contract = draft.contract
  const set = (patch: Partial<typeof contract>): void => update((d) => ({ ...d, contract: { ...d.contract, ...patch } }))

  const derived = derivedSignOff(contract)
  const planned = plannedSignOff(contract)
  const months = parseMonths(contract.months)
  const overriding = contract.plannedOverride !== null
  const today = todayYmd(settings.time.display === 'zone' ? settings.time.zoneOffsetMinutes : 0)

  return (
    <div className="flex flex-col gap-6">
      <StepHeader id={headingId} title={t('contract.title')} intro={t('contract.intro')} />
      <div className="flex flex-col gap-3">
        <DateField
          label={t('contract.signOn')}
          hint={t('contract.signOnHint')}
          placeholder={t('contract.datePlaceholder')}
          value={contract.signOnDate}
          onValueChange={(signOnDate) => set({ signOnDate })}
          onBlur={() => touch('signOnDate')}
          error={errorFor('signOnDate')}
          enterKeyHint="next"
        />
        {/* A quick chip like the date sheet's, on the field's left edge (the months pills below match). */}
        <div className="flex flex-wrap gap-2">
          <FilterPill label={t('actions.today')} selected={contract.signOnDate === today} aria-pressed={contract.signOnDate === today} onClick={() => set({ signOnDate: today })} />
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <NumberField
          {...FIELD_ATTR}
          label={t('contract.months')}
          hint={t('contract.monthsHint')}
          // The unit only beside a figure: an empty field with a floating "months" reads as a value.
          unit={contract.months.trim() ? t('contract.monthsUnit') : undefined}
          mode="numeric"
          maxLength={3}
          value={contract.months}
          onChange={(e) => set({ months: e.target.value.replace(/\D/g, '') })}
          onBlur={() => touch('months')}
          error={errorFor('months')}
          enterKeyHint="done"
        />
        <SuggestionPills
          label={t('contract.monthsSuggestions')}
          options={MONTH_SUGGESTIONS.map((count) => ({ value: String(count), label: t('contract.monthsChoice', { count }) }))}
          value={contract.months.trim()}
          onPick={(value) => set({ months: value })}
        />
      </div>

      <Card as="section" padding="none" aria-label={t('contract.plannedSignOff')}>
        <div className="px-4 py-4 medium:px-5">
          {/*
            The Readout (DESIGN.md §11): the date as people say it (DD Mon YYYY; ISO is only what is typed in
            a field), the ledger, then what it is under it, never as an eyebrow above the figure.
          */}
          {planned ? (
            <Readout
              data-testid="planned-sign-off"
              size="l"
              value={formatYmd(planned, i18n.language)}
              label={t('contract.plannedSignOff')}
              meta={overriding ? t('contract.setByHand') : t('contract.derivedFrom', { count: months ?? 0 })}
            />
          ) : (
            <Readout size="l" value="—" label={t('contract.plannedSignOff')} meta={t('contract.plannedEmpty')} />
          )}
        </div>
        <SettingRow
          title={t('contract.override')}
          description={t('contract.overrideDescription')}
          toggle={{ checked: overriding, onChange: (on) => set({ plannedOverride: on ? (derived ?? '') : null }) }}
        />
        {overriding ? (
          <div className="border-t border-divider px-4 py-4 medium:px-5">
            <DateField
              label={t('contract.overrideField')}
              placeholder={t('contract.datePlaceholder')}
              value={contract.plannedOverride ?? ''}
              onValueChange={(plannedOverride) => set({ plannedOverride })}
              onBlur={() => touch('plannedOverride')}
              error={errorFor('plannedOverride')}
              hint={derived && isValidYmd(derived) ? t('contract.calculated', { date: formatYmd(derived, i18n.language) }) : undefined}
              enterKeyHint="done"
            />
          </div>
        ) : null}
      </Card>
    </div>
  )
}
