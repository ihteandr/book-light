import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import type { BookStructure } from '../types/book';
import { countAllFiles } from '../utils/bookTree';

interface ManageBooksModalProps {
  isOpen: boolean;
  books: BookStructure[];
  activeBookIndex: number;
  isExporting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onExport: (selectedBooks: BookStructure[]) => void;
  onDeleteBook: (index: number) => void;
}

function getBookTitle(book: BookStructure, index: number): string {
  return book.bookName.trim() || `Untitled Book ${index + 1}`;
}

export function ManageBooksModal({
  isOpen,
  books,
  activeBookIndex,
  isExporting,
  errorMessage,
  onClose,
  onExport,
  onDeleteBook,
}: ManageBooksModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    index: number;
    title: string;
  } | null>(null);
  const isBusy = isExporting;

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
    if (!isOpen) {
      return;
    }

    setSelectedIndices(
      new Set(books[activeBookIndex] ? [activeBookIndex] : []),
    );
    setQuery('');
    setFeedbackMessage(null);
    setPendingDelete(null);
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndices((current) => {
      const next = new Set(
        Array.from(current).filter((index) => index < books.length),
      );

      return next.size === current.size ? current : next;
    });
  }, [books.length]);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleEntries = useMemo(
    () =>
      books
        .map((book, index) => ({ book, index }))
        .filter(({ book }) => {
          if (!normalizedQuery) {
            return true;
          }

          return (
            book.bookName.toLowerCase().includes(normalizedQuery) ||
            book.creator.toLowerCase().includes(normalizedQuery)
          );
        }),
    [books, normalizedQuery],
  );
  const selectedBooks = useMemo(
    () => books.filter((_, index) => selectedIndices.has(index)),
    [books, selectedIndices],
  );

  const toggleBook = (index: number) => {
    setSelectedIndices((current) => {
      const next = new Set(current);

      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }

      return next;
    });
  };

  const selectVisibleBooks = () => {
    setSelectedIndices((current) => {
      const next = new Set(current);
      visibleEntries.forEach(({ index }) => next.add(index));
      return next;
    });
  };

  const handleRequestDelete = (index: number, title: string) => {
    if (isBusy) {
      return;
    }

    setPendingDelete({ index, title });
    setFeedbackMessage(null);
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete || isBusy) {
      return;
    }

    const { index, title } = pendingDelete;

    onDeleteBook(index);
    setSelectedIndices((current) => {
      const next = new Set<number>();

      current.forEach((selectedIndex) => {
        if (selectedIndex < index) {
          next.add(selectedIndex);
        } else if (selectedIndex > index) {
          next.add(selectedIndex - 1);
        }
      });

      return next;
    });
    setPendingDelete(null);
    setFeedbackMessage(`Deleted "${title}" from the workspace.`);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (pendingDelete) {
      handleConfirmDelete();
      return;
    }

    if (selectedBooks.length === 0 || isBusy) {
      return;
    }

    onExport(selectedBooks);
  };

  const handleCancel = () => {
    if (isBusy) {
      return;
    }

    if (pendingDelete) {
      setPendingDelete(null);
      return;
    }

    onClose();
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) {
      handleCancel();
    }
  };

  const selectionLabel =
    selectedBooks.length === 0
      ? 'No books selected'
      : selectedBooks.length === 1
        ? '1 book selected'
        : `${selectedBooks.length} books selected`;

  return createPortal(
    <dialog
      ref={dialogRef}
      className="export-modal export-books-modal"
      aria-labelledby="export-books-title"
      onClose={handleCancel}
      onCancel={(event) => {
        if (isBusy) {
          event.preventDefault();
          return;
        }

        if (pendingDelete) {
          event.preventDefault();
          setPendingDelete(null);
          return;
        }

        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <form className="export-modal-form" onSubmit={handleSubmit}>
        {pendingDelete ? (
          <>
            <header className="export-modal-header">
              <h2 id="export-books-title" className="export-modal-title">
                Delete book?
              </h2>
              <p className="export-modal-subtitle">
                Confirm before removing the book from your workspace.
              </p>
            </header>

            <div className="export-modal-body">
              <div className="export-books-confirm">
                <p className="export-books-confirm-title">
                  {pendingDelete.title}
                </p>
                <p className="export-books-confirm-hint">
                  The book and all of its files, cover, and fonts will be
                  deleted from this workspace. This action cannot be undone.
                </p>
              </div>
            </div>

            <footer className="export-modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={isBusy}
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-danger"
                disabled={isBusy}
              >
                Delete book
              </button>
            </footer>
          </>
        ) : (
          <>
            <header className="export-modal-header">
              <h2 id="export-books-title" className="export-modal-title">
                Manage books
              </h2>
              <p className="export-modal-subtitle">
                Select the books to manage as JSON.
              </p>
            </header>

            <div className="export-modal-body">
              <div className="export-books-toolbar">
                <input
                  className="input-field export-books-search"
                  type="search"
                  placeholder="Search books"
                  aria-label="Search books"
                  value={query}
                  disabled={isBusy}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <div className="export-books-toolbar-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isBusy || visibleEntries.length === 0}
                    onClick={selectVisibleBooks}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isBusy || selectedBooks.length === 0}
                    onClick={() => setSelectedIndices(new Set())}
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div
                className="export-books-list"
                role="group"
                aria-label="Books to manage"
              >
                {visibleEntries.length === 0 ? (
                  <p className="export-books-empty">
                    {books.length === 0
                      ? 'No books available.'
                      : 'No books match your search.'}
                  </p>
                ) : (
                  visibleEntries.map(({ book, index }) => {
                    const title = getBookTitle(book, index);
                    const fileCount = countAllFiles(book);
                    const meta = [
                      book.creator.trim(),
                      `${fileCount} ${fileCount === 1 ? 'file' : 'files'}`,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    const checked = selectedIndices.has(index);

                    return (
                      <div
                        key={`${title}-${index}`}
                        className={`export-books-item${checked ? ' is-selected' : ''}`}
                      >
                        <label className="export-books-item-main">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isBusy}
                            onChange={() => toggleBook(index)}
                          />
                          <span className="export-books-item-copy">
                            <span className="export-books-item-title">
                              {title}
                            </span>
                            <span className="export-books-item-meta">
                              {meta}
                            </span>
                          </span>
                        </label>
                        <button
                          type="button"
                          className="export-books-delete-btn"
                          disabled={isBusy}
                          aria-label={`Delete book "${title}"`}
                          onClick={() => handleRequestDelete(index, title)}
                        >
                          Delete
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              {feedbackMessage && (
                <div className="export-books-feedback">
                  <p className="status-message is-success">{feedbackMessage}</p>
                </div>
              )}
            </div>

            {errorMessage && (
              <p className="status-message is-error export-modal-error">
                {errorMessage}
              </p>
            )}

            <footer className="export-modal-footer export-books-footer">
              <span className="export-books-selection-count">
                {selectionLabel}
              </span>
              <div className="export-books-footer-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isBusy}
                  onClick={handleCancel}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isBusy || selectedBooks.length === 0}
                >
                  {isExporting ? 'Exporting…' : 'Export'}
                </button>
              </div>
            </footer>
          </>
        )}
      </form>
    </dialog>,
    document.body,
  );
}
