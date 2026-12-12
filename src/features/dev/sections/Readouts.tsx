import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Divider, EmptyState, IconButton, KeyValue, Numeral, PinDots, PinKeypad, StatusChip } from '@/design/components'
import { FileText, Fingerprint, ListChecks, Plus } from '@/design/icons'

import { GallerySection, Specimen } from '../Specimen'

export function ReadoutsSection() {
  const { t } = useTranslation('dev')
  const keys = ['name', 'imo', 'callSign', 'flag', 'type', 'mmsi', 'grt'] as const
  const numeric = new Set(['imo', 'mmsi', 'grt', 'callSign'])
  return (
    <GallerySection id="readouts" title={t('kit.sections.readouts')}>
      <Specimen label={t('kit.states.numerals')} stretch>
        <div className="flex min-h-24 flex-col">
          <span className="text-label font-strong text-text-muted">{t('kit.readouts.gyroLabel')}</span>
          <Numeral size="xl" value={t('kit.readouts.gyroValue')} unit={t('kit.readouts.gyroUnit')} qualifier={t('kit.readouts.gyroQualifier')} maxChars={6} />
          <Divider className="my-2" />
          <div className="flex flex-wrap items-center gap-3">
            <StatusChip kind="due" label={t('kit.status.dueIn', { count: 12 })} />
            <span className="text-caption font-strong text-text-muted">{t('kit.readouts.working')}</span>
          </div>
          <div className="-ml-3 pt-2">
            <Button variant="ghost" leadingIcon={ListChecks}>
              {t('kit.actions.viewWorking')}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <div className="flex flex-col">
            <span className="text-label font-strong text-text-muted">{t('kit.readouts.countdownLabel')}</span>
            <Numeral size="l" value={t('kit.readouts.countdownValue')} unit={t('kit.readouts.countdownUnit')} />
          </div>
          <div className="flex flex-col">
            <span className="text-label font-strong text-text-muted">{t('kit.readouts.headingLabel')}</span>
            <Numeral size="m" value={t('kit.readouts.headingValue')} unit={t('kit.readouts.headingUnit')} />
          </div>
          <div className="flex flex-col">
            <span className="text-label font-strong text-text-muted">{t('kit.readouts.positionLabel')}</span>
            <Numeral value={t('kit.readouts.positionValue')} />
          </div>
        </div>
      </Specimen>
      <Specimen label={t('kit.states.particulars')} stretch>
        <KeyValue
          emptyText={t('kit.readouts.notSet')}
          rows={[
            ...keys.map((key) => ({ id: key, label: t(`kit.readouts.particulars.${key}`), value: t(`kit.readouts.values.${key}`), numeric: numeric.has(key) })),
            { id: 'built', label: t('kit.readouts.particulars.built'), value: '' },
          ]}
        />
      </Specimen>
    </GallerySection>
  )
}

export function EmptyAndPinSection() {
  const { t } = useTranslation('dev')
  const [pin, setPin] = useState('12')
  const max = 6
  return (
    <>
      <GallerySection id="empty" title={t('kit.sections.empty')} columns={1}>
        <EmptyState
          icon={FileText}
          title={t('kit.empty.title')}
          body={t('kit.empty.body')}
          action={
            <Button variant="tonal" leadingIcon={Plus}>
              {t('kit.empty.action')}
            </Button>
          }
        />
      </GallerySection>
      <GallerySection id="pin" title={t('kit.sections.pin')}>
        <Specimen label={t('kit.states.default')} stretch>
          <div className="flex flex-col items-center gap-6">
            <PinDots length={pin.length} max={max} label={t('kit.pin.dots', { count: pin.length, max })} />
            <PinKeypad
              label={t('kit.pin.label')}
              backspaceLabel={t('kit.pin.backspace')}
              onDigit={(digit) => setPin((value) => (value.length < max ? value + digit : value))}
              onBackspace={() => setPin((value) => value.slice(0, -1))}
              biometric={<IconButton icon={Fingerprint} label={t('kit.actions.useFingerprint')} size="lg" variant="tonal" />}
            />
          </div>
        </Specimen>
        <Specimen label={`${t('kit.states.error')} / ${t('kit.states.disabled')}`} stretch>
          <div className="flex flex-col items-center gap-6">
            <PinDots length={4} max={max} error label={t('kit.pin.dotsError')} />
            <p role="alert" className="text-label font-strong text-status-overdue-fg">
              {t('kit.pin.dotsError')}
            </p>
            <PinKeypad label={t('kit.pin.label')} backspaceLabel={t('kit.pin.backspace')} onDigit={() => undefined} onBackspace={() => undefined} disabled />
          </div>
        </Specimen>
      </GallerySection>
    </>
  )
}
