import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Card, CardDescription, CardHeader, CardTitle } from '@/design/components'
import { Download } from '@/design/icons'

export interface ExportsCardProps {
  className?: string
}

/**
 * The Me hub's Exports card: one interactive card (the open grammar, like the other hub cards) that
 * opens `/me/exports`. Reads nothing, loads no PDF code.
 */
export function ExportsCard({ className }: ExportsCardProps) {
  const { t } = useTranslation('exports')
  const navigate = useNavigate()
  return (
    <Card
      interactive
      onClick={() => void navigate('/me/exports')}
      aria-labelledby="me-hub-exports-title"
      aria-describedby="me-hub-exports-body"
      className={className}
      data-testid="me-exports"
    >
      <CardHeader icon={Download} iconTone="azure">
        <CardTitle id="me-hub-exports-title" as="h2">
          {t('hubCard.title')}
        </CardTitle>
        <CardDescription id="me-hub-exports-body">{t('hubCard.supporting')}</CardDescription>
      </CardHeader>
    </Card>
  )
}
