import { useTranslation } from 'react-i18next'

import { AutosaveIndicator, Button, DisclaimerBanner, InlineNotice, ProgressBar, ProgressSteps, Skeleton, SkeletonText, Spinner } from '@/design/components'
import { Upload } from '@/design/icons'

import { GallerySection, Specimen } from '../Specimen'

export function FeedbackSection() {
  const { t } = useTranslation('dev')
  return (
    <GallerySection id="feedback" title={t('kit.sections.feedback')}>
      <Specimen label={t('kit.states.notices')} stretch>
        <InlineNotice kind="info" title={t('kit.notices.infoTitle')}>
          {t('kit.notices.info')}
        </InlineNotice>
        <InlineNotice kind="success" title={t('kit.notices.successTitle')}>
          {t('kit.notices.success')}
        </InlineNotice>
        <InlineNotice
          kind="warning"
          title={t('kit.notices.warningTitle')}
          action={
            <Button variant="ghost" leadingIcon={Upload}>
              {t('kit.actions.writeBackup')}
            </Button>
          }
        >
          {t('kit.notices.warning')}
        </InlineNotice>
        <InlineNotice kind="error" title={t('kit.notices.errorTitle')}>
          {t('kit.notices.error')}
        </InlineNotice>
      </Specimen>
      <div className="flex flex-col gap-6">
        <Specimen label={t('kit.states.disclaimer')} stretch>
          <DisclaimerBanner />
        </Specimen>
        <Specimen label={t('kit.states.autosaveStates')}>
          <div className="flex flex-col items-start gap-3">
            <AutosaveIndicator status="saving" />
            <AutosaveIndicator status="saved" />
            <AutosaveIndicator status="error" onRetry={() => undefined} />
          </div>
        </Specimen>
        <Specimen label={t('kit.states.spinner')}>
          <Spinner label={t('kit.progress.busy')} />
        </Specimen>
      </div>
    </GallerySection>
  )
}

export function ProgressSection() {
  const { t } = useTranslation('dev')
  const steps = (['welcome', 'profile', 'ship', 'watch', 'finish'] as const).map((key) => t(`kit.progress.steps.${key}`))
  return (
    <GallerySection id="progress" title={t('kit.sections.progress')}>
      <Specimen label={`${t('kit.states.determinate')} / ${t('kit.states.statusMeter')} / ${t('kit.states.indeterminateBar')}`} stretch>
        <ProgressBar label={t('kit.progress.backupLabel')} value={68} valueText={t('kit.progress.backupValue')} />
        <ProgressBar label={t('kit.progress.checklistLabel')} value={17} max={25} tone="due" valueText={t('kit.progress.checklistValue')} />
        <ProgressBar label={t('kit.progress.workingLabel')} valueText={t('kit.progress.workingValue')} />
      </Specimen>
      <Specimen label={t('kit.states.skeleton')} stretch>
        <div className="flex items-center gap-3">
          <Skeleton width={40} height={40} />
          <div className="flex-1">
            <SkeletonText lines={2} />
          </div>
        </div>
        <Skeleton height={64} />
      </Specimen>
      <Specimen label={t('kit.states.stepsFull')} stretch>
        <ProgressSteps steps={steps} current={2} label={t('kit.progress.stepsLabel')} />
      </Specimen>
      <Specimen label={t('kit.states.stepsCompact')} stretch>
        <ProgressSteps steps={steps} current={1} variant="compact" label={t('kit.progress.stepsLabel')} />
      </Specimen>
    </GallerySection>
  )
}
