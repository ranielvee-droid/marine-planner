import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { ListGroup, ListItem } from '@/design/components'
import { BedDouble } from '@/design/icons'

import { useNowLine } from './format'
import { REST_BASE } from './model'
import { NowStatus } from './parts'
import { useRestNow } from './useRestNow'

/** The Planner's way into Rest hours: one row that already gives the answer. */
export function RestLink() {
  const { t } = useTranslation('rest')
  const navigate = useNavigate()
  const { view } = useRestNow()
  const line = useNowLine()
  return (
    <ListGroup variant="rows" label={t('title')}>
      <ListItem
        data-testid="planner-rest"
        leadingIcon={BedDouble}
        iconTone="azure"
        title={t('title')}
        supporting={view ? line(view) : ' '}
        trailing={view && view.state !== 'ok' ? <NowStatus state={view.state} size="sm" /> : undefined}
        chevron
        onSelect={() => void navigate(REST_BASE)}
      />
    </ListGroup>
  )
}
