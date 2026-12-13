import { useEffect, useState } from 'react'

/**
 * DESIGN.md §8 (IME): "On phone the bottom bar hides while the keyboard is open." With
 * `interactive-widget=resizes-content` the layout viewport shrinks when the IME opens, so the
 * keyboard counts as open when a text field has focus AND the window is at least
 * `KEYBOARD_MIN_PX` shorter than its tallest height at the current width (rotation resets it).
 * A hardware keyboard or DeX (no shrink) keeps the bar. Fields with `inputmode="none"` use the
 * in-app pad, which never opens the IME.
 */
export const KEYBOARD_MIN_PX = 120

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'])

export function opensSoftKeyboard(element: Element | null): boolean {
  if (!element || !(element instanceof HTMLElement)) return false
  if (element.getAttribute('inputmode') === 'none') return false
  if (element instanceof HTMLTextAreaElement) return !element.readOnly && !element.disabled
  if (element instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(element.type) && !element.readOnly && !element.disabled
  return element.isContentEditable === true
}

export function isKeyboardOpen(focusedEditable: boolean, tallest: number, current: number, minPx: number = KEYBOARD_MIN_PX): boolean {
  return focusedEditable && tallest - current >= minPx
}

export function useSoftKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined') return
    let width = window.innerWidth
    let tallest = window.innerHeight
    let pending: ReturnType<typeof setTimeout> | null = null
    const update = (): void => {
      if (window.innerWidth !== width) {
        width = window.innerWidth
        tallest = window.innerHeight
      }
      tallest = Math.max(tallest, window.innerHeight)
      setOpen(isKeyboardOpen(opensSoftKeyboard(document.activeElement), tallest, window.innerHeight))
    }
    // focusout fires before the next element takes focus: look once the move has settled.
    const deferred = (): void => {
      if (pending) clearTimeout(pending)
      pending = setTimeout(update, 0)
    }
    window.addEventListener('resize', update)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', deferred)
    return () => {
      if (pending) clearTimeout(pending)
      window.removeEventListener('resize', update)
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', deferred)
    }
  }, [])
  return open
}
