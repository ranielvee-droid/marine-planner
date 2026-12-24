import { cn } from '../cn'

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
  ok: 'bg-status-ok-bg text-status-ok-fg border-transparent',
  due: 'bg-status-due-bg text-status-due-fg border-transparent',
  overdue: 'bg-status-overdue-bg text-status-overdue-fg border-transparent',
  info: 'bg-status-info-bg text-status-info-fg border-transparent',
  neutral: 'bg-surface-inset text-text-muted border-transparent',
}

export const statusSolid: Record<StatusTone, string> = {
  ok: 'bg-status-ok-solid text-status-ok-on-solid border-transparent',
  due: 'bg-status-due-solid text-status-due-on-solid border-transparent',
  overdue: 'bg-status-overdue-solid text-status-overdue-on-solid border-transparent',
  info: 'bg-status-info-solid text-status-info-on-solid border-transparent',
  neutral: 'bg-surface-inverse text-text-inverse border-transparent',
}

export const statusFg: Record<StatusTone, string> = {
  ok: 'text-status-ok-fg',
  due: 'text-status-due-fg',
  overdue: 'text-status-overdue-fg',
  info: 'text-status-info-fg',
  neutral: 'text-text-muted',
}

/**
 * Depth (DESIGN.md "Depth"): soft blue shadows straight down. Cards and buttons float a little, sheets a
 * lot; fields, tracks and flat content have none. Press never moves layout.
 */
export const softRaised = 'shadow-(--shadow-soft-raised-1)'
/** The DeX hover of a raised key or interactive card (Tailwind's hover is pointer-only). */
export const softHover = 'hover:shadow-(--shadow-soft-raised-2)'
/** A neutral or tonal button while held: the shadow drops at once (box-shadow never transitions). */
export const softPressed = 'active:shadow-(--shadow-soft-pressed)'
/** A filled button (primary, danger) while held. */
export const softPressedSolid = 'active:shadow-(--shadow-soft-pressed-solid)'
/** Sheets, dialogs, menus, the snackbar. */
export const softOverlay = 'shadow-(--shadow-soft-overlay)'

/**
 * Press scale for raised keys and pressable cards (craft rules A1, F1): spread these props on the element.
 * motion.css scales `[data-press="sink"]` to 0.97 while pressed (tablets only, `data-motion="rich"`) and
 * `[data-press="lift"]` (the FAB, dragged items) to 1.02. Pad and PIN keys never take it (A6).
 */
export const PRESS_SINK = { 'data-press': 'sink' } as const
export const PRESS_LIFT = { 'data-press': 'lift' } as const

/**
 * The 56 dp field box: a pale well (`surface-inset`) with a 1 dp `edge` (3.2:1). Focus and error draw a second
 * line inside the edge (an inset box-shadow), so the frame reads 2 dp without the content moving.
 */
export function fieldBoxClass(opts: { error?: boolean; disabled?: boolean }): string {
  return cn(
    'flex h-14 min-h-14 w-full items-center gap-2 rounded-field border px-4 transition-colors duration-(--duration-1) ease-out',
    opts.disabled
      ? 'border-border bg-disabled-bg text-disabled-fg'
      : opts.error
        ? 'border-status-overdue-border bg-surface-inset text-text shadow-[inset_0_0_0_1px_var(--color-status-overdue-border)]'
        : cn(
            'border-edge bg-surface-inset text-text',
            'focus-within:border-accent focus-within:shadow-[inset_0_0_0_1px_var(--color-accent)]',
          ),
    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring',
  )
}
