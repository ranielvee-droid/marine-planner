import { AnimatePresence, motion } from 'motion/react'
import { useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { fade, morphIn, scaleIn, sheetUp, useMotionVariants } from '../motion'
import { useRichMotion } from '../motionTier'
import { IconButton } from './IconButton'
import { X } from '../icons'
import { useModalBehavior } from './useModalBehavior'

export interface ModalBaseProps {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  /** Footer actions; the primary action goes last (right / bottom). */
  actions?: ReactNode
  /** alertdialog for decisions that must interrupt (delete, discard). */
  role?: 'dialog' | 'alertdialog'
  /**
   * Element to focus first. Default: the title when the header has the X close (the screen reader reads
   * the title, no field pops the keyboard, and the close button does not open with a focus ring around
   * it); for an alertdialog, the first control (Cancel goes first, so the safe action has focus).
   */
  initialFocusRef?: RefObject<HTMLElement | null>
  /** Close on scrim tap (default true; false for alertdialog by default). */
  dismissOnScrim?: boolean
  /** Show the X close button in the header (default true for dialog, false for alertdialog). */
  showClose?: boolean
  className?: string
}

interface ModalProps extends ModalBaseProps {
  layout: 'center' | 'bottom'
}

/**
 * Shared modal machinery for Dialog and Sheet: portal, scrim, focus moves in, Tab is trapped,
 * Escape closes, focus returns to the opener, body scroll is locked, Back closes it first.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  actions,
  role = 'dialog',
  initialFocusRef,
  dismissOnScrim,
  showClose,
  className,
  layout,
}: ModalProps) {
  const { t } = useTranslation('common')
  const panelRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const titleId = `${id}-title`
  const descId = `${id}-desc`
  const scrimVariants = useMotionVariants(fade)
  // Rich tier (tablets): a centred sheet, dialog or select grows out of the control that opened it.
  const morph = useRichMotion() && layout === 'center'
  const panelVariants = useMotionVariants(layout === 'bottom' ? sheetUp : morph ? morphIn : scaleIn)
  const alert = role === 'alertdialog'
  const closeOnScrim = dismissOnScrim ?? !alert
  const withClose = showClose ?? !alert
  const onKeyDown = useModalBehavior({ open, onClose, panelRef, initialFocusRef: initialFocusRef ?? (withClose ? titleRef : undefined) })

  // Morph origin: the opener still has focus here (useModalBehavior moves it in on the next frame).
  // transform-origin is set to the opener's centre in the panel's own (unscaled) box, so the entrance
  // scale reads as the panel growing out of the trigger and the exit as returning to it.
  useLayoutEffect(() => {
    if (!open || !morph) return
    const panel = panelRef.current
    const opener = document.activeElement
    if (!panel || !(opener instanceof HTMLElement) || opener === document.body || panel.contains(opener)) return
    const trigger = opener.getBoundingClientRect()
    if (trigger.width === 0 && trigger.height === 0) return
    const box = panel.getBoundingClientRect() // scaled about its centre, so the centre is exact
    const left = box.left + box.width / 2 - panel.offsetWidth / 2
    const top = box.top + box.height / 2 - panel.offsetHeight / 2
    panel.style.transformOrigin = `${Math.round(trigger.left + trigger.width / 2 - left)}px ${Math.round(trigger.top + trigger.height / 2 - top)}px`
  }, [open, morph])

  if (typeof document === 'undefined') return null
  return createPortal(
    <AnimatePresence>
      {open ? (
        <div
          key="modal"
          className={cn('fixed inset-0 z-50 flex', layout === 'bottom' ? 'items-end justify-center' : 'items-center justify-center p-4 medium:p-6')}
        >
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-scrim"
            variants={scrimVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={closeOnScrim ? onClose : undefined}
          />
          <motion.div
            ref={panelRef}
            role={role}
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            variants={panelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={cn(
              // Overlays float above the panel: surface-overlay + the overlay shadow (its key falls straight
              // down). Night: no shadow, a 1 dp border-strong edge.
              'relative flex max-h-[90dvh] w-full flex-col bg-surface-overlay text-text shadow-(--shadow-soft-overlay) outline-none night:border night:border-border-strong',
              layout === 'bottom'
                ? 'rounded-t-sheet border-t border-border pb-safe'
                : 'max-w-140 rounded-sheet border border-border',
              className,
            )}
          >
            {layout === 'bottom' ? <div aria-hidden className="mx-auto mt-3 h-1 w-8 shrink-0 rounded-pill bg-border-strong" /> : null}
            <div className="flex items-start gap-2 px-6 pt-5">
              <div className="min-w-0 flex-1 py-2">
                {/* Programmatic focus target on open (tabIndex -1: not a tab stop, no ring). */}
                <h2 id={titleId} ref={titleRef} tabIndex={-1} className="text-title font-strong text-balance text-text outline-none">
                  {title}
                </h2>
                {description ? (
                  <p id={descId} className="mt-1 text-body text-text-muted">
                    {description}
                  </p>
                ) : null}
              </div>
              {withClose ? <IconButton icon={X} label={t('actions.close')} onClick={onClose} className="-mr-3 shrink-0" /> : null}
            </div>
            {children ? <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-3 pb-2">{children}</div> : null}
            {actions ? <div className="flex flex-wrap items-center justify-end gap-2 px-6 pt-3 pb-6">{actions}</div> : <div className="h-4" />}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
