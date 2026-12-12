import { forwardRef } from 'react'

import { TextField, type TextFieldProps } from './TextField'

export interface NumberFieldProps extends Omit<TextFieldProps, 'type' | 'numeric' | 'suffix' | 'inputMode'> {
  /** Unit shown inside the box after the value ("kn", "m", "°"). */
  unit?: string
  /** decimal (default) allows a point; numeric is digits only. */
  mode?: 'decimal' | 'numeric'
}

/**
 * Figure entry: the value is kept as a string (no float surprises while typing), shown in the
 * numeral face with its unit. Parse at save time. Negative values (e.g. gyro error) are allowed in
 * decimal mode.
 */
export const NumberField = forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField({ unit, mode = 'decimal', ...rest }, ref) {
  return (
    <TextField
      ref={ref}
      type="text"
      inputMode={mode}
      autoComplete="off"
      spellCheck={false}
      pattern={mode === 'numeric' ? '[0-9]*' : '-?[0-9]*[.,]?[0-9]*'}
      numeric
      suffix={unit}
      {...rest}
    />
  )
})
