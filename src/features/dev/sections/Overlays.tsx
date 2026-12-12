import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, Dialog, ListGroup, ListItem, Sheet, Snackbar, useToastStore } from '@/design/components'
import { Calendar, CircleCheck, FileText, ListChecks, Pencil, Trash2 } from '@/design/icons'

import { GallerySection, Specimen } from '../Specimen'

export function OverlaysSection() {
  const { t } = useTranslation('dev')
  const show = useToastStore((state) => state.show)
  const [dialog, setDialog] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [sheet, setSheet] = useState(false)
  return (
    <GallerySection id="overlays" title={t('kit.sections.overlays')}>
      <Specimen label={t('kit.states.dialogs')}>
        <Button variant="secondary" onClick={() => setDialog(true)}>
          {t('kit.actions.openDialog')}
        </Button>
        <Button variant="secondary" onClick={() => setSheet(true)}>
          {t('kit.actions.openSheet')}
        </Button>
        <Button variant="secondary" leadingIcon={Trash2} onClick={() => setConfirm(true)}>
          {t('kit.actions.openConfirm')}
        </Button>
      </Specimen>
      <Specimen label={t('kit.states.toasts')}>
        <Button variant="tonal" onClick={() => show({ message: t('kit.notices.toastSaved'), kind: 'success' })}>
          {t('kit.actions.showSaved')}
        </Button>
        <Button
          variant="tonal"
          onClick={() => show({ message: t('kit.notices.toastDeleted'), action: { label: t('kit.actions.undo'), onAction: () => undefined } })}
        >
          {t('kit.actions.showUndo')}
        </Button>
        <Button variant="tonal" onClick={() => show({ message: t('kit.notices.toastError'), kind: 'error', action: { label: t('common:actions.retry'), onAction: () => undefined } })}>
          {t('kit.actions.showError')}
        </Button>
      </Specimen>
      <Specimen label={t('kit.states.toasts')} stretch>
        <Snackbar kind="success" message={t('kit.notices.toastSaved')} onDismiss={() => undefined} dismissLabel={t('common:actions.close')} />
        <Snackbar
          message={t('kit.notices.toastDeleted')}
          action={{ label: t('kit.actions.undo'), onAction: () => undefined }}
          onDismiss={() => undefined}
          dismissLabel={t('common:actions.close')}
        />
        <Snackbar kind="error" message={t('kit.notices.toastError')} action={{ label: t('common:actions.retry'), onAction: () => undefined }} />
      </Specimen>

      <Dialog
        open={dialog}
        onClose={() => setDialog(false)}
        title={t('kit.dialog.title')}
        description={t('kit.dialog.body')}
        actions={
          <>
            <Button variant="ghost" onClick={() => setDialog(false)}>
              {t('kit.dialog.keep')}
            </Button>
            <Button onClick={() => setDialog(false)}>{t('kit.dialog.discard')}</Button>
          </>
        }
      />
      <Dialog
        role="alertdialog"
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t('kit.dialog.confirmTitle')}
        description={t('kit.dialog.confirmBody')}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button variant="danger" leadingIcon={Trash2} onClick={() => setConfirm(false)}>
              {t('kit.actions.deleteShip')}
            </Button>
          </>
        }
      />
      <Sheet open={sheet} onClose={() => setSheet(false)} title={t('kit.dialog.sheetTitle')} description={t('kit.dialog.sheetBody')}>
        <ListGroup variant="plain" className="-mx-4">
          <ListItem leadingIcon={CircleCheck} title={t('kit.dialog.sheetTask')} onSelect={() => setSheet(false)} />
          <ListItem leadingIcon={Pencil} title={t('kit.dialog.sheetNote')} onSelect={() => setSheet(false)} />
          <ListItem leadingIcon={ListChecks} title={t('kit.dialog.sheetLog')} onSelect={() => setSheet(false)} />
          <ListItem leadingIcon={Calendar} title={t('kit.dialog.sheetExpiry')} onSelect={() => setSheet(false)} />
          <ListItem leadingIcon={FileText} title={t('kit.actions.addCertificate')} onSelect={() => setSheet(false)} />
        </ListGroup>
      </Sheet>
    </GallerySection>
  )
}
