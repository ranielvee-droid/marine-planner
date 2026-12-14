import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Segmented, TextField } from '@/design/components'
import { cn } from '@/design/cn'

import { useFieldError, type FieldKind } from '../fieldErrors'
import { parseAngle, type AngleKind, type Parsed } from '../parse'

export interface ParsedFieldProps<T> {
  label: ReactNode
  value: string
  onChange: (text: string) => void
  parse: (text: string) => Parsed<T>
  field: FieldKind
  hint?: ReactNode
  unit?: string
  placeholder?: string
  /** On leaving the field with a readable value: tidy the text, remember it. */
  onCommit?: (value: T) => void
  /** Shown when the text reads, after leaving the field: the tidy form of the value. */
  format?: (value: T) => string
  inputMode?: 'decimal' | 'numeric' | 'text'
  testId?: string
  className?: string
}

/**
 * A figure field that reads liberally and says what to fix on blur (TextField `validate`). On leaving it
 * with a readable value the text is rewritten in the tidy form (`format`), so what is shown is what was used.
 */
export function ParsedField<T>({ label, value, onChange, parse, field, hint, unit, placeholder, onCommit, format, inputMode = 'decimal', testId, className }: ParsedFieldProps<T>) {
  const message = useFieldError()
  return (
    <TextField
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      validate={(text) => {
        const p = parse(text)
        return p.ok ? null : message(field, p.error)
      }}
      onBlur={() => {
        const p = parse(value)
        if (!p.ok) return
        if (format) {
          const tidy = format(p.value)
          if (tidy !== value) onChange(tidy)
        }
        onCommit?.(p.value)
      }}
      hint={hint}
      suffix={unit}
      placeholder={placeholder}
      inputMode={inputMode}
      autoComplete="off"
      spellCheck={false}
      numeric
      data-testid={testId}
      containerClassName={className}
    />
  )
}

export interface AngleFieldProps {
  label: ReactNode
  kind: AngleKind
  value: string
  onChange: (text: string) => void
  /** N/S (latitude) or E/W (longitude) toggle; absent for altitudes. */
  hemisphere?: 'N' | 'S' | 'E' | 'W'
  onHemisphere?: (h: 'N' | 'S' | 'E' | 'W') => void
  /** The core's degrees-and-minutes formatter (`formatDM`), for the tidy text after leaving the field. */
  formatDM: (deg: number) => string
  hint?: ReactNode
  placeholder?: string
  onCommit?: (deg: number) => void
  testId?: string
  className?: string
}

/**
 * Degrees and minutes, typed as the officer writes them ("35 12.4", "35°12.4'N", "N 35 12.4"). A letter
 * typed in the box moves the N/S or E/W toggle and leaves the box; the text is tidied to `35° 12.4′`.
 */
export function AngleField({ label, kind, value, onChange, hemisphere, onHemisphere, formatDM, hint, placeholder, onCommit, testId, className }: AngleFieldProps) {
  const { t } = useTranslation('navigation')
  const id = useId()
  const message = useFieldError()
  const options =
    kind === 'lat'
      ? ([
          { value: 'N', label: t('fields.north') },
          { value: 'S', label: t('fields.south') },
        ] as const)
      : kind === 'lon'
        ? ([
            { value: 'E', label: t('fields.east') },
            { value: 'W', label: t('fields.west') },
          ] as const)
        : null
  return (
    <div className={cn('flex min-w-0 items-start gap-3', className)}>
      <TextField
        id={`angle-${id}`}
        label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        validate={(text) => {
          const p = parseAngle(text, kind)
          return p.ok ? null : message(kind, p.error)
        }}
        onBlur={() => {
          const p = parseAngle(value, kind)
          if (!p.ok) return
          if (p.value.hemisphere && onHemisphere) onHemisphere(p.value.hemisphere)
          const tidy = kind === 'alt' && p.value.deg < 0 ? `-${formatDM(-p.value.deg)}` : formatDM(p.value.deg)
          if (tidy !== value) onChange(tidy)
          const signed = p.value.hemisphere === 'S' || p.value.hemisphere === 'W' || (!p.value.hemisphere && (hemisphere === 'S' || hemisphere === 'W')) ? -p.value.deg : p.value.deg
          onCommit?.(kind === 'alt' ? p.value.deg : signed)
        }}
        hint={hint}
        placeholder={placeholder}
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        numeric
        data-testid={testId}
        containerClassName="min-w-0 flex-1"
      />
      {options && hemisphere && onHemisphere ? (
        // Aligned with the input box: the label row above the box is 20 dp plus the 4 dp gap.
        <div className="mt-6 w-40 shrink-0">
          <Segmented
            fullWidth
            label={kind === 'lat' ? t('fields.latHemisphere') : t('fields.lonHemisphere')}
            options={options}
            value={hemisphere as (typeof options)[number]['value']}
            onChange={(v) => onHemisphere(v)}
          />
        </div>
      ) : null}
    </div>
  )
}
