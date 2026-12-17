"use client";

import { Modal } from "./ui/Modal";

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ title, message, confirmLabel = "Delete", onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Modal
      title={title}
      width="sm:max-w-sm"
      onClose={onCancel}
      footer={(close) => (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="btn btn-bare">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className="btn btn-danger">
            {confirmLabel}
          </button>
        </div>
      )}
    >
      <p className="text-sm text-muted">{message}</p>
    </Modal>
  );
}
