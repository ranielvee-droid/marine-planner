import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'
import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE, Plus } from '@/design/icons'

/** Window event the FAB raises; the quick-add sheet (a later phase) listens for it. */
export const QUICK_ADD_EVENT = 'sa:quick-add'

export interface QuickAddButtonProps {
  /** fab: phone, bottom-right above the bar. rail: docked at the top of the navigation rail. */
  placement: 'fab' | 'rail'
  onClick?: () => void
  className?: string
}

/**
 * Quick add (DESIGN.md FAB): 56, radius 16, action tokens + Plus 28, aria-label "Quick add".
 * Hidden in Phase 1 unless a route handle sets `fab: true`.
 */
export function QuickAddButton({ placement, onClick, className }: QuickAddButtonProps) {
  const { t } = useTranslation()
  const label = t('shell:nav.quickAdd')
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        void haptics.tap()
        if (onClick) onClick()
        else window.dispatchEvent(new CustomEvent(QUICK_ADD_EVENT))
      }}
      className={cn(
        'inline-flex size-14 cursor-pointer items-center justify-center rounded-fab border-2 border-action-border bg-action-bg text-action-fg shadow-(--shadow-2)',
        'transition-colors duration-(--duration-1) ease-out active:bg-action-pressed',
        placement === 'fab' && 'fixed right-4 bottom-[calc(96px+env(safe-area-inset-bottom,0px))] z-40',
        className,
      )}
    >
      <Plus aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
    </button>
  )
}
