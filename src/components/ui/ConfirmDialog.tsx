import type { ReactNode } from 'react';
import { Modal } from './Modal';

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      size="sm"
      footer={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            data-autofocus
            className="flex-1 rounded-xl border border-slate-200 py-2.5 font-medium hover:bg-page"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`flex-1 rounded-xl py-2.5 font-semibold text-white disabled:opacity-60 ${
              danger ? 'bg-danger hover:bg-danger/90' : 'bg-brand hover:bg-brand/90'
            }`}
          >
            {busy ? 'Saving…' : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="text-sm text-ink">{message}</div>
    </Modal>
  );
}
