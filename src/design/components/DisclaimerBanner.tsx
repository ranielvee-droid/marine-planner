import type { HTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'

import { InlineNotice } from './InlineNotice'

/**
 * The fixed cross-check sentence every navigation tool carries (common: disclaimer.crossCheck; the
 * wording is an owner requirement, never edited here). A compact info InlineNotice, so it shares the
 * notice frame; the sentence is safety copy, set in `text` (>= 7:1), not muted. A static note, so it
 * is `role="note"`, not a live region.
 */
export function DisclaimerBanner({ className, ...rest }: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'title'>) {
  const { t } = useTranslation('common')
  return (
    <InlineNotice kind="info" compact role="note" data-disclaimer="" className={className} {...rest}>
      {t('disclaimer.crossCheck')}
    </InlineNotice>
  )
}
