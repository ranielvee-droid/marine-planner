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
      data-press="lift"
      aria-label={label}
      title={label}
      onClick={() => {
        void haptics.tap()
        if (onClick) onClick()
        else window.dispatchEvent(new CustomEvent(QUICK_ADD_EVENT))
      }}
      className={cn(
        // The register's primary: a solid key at raised-2. Pressed, it lifts (craft rule A18: 1.02 on tablets,
        // motion.css data-press="lift") rather than sinking; phones get the fill change. Night: a 2 dp frame.
        'inline-flex size-14 cursor-pointer items-center justify-center rounded-fab border border-action-border bg-action-bg text-action-fg shadow-(--shadow-soft-raised-2) night:border-2',
        'transition-colors duration-(--duration-1) ease-out active:bg-action-pressed',
        // 16 above the phone bottom bar (64 content + the inset): DESIGN.md §8 "FAB 56, set 16 above the bar".
        placement === 'fab' && 'fixed right-[calc(var(--spacing)*4+var(--safe-right))] bottom-[calc(var(--spacing)*20+var(--safe-bottom))] z-40',
        className,
      )}
    >
      <Plus aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
    </button>
  )
}
