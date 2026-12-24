import { useTranslation } from 'react-i18next'

import { haptics } from '@/data/platform/haptics'
import { cn } from '@/design/cn'
import { ICON_SIZES, ICON_STROKE, Plus } from '@/design/icons'

/** Window event the FAB raises; the quick-add sheet (a later phase) listens for it. */
export const QUICK_ADD_EVENT = 'sa:quick-add'

export interface QuickAddButtonProps {
  /** fab: phone, bottom-right above the bar. rail: docked under the app mark in the sidebar. */
  placement: 'fab' | 'rail'
  onClick?: () => void
  className?: string
}

/** Quick add: a 56 dp round blue button with Plus, named "Quick add"; shown when a route handle sets `fab: true`. */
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
        // Pressed, it lifts (craft rule A18: 1.02 on tablets, motion.css data-press="lift") rather than sinking.
        'surface-accent inline-flex size-14 cursor-pointer items-center justify-center rounded-fab shadow-(--shadow-accent) active:bg-(image:--gradient-accent-pressed)',
        // Clear of the phone bottom bar (68 + the inset) and its raised centre button.
        placement === 'fab' && 'fixed right-[calc(var(--spacing)*4+var(--safe-right))] bottom-[calc(var(--spacing)*25+var(--safe-bottom))] z-40',
        className,
      )}
    >
      <Plus aria-hidden size={ICON_SIZES.lg} strokeWidth={ICON_STROKE} />
    </button>
  )
}
