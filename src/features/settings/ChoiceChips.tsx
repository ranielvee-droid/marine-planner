import { PillGroup } from '@/design/components'

export interface ChoiceChip {
  value: string
  label: string
  /** Set the label in the numeral face (offsets, counts). */
  numeric?: boolean
}

interface BaseProps {
  options: readonly ChoiceChip[]
  /** Accessible name of the group. */
  label: string
  labelledBy?: string
  className?: string
  testId?: string
}

export interface SingleChoiceChipsProps extends BaseProps {
  multiple?: false
  value: string
  onChange: (value: string) => void
}

export interface MultiChoiceChipsProps extends BaseProps {
  multiple: true
  value: readonly string[]
  onChange: (value: string[]) => void
}

export type ChoiceChipsProps = SingleChoiceChipsProps | MultiChoiceChipsProps

/**
 * Settings' wrapping chip rows, on the kit's PillGroup (DESIGN.md "Tab / pill filters"): 40 dp pills
 * with a 48 dp target, 8 apart, one tab stop. Single choice = radiogroup; multiple = toggle buttons.
 */
export function ChoiceChips(props: ChoiceChipsProps) {
  return <PillGroup {...props} />
}
