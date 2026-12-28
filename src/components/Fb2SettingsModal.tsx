import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { Fb2ExportOptions } from '../utils/fb2Generator';

interface Fb2SettingsModalProps {
  isOpen: boolean;
  hasCover: boolean;
  isGenerating: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExport: (options: Required<Fb2ExportOptions>) => void;
}

export function Fb2SettingsModal({
  isOpen,
  hasCover,
  isGenerating,
  errorMessage,
  onClose,
  onExport,
}: Fb2SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [includeCover, setIncludeCover] = useState(true);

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

  useEffect(() => {
    if (isOpen && !hasCover) {
      setIncludeCover(false);
    }
  }, [hasCover, isOpen]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    onExport({
      includeCover: includeCover && hasCover,
    });
  };

  const handleCancel = () => {
    if (!isGenerating) {
      onClose();
    }
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    const dialog = event.currentTarget;
    const rect = dialog.getBoundingClientRect();
    const clickedOutside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;

    if (clickedOutside) {
      handleCancel();
    }
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      className="export-modal"
      aria-labelledby="fb2-export-title"
      onClose={handleCancel}
      onCancel={(event) => {
        if (isGenerating) {
          event.preventDefault();
          return;
        }

        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <form className="export-modal-form" onSubmit={handleSubmit}>
        <header className="export-modal-header">
          <h2 id="fb2-export-title" className="export-modal-title">
            FB2 export settings
          </h2>
          <p className="export-modal-subtitle">
            Choose what to include in the generated FB2 file.
          </p>
        </header>

        <div className="export-modal-body">
          <label
            className={`export-modal-option${hasCover ? '' : ' is-disabled'}`}
          >
            <input
              type="checkbox"
              checked={includeCover && hasCover}
              disabled={isGenerating || !hasCover}
              onChange={(event) => setIncludeCover(event.target.checked)}
            />
            <span className="export-modal-option-copy">
              <span className="export-modal-option-title">Include cover</span>
              <span className="export-modal-option-hint">
                {hasCover
                  ? 'Embeds the book cover image in the FB2 file.'
                  : 'Upload a cover in book settings to include it in the FB2.'}
              </span>
            </span>
          </label>
        </div>

        {errorMessage && (
          <p className="status-message is-error export-modal-error">{errorMessage}</p>
        )}

        <footer className="export-modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isGenerating}
            onClick={handleCancel}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={isGenerating}
          >
            {isGenerating ? 'Generating…' : 'Create FB2'}
          </button>
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}
