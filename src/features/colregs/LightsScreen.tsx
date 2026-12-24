import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import { PanelLayout } from '@/app/shell/PanelLayout'
import { usePanelCapacity } from '@/app/shell/panels'
import { ListGroup, ListItem, PageContainer } from '@/design/components'
import { VESSELS, VESSEL_TYPES, isVesselType, variantOf } from '@/domain/colregs/vessels'

import { LightsViewer } from './LightsViewer'
import { lightsPath } from './model'
import { LightGlyph } from './scene/LightGlyph'

/** Lights and shapes (`/study/colregs/lights`): every kind of vessel, and the viewer to walk round her by day or night. */
export default function LightsScreen() {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  const { vessel } = useParams()
  const [params] = useSearchParams()
  const phone = usePanelCapacity() === 1
  const chosen = isVesselType(vessel) ? vessel : null
  const open = chosen ?? (phone ? null : VESSEL_TYPES[0])
  // The place and the light of day stay as they are from one vessel to the next, so two can be compared.
  const [view, setView] = useState({ aspect: 30, lit: true, outline: true })
  const change = useCallback((next: Partial<typeof view>) => setView((v) => ({ ...v, ...next })), [])
  const variant = open ? variantOf(open, params.get('as')) : null

  const list = useMemo(
    () => (
      <PageContainer variant="dashboard" className="flex flex-col gap-4" data-testid="lights-list">
        <p className="max-w-[60ch] text-body text-text-muted">{t('lights.intro')}</p>
        <ListGroup inset={false} label={t('lights.title')}>
          {VESSEL_TYPES.map((type) => (
            <ListItem
              key={type}
              leading={<LightGlyph variant={VESSELS[type].variants[0]!} />}
              title={t(`vessel.${type}.name`)}
              supporting={t('lights.rule', { rule: VESSELS[type].rule })}
              chevron={phone}
              selected={!phone && open === type}
              onSelect={() => void navigate(lightsPath(type), { replace: !phone && vessel !== undefined })}
              data-testid={`lights-row-${type}`}
            />
          ))}
        </ListGroup>
      </PageContainer>
    ),
    [t, phone, open, navigate, vessel],
  )
  return (
    <PanelLayout
      list={list}
      detail={open && variant ? <LightsViewer type={open} variant={variant} view={view} onView={change} onVariant={(id) => void navigate(lightsPath(open, id), { replace: vessel !== undefined })} /> : undefined}
      compactPanel={chosen ? 'detail' : 'list'}
      detailKey={open}
      focusDetailOnChange
    />
  )
}
