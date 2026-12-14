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

/**
 * Soft surface (DESIGN.md Elevation; docs/design/soft-surface.md). One top-left light, two shadow layers
 * (key + ambient). Raised = pressable, inset = enter a value or a track, flat = content. Every soft token
 * resolves to the transparent "no shadow" in Night, so these fragments never add light there.
 * Edges are drawn with `border`, never `ring` (a ring is another shadow layer).
 */
export const softRaised = 'shadow-(--shadow-soft-raised-1)'
/** The DeX hover of a raised key or interactive card (Tailwind's hover is pointer-only). */
export const softHover = 'hover:shadow-(--shadow-soft-raised-2)'
/** A recessed well: fields, tracks, the Readout well, the empty scan slot. */
export const softInset = 'shadow-(--shadow-soft-inset)'
/** A neutral or tonal key while held: raised -> inset, an instant cut (box-shadow never transitions). */
export const softPressed = 'active:shadow-(--shadow-soft-pressed)'
/** A filled key (primary, danger) while held. */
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
 * The 56 dp field box, an inset well: `surface-inset` + soft inset shadow + a 1 dp `edge` (Day 4.67, Dark
 * 4.64, so the boundary holds when glare removes the shadow). Focus and error draw a second 1 dp line
 * inside the edge (an inset box-shadow that replaces the well shadow), so the frame reads 2 dp without
 * the content moving. Night keeps its 2 dp `border-strong` frame and no shadow.
 */
export function fieldBoxClass(opts: { error?: boolean; disabled?: boolean }): string {
  return cn(
    'flex h-14 min-h-14 w-full items-center gap-2 rounded-field border px-4 transition-colors duration-(--duration-1) ease-out night:border-2',
    opts.disabled
      ? 'border-border bg-disabled-bg text-disabled-fg'
      : opts.error
        ? 'border-status-overdue-border bg-surface-inset text-text shadow-[inset_0_0_0_1px_var(--color-status-overdue-border)] night:shadow-none'
        : cn(
            'border-edge bg-surface-inset text-text',
            softInset,
            'focus-within:border-accent focus-within:shadow-[inset_0_0_0_1px_var(--color-accent)] night:border-border-strong night:focus-within:border-accent night:focus-within:shadow-none',
          ),
    'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-ring',
  )
}
