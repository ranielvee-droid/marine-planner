import { useTranslation } from 'react-i18next'

import { Button, IconButton, Numeral, SectionHeader } from '@/design/components'
import { EllipsisVertical, ListChecks, Pencil, Plus, Save, Search, Trash2, Upload } from '@/design/icons'

import { GallerySection, Specimen } from '../Specimen'

export function TypographySection() {
  const { t } = useTranslation('dev')
  const rows: { role: string; node: React.ReactNode }[] = [
    { role: 'display', node: <p className="text-display font-strong">{t('kit.type.display')}</p> },
    { role: 'headline', node: <p className="text-headline font-strong">{t('kit.type.headline')}</p> },
    { role: 'title', node: <p className="text-title font-strong">{t('kit.type.title')}</p> },
    { role: 'bodyLg', node: <p className="text-body-lg">{t('kit.type.bodyLg')}</p> },
    { role: 'body', node: <p className="max-w-[68ch] text-body">{t('kit.type.body')}</p> },
    { role: 'label', node: <p className="text-label font-strong text-text-muted">{t('kit.type.label')}</p> },
    { role: 'caption', node: <p className="text-caption font-strong text-text-muted">{t('kit.type.caption')}</p> },
    { role: 'numeralM', node: <Numeral size="m" value="041.5" unit="°" /> },
    { role: 'numeralL', node: <Numeral size="l" value="06:42" /> },
    { role: 'numeralXl', node: <Numeral size="xl" value="1.2°" qualifier="HIGH" /> },
    {
      role: 'sectionHeader',
      node: (
        <SectionHeader
          as="h3"
          className="mt-0"
          title={t('kit.type.sectionTitle')}
          description={t('kit.type.sectionDescription')}
          action={<Button variant="ghost">{t('kit.actions.viewAll')}</Button>}
        />
      ),
    },
  ]
  return (
    <GallerySection id="typography" title={t('kit.sections.typography')} columns={1}>
      <div className="grid gap-4">
        {rows.map((row) => (
          <div key={row.role} className="grid gap-1 medium:grid-cols-[11rem_1fr] medium:items-baseline medium:gap-4">
            <span className="text-label text-text-muted">{t(`kit.type.roles.${row.role}`)}</span>
            <div className="min-w-0 text-text">{row.node}</div>
          </div>
        ))}
      </div>
    </GallerySection>
  )
}

export function ButtonsSection() {
  const { t } = useTranslation('dev')
  const variants = ['primary', 'secondary', 'tonal', 'ghost', 'danger'] as const
  return (
    <GallerySection id="buttons" title={t('kit.sections.buttons')}>
      <Specimen label={t('kit.states.variants')}>
        {variants.map((variant) => (
          <Button key={variant} variant={variant}>
            {t(`kit.variants.${variant}`)}
          </Button>
        ))}
      </Specimen>
      <Specimen label={t('kit.states.withIcon')}>
        <Button leadingIcon={Save}>{t('kit.actions.saveCertificate')}</Button>
        <Button variant="secondary" leadingIcon={Upload}>
          {t('kit.actions.writeBackup')}
        </Button>
        <Button variant="tonal" leadingIcon={Plus}>
          {t('kit.actions.addShip')}
        </Button>
        <Button variant="ghost" leadingIcon={ListChecks}>
          {t('kit.actions.viewWorking')}
        </Button>
        <Button variant="danger" leadingIcon={Trash2}>
          {t('kit.actions.deleteShip')}
        </Button>
      </Specimen>
      <Specimen label={t('kit.states.sizes')}>
        <Button size="md">{t('kit.states.sizeMd')}</Button>
        <Button size="lg" leadingIcon={Plus}>
          {t('kit.states.sizeLg')}
        </Button>
      </Specimen>
      <Specimen label={t('kit.states.loading')}>
        <Button loading leadingIcon={Upload}>
          {t('kit.actions.writeBackup')}
        </Button>
        <Button loading variant="secondary">
          {t('kit.actions.saveCertificate')}
        </Button>
        <Button loading variant="tonal">
          {t('kit.actions.addShip')}
        </Button>
      </Specimen>
      <Specimen label={t('kit.states.disabled')}>
        {variants.map((variant) => (
          <Button key={variant} variant={variant} disabled>
            {t(`kit.variants.${variant}`)}
          </Button>
        ))}
      </Specimen>
      <Specimen label={t('kit.states.fullWidth')} stretch>
        <Button size="lg" fullWidth leadingIcon={Save}>
          {t('kit.actions.saveCertificate')}
        </Button>
      </Specimen>
    </GallerySection>
  )
}

export function IconButtonsSection() {
  const { t } = useTranslation('dev')
  return (
    <GallerySection id="icon-buttons" title={t('kit.sections.iconButtons')}>
      <Specimen label={t('kit.states.variants')}>
        <IconButton icon={Search} label={t('kit.actions.search')} />
        <IconButton icon={Pencil} label={t('kit.actions.edit')} variant="tonal" />
        <IconButton icon={Plus} label={t('kit.actions.addItem')} variant="filled" />
        <IconButton icon={EllipsisVertical} label={t('kit.actions.more')} variant="outlined" />
      </Specimen>
      <Specimen label={`${t('kit.states.sizes')} / ${t('kit.states.selected')} / ${t('kit.states.disabled')}`}>
        <IconButton icon={Search} label={t('kit.actions.search')} size="lg" />
        <IconButton icon={ListChecks} label={t('kit.actions.filter')} pressed />
        <IconButton icon={Trash2} label={t('kit.actions.deleteShip')} disabled />
      </Specimen>
    </GallerySection>
  )
}
