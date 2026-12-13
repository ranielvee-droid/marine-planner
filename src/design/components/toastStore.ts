import { create } from 'zustand'

export type ToastKind = 'info' | 'success' | 'error'

export interface ToastAction {
  label: string
  onAction: () => void
}

export interface Toast {
  id: string
  message: string
  kind: ToastKind
  action?: ToastAction
  /**
   * ms before auto-dismiss; `null` = stays until dismissed. Errors and toasts with an action never
   * auto-dismiss (craft rules B9: the action must stay reachable).
   */
  duration: number | null
}

export interface ToastInput {
  message: string
  kind?: ToastKind
  action?: ToastAction
  duration?: number | null
}

/** Confirmations auto-dismiss after 5 s (DESIGN.md snackbar). */
export const TOAST_DURATION_MS = 5000

interface ToastState {
  /** Queue; only the first is shown (one at a time). */
  toasts: Toast[]
  show: (input: ToastInput) => string
  dismiss: (id: string) => void
  clear: () => void
}

let counter = 0

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  show: ({ message, kind = 'info', action, duration }) => {
    counter += 1
    const id = `toast-${counter}`
    // Errors and toasts with an action stay until dismissed (craft rules B9), whatever was asked.
    const resolved = kind === 'error' || action ? null : duration !== undefined ? duration : TOAST_DURATION_MS
    set((state) => ({ toasts: [...state.toasts, { id, message, kind, action, duration: resolved }] }))
    return id
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
  clear: () => set({ toasts: [] }),
}))

/** Imperative helper for non-React code: `toast({ message: t('backup.written'), kind: 'success' })`. */
export function toast(input: ToastInput): string {
  return useToastStore.getState().show(input)
}
