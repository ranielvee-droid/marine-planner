/** Snackbar offset above the phone bottom bar: 68 dp bar + 26 dp centre button + 8 dp gap (the viewport adds the inset). */
export const TOAST_OFFSET_ABOVE_NAV = '102px'
export const TOAST_OFFSET_DEFAULT = '16px'
/** With the phone Quick add button on screen: 68 bar + 32 gap + 56 button + 12 gap. */
export const TOAST_OFFSET_ABOVE_FAB = '168px'

/** `bar`: the phone bottom bar is on screen (a root tab, not a sub-screen). */
export function toastOffsetFor(bar: boolean, fab: boolean): string {
  if (!bar) return TOAST_OFFSET_DEFAULT
  return fab ? TOAST_OFFSET_ABOVE_FAB : TOAST_OFFSET_ABOVE_NAV
}
