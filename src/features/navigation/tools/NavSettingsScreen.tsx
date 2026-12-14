import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, DisclaimerBanner, PageContainer } from '@/design/components'
import { ChevronDown, ChevronUp } from '@/design/icons'

import { ParsedField } from '../components/fields'
import { FieldRow, FormGroup } from '../components/inputs'
import { useNavSettings } from '../hooks'
import { parseIndexError, parseNumber } from '../parse'

/**
 * Navigation settings: the defaults every tool starts from (height of eye, index error, temperature and
 * pressure), each saved when the officer leaves the field. DUT1 is the hidden setting (owner decision 2):
 * behind "Show advanced settings", 0 by default (UT1 taken as UTC).
 */
export default function NavSettingsScreen() {
  const { t } = useTranslation('navigation')
  const { nav, remember } = useNavSettings()
  const [hoe, setHoe] = useState(nav.heightOfEyeM === null ? '' : String(nav.heightOfEyeM))
  const [ie, setIe] = useState(nav.indexErrorMin.toFixed(1))
  const [temp, setTemp] = useState(String(nav.temperatureC))
  const [pressure, setPressure] = useState(String(nav.pressureHPa))
  const [dut1, setDut1] = useState(nav.dut1Seconds.toFixed(1))
  const [advanced, setAdvanced] = useState(nav.dut1Seconds !== 0)

  return (
    <PageContainer variant="form" data-testid="nav-settings">
      <DisclaimerBanner data-testid="nav-disclaimer" className="mb-6" />
      <div className="flex flex-col gap-8">
        <FormGroup title={t('settings.sextantTitle')} description={t('settings.sextantDescription')}>
          <FieldRow>
            <ParsedField
              label={t('observation.hoe')}
              value={hoe}
              onChange={setHoe}
              parse={(text) => parseNumber(text, { min: 0, max: 100, unit: /\s*m$/i })}
              field="hoe"
              unit="m"
              onCommit={(heightOfEyeM) => remember({ heightOfEyeM })}
              testId="nav-settings-hoe"
            />
            <ParsedField
              label={t('observation.ie')}
              value={ie}
              onChange={setIe}
              parse={parseIndexError}
              field="ie"
              unit="′"
              hint={t('observation.ieHint')}
              format={(v) => v.toFixed(1)}
              onCommit={(indexErrorMin) => remember({ indexErrorMin })}
              inputMode="text"
              testId="nav-settings-ie"
            />
          </FieldRow>
          <FieldRow>
            <ParsedField
              label={t('observation.temp')}
              value={temp}
              onChange={setTemp}
              parse={(text) => parseNumber(text, { min: -60, max: 60, unit: /\s*°?\s*c$/i })}
              field="temp"
              unit="°C"
              onCommit={(temperatureC) => remember({ temperatureC })}
            />
            <ParsedField
              label={t('observation.pressure')}
              value={pressure}
              onChange={setPressure}
              parse={(text) => parseNumber(text, { min: 800, max: 1100, unit: /\s*(hpa|mb|mbar)$/i })}
              field="pressure"
              unit="hPa"
              onCommit={(pressureHPa) => remember({ pressureHPa })}
            />
          </FieldRow>
          <p className="text-label text-text-muted">{t('settings.savedNote')}</p>
        </FormGroup>

        <FormGroup title={t('settings.advancedTitle')}>
          <Button variant="ghost" trailingIcon={advanced ? ChevronUp : ChevronDown} aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)} className="self-start" data-testid="nav-settings-advanced">
            {advanced ? t('settings.hideAdvanced') : t('settings.showAdvanced')}
          </Button>
          {advanced ? (
            <ParsedField
              label={t('settings.dut1')}
              value={dut1}
              onChange={setDut1}
              parse={(text) => parseNumber(text, { min: -0.9, max: 0.9, unit: /\s*s$/i })}
              field="dut1"
              unit="s"
              hint={t('settings.dut1Hint')}
              format={(v) => v.toFixed(1)}
              onCommit={(dut1Seconds) => remember({ dut1Seconds })}
              inputMode="text"
              testId="nav-settings-dut1"
            />
          ) : null}
        </FormGroup>
      </div>
    </PageContainer>
  )
}
