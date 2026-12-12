import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { cn } from '../cn'
import { fade, scaleIn, sheetUp, useMotionVariants } from '../motion'
import { focusableIn } from './focus'
import { IconButton } from './IconButton'
import { X } from '../icons'
import { useOverlayStore } from './overlayStore'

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
  /** Element to focus first; defaults to the first focusable control, else the panel. */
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
  const id = useId()
  const titleId = `${id}-title`
  const descId = `${id}-desc`
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  const scrimVariants = useMotionVariants(fade)
  const panelVariants = useMotionVariants(layout === 'bottom' ? sheetUp : scaleIn)
  const alert = role === 'alertdialog'
  const closeOnScrim = dismissOnScrim ?? !alert
  const withClose = showClose ?? !alert

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overlayId = id
    useOverlayStore.getState().push({ id: overlayId, close: () => onCloseRef.current() })
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    // Everything behind the modal leaves the tab order and the accessibility tree (aria-modal alone is
    // not honoured by every screen reader). Only siblings this modal made inert are restored.
    const host = panelRef.current?.closest('body > *') ?? null
    const madeInert: Element[] = []
    for (const sibling of Array.from(document.body.children)) {
      if (sibling === host || sibling.hasAttribute('inert') || sibling.tagName === 'SCRIPT') continue
      sibling.setAttribute('inert', '')
      madeInert.push(sibling)
    }
    const frame = requestAnimationFrame(() => {
      const panel = panelRef.current
      if (!panel) return
      const target = initialFocusRef?.current ?? focusableIn(panel)[0] ?? panel
      target.focus()
    })
    return () => {
      cancelAnimationFrame(frame)
      for (const sibling of madeInert) sibling.removeAttribute('inert')
      useOverlayStore.getState().remove(overlayId)
      document.body.style.overflow = overflow
      if (opener && opener.isConnected) opener.focus()
    }
  }, [open, id, initialFocusRef])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const panel = panelRef.current
    if (!panel) return
    // Move focus ourselves so the trap also holds when focus sits on a roving item (tabindex=-1)
    // or on the panel itself: the next/previous real tab stop in DOM order, wrapping at the ends.
    // stopPropagation: a sheet opened from a dialog is a React child of it, so the outer trap must not run too.
    event.preventDefault()
    event.stopPropagation()
    const items = focusableIn(panel)
    if (items.length === 0) {
      panel.focus()
      return
    }
    const active = document.activeElement
    const inside = active instanceof HTMLElement && active !== panel && panel.contains(active)
    const follows = (item: HTMLElement): boolean => Boolean(active && active.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING)
    let target: HTMLElement | undefined
    if (!inside) target = event.shiftKey ? items[items.length - 1] : items[0]
    else if (event.shiftKey) target = [...items].reverse().find((item) => item !== active && !follows(item)) ?? items[items.length - 1]
    else target = items.find((item) => item !== active && follows(item)) ?? items[0]
    target?.focus()
  }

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
              'relative flex max-h-[90dvh] w-full flex-col bg-surface-overlay text-text shadow-(--shadow-3) outline-none night:border night:border-border-strong',
              layout === 'bottom'
                ? 'rounded-t-sheet border-t border-border pb-safe'
                : 'max-w-140 rounded-sheet border border-border',
              className,
            )}
          >
            {layout === 'bottom' ? <div aria-hidden className="mx-auto mt-3 h-1 w-8 shrink-0 rounded-pill bg-border-strong" /> : null}
            <div className="flex items-start gap-2 px-6 pt-5">
              <div className="min-w-0 flex-1 py-2">
                <h2 id={titleId} className="text-title font-strong text-text">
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
