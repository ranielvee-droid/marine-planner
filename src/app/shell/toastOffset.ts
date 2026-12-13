/** Snackbar offset above the phone bottom bar: 64 dp bar content + 16 dp gap (the viewport adds the inset). */
export const TOAST_OFFSET_ABOVE_NAV = '80px'
export const TOAST_OFFSET_DEFAULT = '16px'
/** With the phone Quick add FAB on screen: 64 bar + 16 gap + 56 FAB + 16 gap ("16 above the bottom bar or FAB"). */
export const TOAST_OFFSET_ABOVE_FAB = '152px'

export function toastOffsetFor(inShell: boolean, compact: boolean, fab: boolean): string {
  if (!inShell || !compact) return TOAST_OFFSET_DEFAULT
  return fab ? TOAST_OFFSET_ABOVE_FAB : TOAST_OFFSET_ABOVE_NAV
}
