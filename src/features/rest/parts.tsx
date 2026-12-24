import { useTranslation } from 'react-i18next'

import { StatusChip, type StatusKind, Tag } from '@/design/components'
import { cn } from '@/design/cn'
import { Globe } from '@/design/icons'
import { REST_RULES, type RestChecks, type RestRule, type RuleResult } from '@/domain/restHours'

import { momentLabel, useHours } from './format'
import type { RestNowState, RestRow } from './model'

/** What a day is, as icon and word: broken first, then what it still needs, then OK. */
export function RowStatus({ row, size = 'sm' }: { row: RestRow; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('rest')
  const chip = (kind: StatusKind, key: string) => <StatusChip kind={kind} size={size} label={t(`status.${key}`)} data-testid="rest-status" data-state={key} />
  if (row.kind === 'skipped') return <Tag size={size} icon={Globe} label={t('status.skipped')} />
  if (row.kind === 'missing') return chip('neutral', 'missing')
  if (row.kind === 'ahead' || !row.checked) return null
  const { state } = row.checked
  if (state === 'breach') return chip('overdue', 'breach')
  if (state === 'forecast') return chip('due', 'forecast')
  if (row.toConfirm) return chip('due', 'confirm')
  return state === 'incomplete' ? chip('neutral', 'incomplete') : chip('ok', 'ok')
}

const NOW_KIND: Partial<Record<RestNowState, StatusKind>> = { breached: 'overdue', ahead: 'due', soon: 'due', ok: 'ok' }

/** The status placard of "now", on Home, in the Planner and on the rest screen. */
export function NowStatus({ state, size = 'md' }: { state: RestNowState; size?: 'sm' | 'md' }) {
  const { t } = useTranslation('rest')
  const kind = NOW_KIND[state]
  return kind ? <StatusChip kind={kind} size={size} label={t(`now.${state}`)} data-testid="rest-now-status" data-state={state} /> : null
}

export interface RuleRowsProps {
  checks: RestChecks
  now: number
  /** The day's own ship's clock, for the times of a breach. */
  offsetMinutes: number
}

/** The four limits, each with the figure that decides, the limit, and icon and word. */
export function RuleRows({ checks, now, offsetMinutes }: RuleRowsProps) {
  return (
    <ul className="m-0 flex list-none flex-col p-0" data-testid="rest-rules">
      {REST_RULES.map((rule) => (
        <RuleRow key={rule} rule={rule} result={checks[rule]} now={now} offsetMinutes={offsetMinutes} />
      ))}
    </ul>
  )
}

function RuleRow({ rule, result, now, offsetMinutes }: { rule: RestRule; result: RuleResult; now: number; offsetMinutes: number }) {
  const { t, i18n } = useTranslation('rest')
  const hours = useHours()
  const { state, value, longest, from, to, at } = result
  const ahead = state === 'breach' && at !== null && at > now
  const figure = value === null ? (state === 'incomplete' ? t('rules.unknown') : t('rules.noWork')) : hours(value)
  const window = state === 'breach' && from !== null && to !== null ? { from: momentLabel(from, offsetMinutes, i18n.language), to: momentLabel(to, offsetMinutes, i18n.language) } : null
  return (
    <li className="border-t border-divider py-3 first:border-t-0 first:pt-0 last:pb-0" data-testid={`rest-rule-${rule}`} data-state={ahead ? 'forecast' : state}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-body font-strong text-text">{t(`rules.${rule}`)}</p>
          <p className="text-label text-text-muted">{t(`limits.${rule}`)}</p>
        </div>
        <StatusChip
          size="sm"
          kind={state === 'ok' ? 'ok' : state === 'incomplete' ? 'neutral' : ahead ? 'due' : 'overdue'}
          label={t(`status.${state === 'ok' ? 'ok' : state === 'incomplete' ? 'incomplete' : ahead ? 'forecast' : 'breach'}`)}
        />
      </div>
      <p className={cn('mt-1 text-body', state === 'incomplete' ? 'text-text-muted' : 'text-text')} data-testid={`rest-figure-${rule}`}>
        <span className={cn(value !== null && 'numerals font-strong')}>{figure}</span>
        {rule === 'split' && longest !== null ? <span className="text-text-muted">{t('rules.longest', { hours: hours(longest) })}</span> : null}
      </p>
      {window ? <p className="text-label text-text-muted">{t('rules.window', window)}</p> : null}
    </li>
  )
}
