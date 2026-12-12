import type { HTMLAttributes } from 'react'

import { cn } from '../cn'

export interface DividerProps extends HTMLAttributes<HTMLHRElement> {
  /** Inset from the leading edge (list rows with icons use 'list' = 68 dp). */
  inset?: 'none' | 'list'
  orientation?: 'horizontal' | 'vertical'
}

/** 1 dp `divider` hairline. */
export function Divider({ inset = 'none', orientation = 'horizontal', className, ...rest }: DividerProps) {
  if (orientation === 'vertical') {
    return <hr aria-orientation="vertical" className={cn('m-0 h-auto w-px self-stretch border-0 bg-divider', className)} {...rest} />
  }
  return <hr className={cn('m-0 h-px border-0 bg-divider', inset === 'list' && 'ml-17', className)} {...rest} />
}
