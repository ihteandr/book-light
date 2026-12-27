import { useEffect, useRef, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';

interface ResetFilesModalProps {
  isOpen: boolean;
  fileCount: number;
  onClose: () => void;
  onConfirm: () => void;
}

export function ResetFilesModal({
  isOpen,
  fileCount,
  onClose,
  onConfirm,
}: ResetFilesModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }

      return;
    }

    if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    const dialog = event.currentTarget;
    const rect = dialog.getBoundingClientRect();
    const clickedOutside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;

    if (clickedOutside) {
      onClose();
    }
  };

  const handleConfirm = () => {
    onConfirm();
    onClose();
  };

  const filesLabel = fileCount === 1 ? '1 file' : `${fileCount} files`;

  return createPortal(
    <dialog
      ref={dialogRef}
      className="export-modal"
      aria-labelledby="reset-files-title"
      aria-describedby="reset-files-description"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="export-modal-form">
        <header className="export-modal-header">
          <h2 id="reset-files-title" className="export-modal-title">
            Reset all files?
          </h2>
          <p id="reset-files-description" className="export-modal-subtitle">
            This will remove {filesLabel} and all folders from the current book.
            Book details, cover, and fonts will be kept.
          </p>
        </header>

        <footer className="export-modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={handleConfirm}
          >
            Reset all files
          </button>
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}
