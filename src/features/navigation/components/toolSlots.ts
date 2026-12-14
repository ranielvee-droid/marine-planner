import { createContext, useContext } from 'react'

/**
 * Where a tool's result may put the parts that live outside its card (ToolLayout provides them):
 * - `working`: the column the working steps move to on wide screens (≥ 1200 dp), open, beside or under the
 *   plot; null elsewhere (the working stays a disclosure inside the result);
 * - `strip`: the sticky one-line result strip at the foot of the page while the form and the result are
 *   stacked (< 840 dp); null when they sit side by side.
 */
export interface ToolSlots {
  working: HTMLElement | null
  strip: HTMLElement | null
}

export const ToolSlotsContext = createContext<ToolSlots>({ working: null, strip: null })

export function useToolSlots(): ToolSlots {
  return useContext(ToolSlotsContext)
}
