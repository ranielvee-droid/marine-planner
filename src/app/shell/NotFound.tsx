import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Button, EmptyState } from '@/design/components'
import { CircleHelp, House } from '@/design/icons'

export function NotFound() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <div className="flex min-h-full items-center justify-center px-4">
      <EmptyState
        icon={CircleHelp}
        title={t('shell:notFound.title')}
        body={t('shell:notFound.body')}
        action={
          <Button variant="tonal" leadingIcon={House} onClick={() => void navigate('/', { replace: true })}>
            {t('shell:notFound.home')}
          </Button>
        }
      />
    </div>
  )
}
