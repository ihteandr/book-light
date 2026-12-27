import { useEffect, useMemo, useState } from 'react';
import { useBookState } from './hooks/useBookState';
import { LeftPanel } from './components/LeftPanel';
import { RightPanel } from './components/RightPanel';
import { BookFontFaceStyles } from './components/BookFontFaceStyles';
import { findFileByLocation } from './utils/bookTree';
import { downloadBookStructureJson } from './utils/bookExport.ts';
import { loadThemeFromIndexedDb, saveThemeToIndexedDb } from './utils/bookStorage';
import { getPreviewFontFamilies } from './utils/bookFonts';

type ThemeName = 'paper' | 'forest' | 'sunset';

function App() {
  const [theme, setTheme] = useState<ThemeName>('paper');
  const [isThemeHydrated, setIsThemeHydrated] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const {
    books,
    activeBookIndex,
    book,
    imagePreviewUrl,
    selectedFile,
    createBook,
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

  const handleExportBook = async () => {
    setIsExporting(true);

    try {
      await downloadBookStructureJson(book);
    } catch (error) {
      console.error('Failed to export book as JSON', error);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-copy">
          <p className="app-header-kicker">Book Light</p>
          <h1 className="app-header-title">Book workspace</h1>
          <p className="app-header-subtitle">Edit the active book and export it as JSON.</p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={isExporting}
          onClick={handleExportBook}
        >
          {isExporting ? 'Exporting…' : 'Export'}
        </button>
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
    </div>
  );
}

export default App;
