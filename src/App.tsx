import { useEffect, useMemo, useRef, useState } from 'react';
import { useBookState } from './hooks/useBookState';
import type { BookStructure } from './types/book';
import { LeftPanel } from './components/LeftPanel';
import { RightPanel } from './components/RightPanel';
import { BookFontFaceStyles } from './components/BookFontFaceStyles';
import { ManageBooksModal } from './components/ManageBooksModal';
import { findFileByLocation } from './utils/bookTree';
import {
  downloadBooksStructureJson,
  importBooksFromFile,
} from './utils/bookManage.ts';
import { loadThemeFromIndexedDb, saveThemeToIndexedDb } from './utils/bookStorage';
import { getPreviewFontFamilies } from './utils/bookFonts';

type ThemeName = 'paper' | 'forest' | 'sunset';

function App() {
  const [theme, setTheme] = useState<ThemeName>('paper');
  const [isThemeHydrated, setIsThemeHydrated] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isImportingBooks, setIsImportingBooks] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const {
    books,
    activeBookIndex,
    book,
    imagePreviewUrl,
    selectedFile,
    createBook,
    importBooks,
    deleteBook,
    selectBook,
    setBookName,
    setCreator,
    setCoverImage,
    addFonts,
    removeFont,
    setBodyFontId,
    setHeadingFontId,
    selectFile,
    updateSelectedFile,
    addFile,
    importMarkdownFiles,
    addFolder,
    renameFolder,
    reorderRootItems,
    reorderFolderItems,
    deleteSelectedFile,
    deleteFolder,
    resetAllFiles,
  } = useBookState();

  const selectedFileData = useMemo(
    () => (selectedFile ? findFileByLocation(book, selectedFile) : null),
    [book, selectedFile],
  );
  const previewFontFamilies = useMemo(
    () => getPreviewFontFamilies(book),
    [book],
  );

  useEffect(() => {
    let isCancelled = false;

    const hydrateTheme = async () => {
      try {
        const storedTheme = await loadThemeFromIndexedDb();

        if (storedTheme && !isCancelled) {
          setTheme(storedTheme);
        }
      } catch (error) {
        console.error('Failed to restore theme from IndexedDB', error);
      } finally {
        if (!isCancelled) {
          setIsThemeHydrated(true);
        }
      }
    };

    hydrateTheme();

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!isThemeHydrated) {
      return;
    }

    void saveThemeToIndexedDb(theme).catch((error) => {
      console.error('Failed to save theme to IndexedDB', error);
    });
  }, [theme, isThemeHydrated]);

  const handleOpenExportModal = () => {
    setExportError(null);
    setImportMessage(null);
    setImportError(null);
    setIsExportModalOpen(true);
  };

  const handleCloseExportModal = () => {
    if (isExporting) {
      return;
    }

    setIsExportModalOpen(false);
    setExportError(null);
  };

  const handleExportBooks = async (selectedBooks: BookStructure[]) => {
    setIsExporting(true);
    setExportError(null);

    try {
      await downloadBooksStructureJson(selectedBooks);
      setIsExportModalOpen(false);
    } catch (error) {
      console.error('Failed to manage books as JSON', error);
      setExportError(
        error instanceof Error ? error.message : 'Failed to manage books.',
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportBooks = async (fileList: FileList | null) => {
    const files = fileList ? Array.from(fileList) : [];

    if (files.length === 0) {
      return;
    }

    setIsImportingBooks(true);
    setImportMessage(null);
    setImportError(null);

    try {
      const importedBooks: BookStructure[] = [];
      const errors: string[] = [];

      for (const file of files) {
        try {
          importedBooks.push(...(await importBooksFromFile(file)));
        } catch (error) {
          errors.push(
            error instanceof Error
              ? error.message
              : `Failed to import "${file.name}".`,
          );
        }
      }

      if (importedBooks.length > 0) {
        importBooks(importedBooks);
        setImportMessage(
          importedBooks.length === 1
            ? 'Imported 1 book.'
            : `Imported ${importedBooks.length} books.`,
        );
      }

      if (errors.length > 0) {
        setImportError(errors.join(' '));
      } else if (importedBooks.length === 0) {
        setImportError('No books were found in the selected files.');
      }
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : 'Failed to import books.',
      );
    } finally {
      setIsImportingBooks(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-copy">
          <p className="app-header-kicker">Book Light</p>
          <h1 className="app-header-title">Book workspace</h1>
          <p className="app-header-subtitle">Edit the active book and manage your books as JSON.</p>
        </div>

        <div className="app-header-actions">
          <div className="app-header-buttons">
            <input
              ref={importInputRef}
              className="file-input-hidden"
              type="file"
              accept=".json,application/json"
              multiple
              onChange={(event) => {
                void handleImportBooks(event.target.files);
                event.target.value = '';
              }}
            />
            <button
              type="button"
              className="btn btn-secondary"
              disabled={isImportingBooks}
              onClick={() => importInputRef.current?.click()}
            >
              {isImportingBooks ? 'Importing…' : 'Import books'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isExporting}
              onClick={handleOpenExportModal}
            >
              Manage
            </button>
          </div>
          {(importMessage || importError) && (
            <div className="app-header-feedback" aria-live="polite">
              {importMessage && (
                <span className="app-header-status is-success">
                  {importMessage}
                </span>
              )}
              {importError && (
                <span className="app-header-status is-error">
                  {importError}
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      <BookFontFaceStyles book={book} />
      <div className="app-layout">
        <LeftPanel
          theme={theme}
          books={books}
          activeBookIndex={activeBookIndex}
          book={book}
          imagePreviewUrl={imagePreviewUrl}
          selectedFile={selectedFile}
          onThemeChange={setTheme}
          onCreateBook={createBook}
          onSelectBook={selectBook}
          onBookNameChange={setBookName}
          onCreatorChange={setCreator}
          onCoverChange={setCoverImage}
          onAddFonts={addFonts}
          onRemoveFont={removeFont}
          onBodyFontChange={setBodyFontId}
          onHeadingFontChange={setHeadingFontId}
          onSelectFile={selectFile}
          onAddFile={addFile}
          onImportMarkdown={importMarkdownFiles}
          onAddFolder={addFolder}
          onRenameFolder={renameFolder}
          onReorderRootItems={reorderRootItems}
          onReorderFolderItems={reorderFolderItems}
          onDeleteFolder={deleteFolder}
          onResetAllFiles={resetAllFiles}
        />
        <RightPanel
          file={selectedFileData}
          previewBodyFontFamily={previewFontFamilies.bodyFamily}
          previewHeadingFontFamily={previewFontFamilies.headingFamily}
          onNameChange={(name) => updateSelectedFile({ name })}
          onContentChange={(content) => updateSelectedFile({ content })}
          onDeleteFile={deleteSelectedFile}
        />
      </div>

      <ManageBooksModal
        isOpen={isExportModalOpen}
        books={books}
        activeBookIndex={activeBookIndex}
        isExporting={isExporting}
        errorMessage={exportError}
        onClose={handleCloseExportModal}
        onExport={handleExportBooks}
        onDeleteBook={deleteBook}
      />
    </div>
  );
}

export default App;
