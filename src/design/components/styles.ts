/**
 * Shared class fragments for the state grammar (DESIGN.md §7). Tokens only.
 * Focus rings come from the base `:focus-visible` rule in tokens.css (2 dp focus-ring, offset 2).
 */

/** Colour transitions at --duration-1 with ease-out. Bounds never move on press. */
export const transition = 'transition-colors duration-(--duration-1) ease-out'

/** Pressed/hover fills for neutral containers (rows, cards, icon buttons, keys). */
export const neutralPress = 'hover:bg-state-hover active:bg-state-pressed'

/** Disabled per the grammar: never opacity; disabled-fg on disabled-bg with a 1 dp border outline. */
export const disabledLook = 'bg-disabled-bg text-disabled-fg border-border cursor-not-allowed'

/** Status kinds shared by chips, dots, notices. */
export type StatusTone = 'ok' | 'due' | 'overdue' | 'info' | 'neutral'

export const statusTint: Record<StatusTone, string> = {
  ok: 'bg-status-ok-bg text-status-ok-fg border-status-ok-border',
  due: 'bg-status-due-bg text-status-due-fg border-status-due-border night:border-2',
  // Night rule 6: overdue is always the solid placard in Night.
  overdue:
    'bg-status-overdue-bg text-status-overdue-fg border-status-overdue-border night:bg-status-overdue-solid night:text-status-overdue-on-solid',
  info: 'bg-status-info-bg text-status-info-fg border-status-info-border',
  neutral: 'bg-surface-raised text-text-muted border-border-strong',
}

export const statusSolid: Record<StatusTone, string> = {
  ok: 'bg-status-ok-solid text-status-ok-on-solid border-status-ok-border',
  due: 'bg-status-due-solid text-status-due-on-solid border-status-due-border night:border-2',
  overdue: 'bg-status-overdue-solid text-status-overdue-on-solid border-status-overdue-border',
  info: 'bg-status-info-solid text-status-info-on-solid border-status-info-border',
  neutral: 'bg-surface-inverse text-text-inverse border-border-strong',
}

export const statusFg: Record<StatusTone, string> = {
  ok: 'text-status-ok-fg',
  due: 'text-status-due-fg',
  overdue: 'text-status-overdue-fg',
  info: 'text-status-info-fg',
  neutral: 'text-text-muted',
}
