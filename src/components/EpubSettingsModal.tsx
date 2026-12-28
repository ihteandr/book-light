import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { EpubExportOptions } from '../utils/epubGenerator';

interface EpubSettingsModalProps {
  isOpen: boolean;
  hasFonts: boolean;
  isGenerating: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExport: (options: Required<EpubExportOptions>) => void;
}

export function EpubSettingsModal({
  isOpen,
  hasFonts,
  isGenerating,
  errorMessage,
  onClose,
  onExport,
}: EpubSettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [includeTableOfContents, setIncludeTableOfContents] = useState(true);
  const [includeFonts, setIncludeFonts] = useState(true);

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
    if (isOpen && !hasFonts) {
      setIncludeFonts(false);
    }
  }, [hasFonts, isOpen]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    onExport({
      includeTableOfContents,
      includeFonts: includeFonts && hasFonts,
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
      aria-labelledby="epub-export-title"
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
          <h2 id="epub-export-title" className="export-modal-title">
            EPUB export settings
          </h2>
          <p className="export-modal-subtitle">
            Choose what to include in the generated EPUB file.
          </p>
        </header>

        <div className="export-modal-body">
          <label className="export-modal-option">
            <input
              type="checkbox"
              checked={includeTableOfContents}
              disabled={isGenerating}
              onChange={(event) =>
                setIncludeTableOfContents(event.target.checked)
              }
            />
            <span className="export-modal-option-copy">
              <span className="export-modal-option-title">
                Create table of contents
              </span>
              <span className="export-modal-option-hint">
                Adds a Contents page at the start of the book.
              </span>
            </span>
          </label>

          <label
            className={`export-modal-option${hasFonts ? '' : ' is-disabled'}`}
          >
            <input
              type="checkbox"
              checked={includeFonts && hasFonts}
              disabled={isGenerating || !hasFonts}
              onChange={(event) => setIncludeFonts(event.target.checked)}
            />
            <span className="export-modal-option-copy">
              <span className="export-modal-option-title">Use book fonts</span>
              <span className="export-modal-option-hint">
                {hasFonts
                  ? 'Embeds uploaded fonts so the EPUB matches the preview.'
                  : 'Upload fonts in book settings to include them in the EPUB.'}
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
            {isGenerating ? 'Generating…' : 'Create EPUB'}
          </button>
        </footer>
      </form>
    </dialog>,
    document.body,
  );
}
