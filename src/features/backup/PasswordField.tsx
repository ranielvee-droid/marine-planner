import { forwardRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { IconButton, TextField, type TextFieldProps } from '@/design/components'
import { Eye, EyeOff } from '@/design/icons'

export interface PasswordFieldProps extends Omit<TextFieldProps, 'type' | 'suffix' | 'label'> {
  label: ReactNode
}

/** Password input with a 48 dp show / hide button. Never autocompleted or spell-checked. */
export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(function PasswordField({ label, ...rest }, ref) {
  const { t } = useTranslation('backup')
  const [visible, setVisible] = useState(false)
  return (
    <TextField
      ref={ref}
      label={label}
      type={visible ? 'text' : 'password'}
      autoComplete="new-password"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      suffix={
        <IconButton
          icon={visible ? EyeOff : Eye}
          label={visible ? t('now.hide') : t('now.show')}
          onClick={() => setVisible((v) => !v)}
          className="-mr-3"
        />
      }
      {...rest}
    />
  )
})
