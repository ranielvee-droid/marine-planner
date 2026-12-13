import { useTranslation } from 'react-i18next'

import { useSettings } from '@/app/providers'
import { Button, NumberField, Numeral, Toggle } from '@/design/components'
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
      <div className="flex flex-col gap-2">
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
        <div>
          <Button variant="ghost" onClick={() => set({ signOnDate: today })}>
            {t('actions.today')}
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <NumberField
          {...FIELD_ATTR}
          label={t('contract.months')}
          hint={t('contract.monthsHint')}
          unit={t('contract.monthsUnit')}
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

      <section aria-labelledby={`${headingId}-planned`} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4 shadow-(--shadow-1) medium:p-5">
        <h3 id={`${headingId}-planned`} className="text-label font-strong text-text-muted">
          {t('contract.plannedSignOff')}
        </h3>
        {planned && !overriding ? (
          <>
            <Numeral data-testid="planned-sign-off" value={planned} size="l" />
            <p className="text-label text-text-muted">{t('contract.derivedFrom', { count: months ?? 0, date: formatYmd(planned, i18n.language) })}</p>
          </>
        ) : overriding && planned ? (
          <>
            <Numeral data-testid="planned-sign-off" value={planned} size="l" />
            <p className="text-label text-text-muted">{t('contract.setByHand', { date: formatYmd(planned, i18n.language) })}</p>
          </>
        ) : (
          <p className="text-body text-text-muted">{t('contract.plannedEmpty')}</p>
        )}
        <div className="-mx-3 mt-1">
          <Toggle
            label={t('contract.override')}
            description={t('contract.overrideDescription')}
            checked={overriding}
            onChange={(on) => set({ plannedOverride: on ? (derived ?? '') : null })}
          />
        </div>
        {overriding ? (
          <DateField
            label={t('contract.overrideField')}
            placeholder={t('contract.datePlaceholder')}
            value={contract.plannedOverride ?? ''}
            onValueChange={(plannedOverride) => set({ plannedOverride })}
            onBlur={() => touch('plannedOverride')}
            error={errorFor('plannedOverride')}
            hint={derived && isValidYmd(derived) ? t('contract.calculated', { date: derived }) : undefined}
            enterKeyHint="done"
          />
        ) : null}
      </section>
    </div>
  )
}
