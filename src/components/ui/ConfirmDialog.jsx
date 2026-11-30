import React from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

/** A confirmation prompt with the shared modal's keyboard and focus behavior. */
export function ConfirmDialog({
  isOpen, title, message, onCancel, onConfirm,
  confirmLabel = 'Confirm', cancelLabel = 'Cancel', confirmIcon,
  confirmVariant = 'colored', busy = false, confirmDisabled = false,
}) {
  return <Modal
    isOpen={isOpen}
    onClose={onCancel}
    title={title}
    subtitle={message}
    size="sm"
    showClose={false}
    className="confirm-dialog modal--borderless modal--balanced-actions"
    busy={busy}
    footer={<>
      <Button size="sm" variant="outline" disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
      <Button size="sm" variant={confirmVariant} icon={confirmIcon} loading={busy} disabled={busy || confirmDisabled} onClick={onConfirm}>{confirmLabel}</Button>
    </>}
  />;
}
