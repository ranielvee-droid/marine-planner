import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button, EmptyState } from '@/design/components'
import { House, type LucideIcon } from '@/design/icons'

export interface FeaturePlaceholderProps {
  icon: LucideIcon
  /** i18n key of the area's name, e.g. 'shell:titles.ship'. */
  areaKey: string
  /** Offer "Go to Home" (off on Home itself). */
  showHome?: boolean
}

/**
 * Designed stand-in for a feature area that another module is still building. Feature modules
 * replace their placeholder routes.tsx; nothing else depends on this component.
 */
export function FeaturePlaceholder({ icon, areaKey, showHome = true }: FeaturePlaceholderProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <div className="flex min-h-full items-center justify-center px-4 medium:px-6">
      <EmptyState
        data-testid="feature-placeholder"
        icon={icon}
        title={t('shell:placeholder.title')}
        body={t('shell:placeholder.body', { area: t(areaKey) })}
        action={
          showHome ? (
            <Button variant="tonal" leadingIcon={House} onClick={() => void navigate('/')}>
              {t('shell:placeholder.goHome')}
            </Button>
          ) : undefined
        }
      />
    </div>
  )
}
