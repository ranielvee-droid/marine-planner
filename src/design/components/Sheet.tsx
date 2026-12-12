import { useWindowClass } from '@/lib/layout'

import { Modal, type ModalBaseProps } from './Modal'

export interface SheetProps extends ModalBaseProps {
  /** Force a layout; by default bottom sheet on compact, centred dialog from medium up. */
  layout?: 'auto' | 'bottom' | 'center'
}

/** Bottom sheet on phones (top radius 20, drag handle, <= 90 % height); centred dialog <= 560 on larger windows. */
export function Sheet({ layout = 'auto', ...props }: SheetProps) {
  const windowClass = useWindowClass()
  const resolved = layout === 'auto' ? (windowClass === 'compact' ? 'bottom' : 'center') : layout
  return <Modal layout={resolved} {...props} />
}
