import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, PillGroup, Sheet, TextField } from '@/design/components'
import { cn } from '@/design/cn'
import { Check, ICON_SIZES, ICON_STROKE } from '@/design/icons'
import { categoryLabelKey, presetsByCategory } from '@/domain/certificatePresets'
import { CERTIFICATE_CATEGORIES, type CertificateCategory } from '@/domain/types'

export interface TypeChoice {
  typeKey: string | null
  customType: string | null
  category: CertificateCategory
}

export interface TypePickerProps {
  open: boolean
  onClose: () => void
  value: TypeChoice | null
  onChoose: (choice: TypeChoice) => void
}

/**
 * The document type picker: every preset, grouped by category in the fixed order, then "Your own
 * type" (a label and a category). Choosing closes the sheet.
 */
export function TypePicker({ open, onClose, value, onChoose }: TypePickerProps) {
  const { t } = useTranslation('certificates')
  const [custom, setCustom] = useState(value && !value.typeKey ? (value.customType ?? '') : '')
  const [customCategory, setCustomCategory] = useState<CertificateCategory>(value?.category ?? 'other')
  const [customError, setCustomError] = useState<string | null>(null)

  const applyCustom = (): void => {
    const label = custom.trim()
    if (!label) {
      setCustomError(t('typePicker.customRequired'))
      return
    }
    if (label.length > 200) {
      setCustomError(t('fields.tooLong'))
      return
    }
    onChoose({ typeKey: null, customType: label, category: customCategory })
  }

  return (
    <Sheet open={open} onClose={onClose} title={t('typePicker.title')}>
      <div className="flex flex-col gap-4 pb-2" data-testid="type-picker">
        {CERTIFICATE_CATEGORIES.filter((c) => c !== 'other').map((category) => (
          <section key={category} aria-labelledby={`tp-${category}`}>
            <h3 id={`tp-${category}`} className="mb-1 text-label font-strong text-text-muted">
              {t(categoryLabelKey(category))}
            </h3>
            <ul className="m-0 flex list-none flex-col p-0">
              {presetsByCategory(category).map((preset) => {
                const selected = value?.typeKey === preset.key
                return (
                  <li key={preset.key}>
                    <button
                      type="button"
                      data-testid={`type-${preset.key}`}
                      aria-pressed={selected}
                      onClick={() => onChoose({ typeKey: preset.key, customType: null, category: preset.category })}
                      className={cn(
                        'flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-button px-3 py-2 text-left text-body transition-colors duration-(--duration-1) ease-out',
                        selected ? 'bg-selection font-strong text-accent-text night:ring-2 night:ring-selection-edge night:ring-inset' : 'text-text hover:bg-state-hover active:bg-state-pressed',
                      )}
                    >
                      <span className="min-w-0 flex-1">{t(`types.${preset.key}`)}</span>
                      {selected ? <Check aria-hidden size={ICON_SIZES.sm} strokeWidth={ICON_STROKE} className="shrink-0" /> : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
        <section aria-labelledby="tp-custom" className="flex flex-col gap-3 border-t border-divider pt-4">
          <h3 id="tp-custom" className="text-label font-strong text-text-muted">
            {t('typePicker.custom')}
          </h3>
          <TextField
            label={t('typePicker.customLabel')}
            hint={t('typePicker.customHint')}
            value={custom}
            error={customError ?? undefined}
            data-testid="type-custom"
            onChange={(e) => {
              setCustom(e.target.value)
              setCustomError(null)
            }}
            enterKeyHint="done"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                applyCustom()
              }
            }}
          />
          <div className="flex flex-col gap-1">
            <span id="tp-custom-category" className="text-label font-strong text-text-muted">
              {t('typePicker.customCategory')}
            </span>
            <PillGroup<CertificateCategory>
              labelledBy="tp-custom-category"
              label={t('typePicker.customCategory')}
              options={CERTIFICATE_CATEGORIES.map((c) => ({ value: c, label: t(categoryLabelKey(c)) }))}
              value={customCategory}
              onChange={setCustomCategory}
            />
          </div>
          <div>
            <Button variant="tonal" onClick={applyCustom} data-testid="type-custom-use">
              {t('typePicker.useCustom')}
            </Button>
          </div>
        </section>
      </div>
    </Sheet>
  )
}
