import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { TextField } from '@/design/components'

import { parseNumber } from '../parse'
import type { Limits } from '../toolCalc'

/** A figure with its limits: the message on leaving the field names them. */
export function NumField({ label, value, onChange, limits, unit, hint, onCommit, testId }: { label: ReactNode; value: string; onChange: (text: string) => void; limits: Limits; unit?: string; hint?: ReactNode; /** On leaving it: the value, or null when emptied. */ onCommit?: (value: number | null) => void; testId?: string }) {
  const { t } = useTranslation('navigation')
  return (
    <TextField
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      validate={(text) => {
        const p = parseNumber(text, limits)
        return p.ok || p.error === 'empty' ? null : p.error === 'range' ? t('errors.numberRange', { min: limits.min, max: limits.max }) : t('errors.numberFormat')
      }}
      onBlur={() => {
        const p = parseNumber(value, limits)
        if (p.ok) onCommit?.(p.value)
        else if (value.trim() === '') onCommit?.(null)
      }}
      hint={hint}
      suffix={unit}
      inputMode={limits.min < 0 ? 'text' : 'decimal'}
      autoComplete="off"
      spellCheck={false}
      numeric
      data-testid={testId}
    />
  )
}
