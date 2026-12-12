import { create } from 'zustand'

/**
 * Open overlays (dialogs, sheets), newest last. The shell's Android Back handler calls
 * `closeTopOverlay()` first and only navigates when it returns false (DESIGN.md §9 predictive back).
 */
interface OverlayEntry {
  id: string
  close: () => void
}

interface OverlayState {
  stack: OverlayEntry[]
  push: (entry: OverlayEntry) => void
  remove: (id: string) => void
}

export const useOverlayStore = create<OverlayState>((set) => ({
  stack: [],
  push: (entry) => set((state) => ({ stack: [...state.stack.filter((item) => item.id !== entry.id), entry] })),
  remove: (id) => set((state) => ({ stack: state.stack.filter((item) => item.id !== id) })),
}))

/** Closes the newest open dialog or sheet. Returns true when something was closed. */
export function closeTopOverlay(): boolean {
  const top = useOverlayStore.getState().stack.at(-1)
  if (!top) return false
  top.close()
  return true
}

export function hasOpenOverlay(): boolean {
  return useOverlayStore.getState().stack.length > 0
}
