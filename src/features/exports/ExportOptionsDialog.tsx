import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, InlineNotice, RadioCardGroup, Sheet, Toggle } from '@/design/components'
import { FileSpreadsheet, FileText } from '@/design/icons'

import { type CvOptions, type ExportKind, type ExportOptionsByKind, REGISTER_FILTERS, type RegisterFilter, type RegisterOptions, exportFormat } from './model'

export interface ExportOptionsDialogProps<K extends ExportKind = ExportKind> {
  kind: K
  open: boolean
  /** The options the dialog starts from (the last ones used, else all off). */
  initial: ExportOptionsByKind[K]
  onCancel: () => void
  onCreate: (options: ExportOptionsByKind[K]) => void
}

const TITLE_KEY: Record<ExportKind, string> = {
  cv: 'options.titleCv',
  registerPdf: 'options.titleRegisterPdf',
  registerCsv: 'options.titleRegisterCsv',
}

/**
 * Options before an export is made, per export; all off by default. CV: hide numbers, photo, next
 * of kin. Register (PDF and CSV): which documents, renewal history, hide numbers. Bank details are
 * never an option.
 */
export function ExportOptionsDialog<K extends ExportKind>({ kind, open, initial, onCancel, onCreate }: ExportOptionsDialogProps<K>) {
  const { t } = useTranslation('exports')
  const [draft, setDraft] = useState<ExportOptionsByKind[K]>(initial)
  const format = exportFormat(kind)
  const titleKey: string = TITLE_KEY[kind as ExportKind]

  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={t(titleKey)}
      description={t('options.description')}
      actions={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {t('actions.cancel')}
          </Button>
          <Button variant="primary" leadingIcon={format === 'csv' ? FileSpreadsheet : FileText} onClick={() => onCreate(draft)} data-testid="export-options-create">
            {format === 'csv' ? t('actions.createCsv') : t('actions.createPdf')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2" data-testid={`export-options-${kind}`}>
        {kind === 'cv' ? (
          <CvFields value={draft as CvOptions} onChange={(next) => setDraft(next as ExportOptionsByKind[K])} />
        ) : (
          <RegisterFields value={draft as RegisterOptions} onChange={(next) => setDraft(next as ExportOptionsByKind[K])} />
        )}
        <InlineNotice kind="info" className="mt-2">
          {t('options.neverBank')}
        </InlineNotice>
      </div>
    </Sheet>
  )
}

function CvFields({ value, onChange }: { value: CvOptions; onChange: (next: CvOptions) => void }) {
  const { t } = useTranslation('exports')
  return (
    <>
      <Toggle
        checked={value.maskNumbers}
        onChange={(maskNumbers) => onChange({ ...value, maskNumbers })}
        label={t('options.maskNumbers')}
        description={t('options.maskNumbersHint')}
      />
      <Toggle
        checked={value.includePhoto}
        onChange={(includePhoto) => onChange({ ...value, includePhoto })}
        label={t('options.includePhoto')}
        description={t('options.includePhotoHint')}
      />
      <Toggle
        checked={value.includeNextOfKin}
        onChange={(includeNextOfKin) => onChange({ ...value, includeNextOfKin })}
        label={t('options.includeNextOfKin')}
        description={t('options.includeNextOfKinHint')}
      />
    </>
  )
}

function RegisterFields({ value, onChange }: { value: RegisterOptions; onChange: (next: RegisterOptions) => void }) {
  const { t } = useTranslation('exports')
  const options = REGISTER_FILTERS.map((f) => ({ value: f, title: t(`filters.${f}`), description: t(`filterHints.${f}`) }))
  const historyAllowed = value.filter === 'all'
  return (
    <>
      <p className="text-label font-strong text-text-muted" aria-hidden>
        {t('options.filter')}
      </p>
      <RadioCardGroup<RegisterFilter> label={t('options.filter')} options={options} value={value.filter} onChange={(filter) => onChange({ ...value, filter })} />
      <Toggle
        className="mt-2"
        checked={historyAllowed && value.includeSuperseded}
        disabled={!historyAllowed}
        onChange={(includeSuperseded) => onChange({ ...value, includeSuperseded })}
        label={t('options.includeSuperseded')}
        description={historyAllowed ? t('options.includeSupersededHint') : t('options.includeSupersededOnlyAll')}
      />
      <Toggle
        checked={value.maskNumbers}
        onChange={(maskNumbers) => onChange({ ...value, maskNumbers })}
        label={t('options.maskNumbers')}
        description={t('options.maskNumbersHint')}
      />
    </>
  )
}
