import { useTranslation } from 'react-i18next'

import { Badge, Button, Card, CardBody, CardDescription, CardFooter, CardHeader, CardTitle, StatusChip, StatusDot, type StatusKind } from '@/design/components'
import { Pencil } from '@/design/icons'

import { GallerySection, NoBreakDates, Specimen } from '../Specimen'
import { useStatusLabels } from './useStatusLabels'

const KINDS: readonly StatusKind[] = ['ok', 'due', 'overdue', 'info', 'neutral']

export function StatusSection() {
  const { t } = useTranslation('dev')
  const labels = useStatusLabels()
  return (
    <GallerySection id="status" title={t('kit.sections.status')}>
      <Specimen label={t('kit.states.tint')}>
        {KINDS.map((kind) => (
          <StatusChip key={kind} kind={kind} label={labels[kind]} />
        ))}
      </Specimen>
      <Specimen label={t('kit.states.solid')}>
        {KINDS.map((kind) => (
          <StatusChip key={kind} kind={kind} label={labels[kind]} tone="solid" />
        ))}
      </Specimen>
      <Specimen label={`${t('kit.states.small')} / ${t('kit.states.medium')} / ${t('kit.states.large')}`}>
        <StatusChip kind="due" size="sm" label={labels.due} />
        <StatusChip kind="due" size="md" label={labels.due} />
        <StatusChip kind="overdue" size="lg" tone="solid" label={t('kit.status.overdueCount', { count: 2 })} />
      </Specimen>
      <Specimen label={`${t('kit.states.statusDots')} / ${t('kit.states.badges')}`}>
        {KINDS.map((kind) => (
          <StatusDot key={kind} kind={kind} label={labels[kind]} showLabel={kind === 'overdue'} />
        ))}
        <Badge count={3} label={t('kit.status.overdueCount', { count: 3 })} />
        <Badge count={128} label={t('kit.status.overdueCount', { count: 128 })} />
        <Badge count={4} kind="neutral" label={t('kit.status.dueCount', { count: 4 })} />
      </Specimen>
    </GallerySection>
  )
}

export function CardsSection() {
  const { t } = useTranslation('dev')
  const labels = useStatusLabels()
  return (
    <GallerySection id="cards" title={t('kit.sections.cards')}>
      <Specimen label={t('kit.states.elevation1')} stretch>
        <Card>
          <CardHeader trailing={<StatusChip kind="due" label={labels.due} />}>
            <CardTitle>{t('kit.cards.cocTitle')}</CardTitle>
          </CardHeader>
          <CardBody><NoBreakDates text={t('kit.cards.cocBody')} /></CardBody>
          <CardFooter>
            <Button variant="ghost" leadingIcon={Pencil}>
              {t('kit.actions.edit')}
            </Button>
          </CardFooter>
        </Card>
      </Specimen>
      <Specimen label={t('kit.states.elevation0')} stretch>
        <Card elevation={0}>
          <CardHeader trailing={<StatusChip kind="overdue" tone="solid" label={labels.overdue} />}>
            <CardTitle>{t('kit.cards.jobTitle')}</CardTitle>
          </CardHeader>
          <CardDescription><NoBreakDates text={t('kit.cards.jobBody')} /></CardDescription>
        </Card>
      </Specimen>
      <Specimen label={t('kit.states.elevation2')} stretch>
        <Card elevation={2}>
          <CardHeader trailing={<StatusChip kind="ok" label={labels.ok} />}>
            <CardTitle>{t('kit.cards.contractTitle')}</CardTitle>
          </CardHeader>
          <CardDescription><NoBreakDates text={t('kit.cards.contractBody')} /></CardDescription>
        </Card>
      </Specimen>
      <Specimen label={`${t('kit.states.interactive')} / ${t('kit.states.selected')}`} stretch>
        <Card interactive onClick={() => undefined}>
          <CardTitle>{t('kit.cards.shipTitle')}</CardTitle>
          <CardDescription>{t('kit.cards.shipBody')}</CardDescription>
        </Card>
        <Card interactive selected onClick={() => undefined}>
          <CardTitle>{t('kit.cards.cocTitle')}</CardTitle>
          <CardDescription><NoBreakDates text={t('kit.cards.cocBody')} /></CardDescription>
        </Card>
      </Specimen>
    </GallerySection>
  )
}
