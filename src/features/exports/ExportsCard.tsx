import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { ListGroup, ListItem } from '@/design/components'
import { FileText } from '@/design/icons'

export interface ExportsCardProps {
  className?: string
}

/** Compact entry for the Me hub: one row that opens `/me/exports`. Reads nothing, loads no PDF code. */
export function ExportsCard({ className }: ExportsCardProps) {
  const { t } = useTranslation('exports')
  const navigate = useNavigate()
  return (
    <ListGroup label={t('hubCard.title')} className={className}>
      <ListItem
        leadingIcon={FileText}
        title={t('hubCard.title')}
        supporting={t('hubCard.supporting')}
        chevron
        onSelect={() => void navigate('/me/exports')}
        data-testid="me-exports"
      />
    </ListGroup>
  )
}
