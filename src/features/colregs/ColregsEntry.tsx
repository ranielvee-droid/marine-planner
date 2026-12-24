import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { ListGroup, ListItem } from '@/design/components'
import { Sailboat } from '@/design/icons'

import { COLREGS_BASE } from './model'

/** The way in from the exam study screen. */
export function ColregsEntry({ className }: { className?: string }) {
  const { t } = useTranslation('colregs')
  const navigate = useNavigate()
  return (
    <ListGroup label={t('title')} className={className}>
      <ListItem leadingIcon={Sailboat} title={t('entry.title')} supporting={t('entry.body')} chevron onSelect={() => void navigate(COLREGS_BASE)} data-testid="study-colregs" />
    </ListGroup>
  )
}
