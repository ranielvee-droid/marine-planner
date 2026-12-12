import { Modal, type ModalBaseProps } from './Modal'

export type DialogProps = ModalBaseProps

/** Centred modal for decisions that must interrupt (delete, discard, lock). Prefer Sheet or inline edits otherwise. */
export function Dialog(props: DialogProps) {
  return <Modal layout="center" {...props} />
}
