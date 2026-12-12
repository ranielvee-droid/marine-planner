import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AutosaveIndicator, ListGroup, ListItem, NumberField, Numeral, StatusChip, TextField } from '@/design/components'
import { Anchor, BookOpen, FileText, HardDrive, IdCard, Languages, Radio } from '@/design/icons'

import { GallerySection, NoBreakDates, Specimen } from '../Specimen'
import { useStatusLabels } from './useStatusLabels'

export function ListsSection() {
  const { t } = useTranslation('dev')
  const labels = useStatusLabels()
  const [selected, setSelected] = useState('sirb')
  return (
    <GallerySection id="lists" title={t('kit.sections.lists')}>
      <Specimen label={`${t('kit.states.surface')} / ${t('kit.states.selected')}`} stretch>
        <ListGroup label={t('kit.list.label')}>
          <ListItem
            leadingIcon={IdCard}
            title={t('kit.list.passport')}
            supporting={<NoBreakDates text={t('kit.list.passportMeta')} />}
            trailing={<StatusChip kind="ok" label={labels.ok} />}
            onSelect={() => setSelected('passport')}
            selected={selected === 'passport'}
          />
          <ListItem
            leadingIcon={BookOpen}
            title={t('kit.list.sirb')}
            supporting={<NoBreakDates text={t('kit.list.sirbMeta')} />}
            trailing={<StatusChip kind="due" label={t('kit.status.dueIn', { count: 23 })} />}
            onSelect={() => setSelected('sirb')}
            selected={selected === 'sirb'}
          />
          <ListItem
            leadingIcon={FileText}
            title={t('kit.list.peme')}
            supporting={<NoBreakDates text={t('kit.list.pemeMeta')} />}
            trailing={<StatusChip kind="overdue" tone="solid" label={labels.overdue} />}
            onSelect={() => setSelected('peme')}
            selected={selected === 'peme'}
          />
          <ListItem leadingIcon={Radio} title={t('kit.list.gmdss')} supporting={t('kit.list.gmdssMeta')} trailing={<StatusChip kind="neutral" label={labels.neutral} />} />
          <ListItem leadingIcon={Anchor} title={t('kit.list.visa')} supporting={t('kit.list.visaMeta')} disabled trailing={<StatusChip kind="info" label={labels.info} />} />
        </ListGroup>
      </Specimen>
      <Specimen label={t('kit.states.plain')} stretch>
        <ListGroup variant="plain" label={t('kit.list.settingsLabel')}>
          <ListItem leadingIcon={HardDrive} title={t('kit.list.backup')} supporting={<NoBreakDates text={t('kit.list.backupMeta')} />} chevron onSelect={() => undefined} />
          <ListItem leadingIcon={Languages} title={t('kit.list.language')} trailing={<span className="text-body text-text-muted">{t('kit.list.languageMeta')}</span>} chevron onSelect={() => undefined} />
          <ListItem leadingIcon={Anchor} title={t('kit.readouts.countdownLabel')} trailing={<Numeral size="m" value="110" unit="d" />} />
        </ListGroup>
      </Specimen>
    </GallerySection>
  )
}

export function FieldsSection() {
  const { t } = useTranslation('dev')
  const [name, setName] = useState(t('kit.fields.shipNameValue'))
  const [callSign, setCallSign] = useState('')
  const [fullName, setFullName] = useState(t('kit.fields.fullNameValue'))
  const [speed, setSpeed] = useState(t('kit.fields.speedValue'))
  const [draft, setDraft] = useState(t('kit.fields.draftValue'))
  const [gyro, setGyro] = useState(t('kit.fields.gyroErrorValue'))
  return (
    <GallerySection id="fields" title={t('kit.sections.fields')}>
      <Specimen label={t('kit.states.hint')} stretch>
        <TextField label={t('kit.fields.shipName')} hint={t('kit.fields.shipNameHint')} value={name} onChange={(e) => setName(e.target.value)} />
      </Specimen>
      <Specimen label={`${t('kit.states.default')} / ${t('kit.states.required')}`} stretch>
        <TextField label={t('kit.fields.callSign')} placeholder={t('kit.fields.callSignPlaceholder')} required value={callSign} onChange={(e) => setCallSign(e.target.value)} />
      </Specimen>
      <Specimen label={`${t('kit.states.prefixSuffix')} / ${t('kit.states.error')}`} stretch>
        <TextField label={t('kit.fields.imo')} prefix={t('kit.fields.imoPrefix')} numeric inputMode="numeric" defaultValue={t('kit.fields.imoBad')} error={t('kit.fields.imoError')} />
      </Specimen>
      <Specimen label={`${t('kit.states.clearable')} / ${t('kit.states.autosave')}`} stretch>
        <TextField
          label={t('kit.fields.fullName')}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          onClear={() => setFullName('')}
          clearLabel={t('kit.actions.clearField')}
          autosave={<AutosaveIndicator status="saved" />}
        />
      </Specimen>
      <Specimen label={t('kit.states.disabled')} stretch>
        <TextField label={t('kit.fields.mmsi')} numeric value={t('kit.fields.mmsiValue')} disabled hint={t('kit.fields.disabledHint')} readOnly />
      </Specimen>
      <Specimen label={t('kit.states.numberFields')} stretch>
        <div className="grid gap-4 medium:grid-cols-3">
          <NumberField label={t('kit.fields.speed')} unit="kn" value={speed} onChange={(e) => setSpeed(e.target.value)} />
          <NumberField label={t('kit.fields.draft')} unit="m" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <NumberField label={t('kit.fields.gyroError')} unit="°" value={gyro} onChange={(e) => setGyro(e.target.value)} autosave={<AutosaveIndicator status="saving" />} />
        </div>
      </Specimen>
    </GallerySection>
  )
}
