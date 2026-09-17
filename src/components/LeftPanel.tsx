import { useState } from 'react';
import type { BookStructure, FileLocation } from '../types/book';
import { countAllFiles } from '../utils/bookTree';
import { generateEpub } from '../utils/epubGenerator';
import { BookMeta } from './BookMeta';
import { FileTree } from './FileTree';

type ThemeName = 'paper' | 'forest' | 'sunset';

interface LeftPanelProps {
  theme: ThemeName;
  books: BookStructure[];
  activeBookIndex: number;
  book: BookStructure;
  imagePreviewUrl: string | null;
  selectedFile: FileLocation | null;
  onThemeChange: (theme: ThemeName) => void;
  onCreateBook: () => void;
  onSelectBook: (index: number) => void;
  onBookNameChange: (name: string) => void;
  onCoverChange: (file: File | null) => void;
  onAddFonts: (files: File[]) => void;
  onRemoveFont: (fontId: string) => void;
  onBodyFontChange: (fontId: string | null) => void;
  onHeadingFontChange: (fontId: string | null) => void;
  onSelectFile: (location: FileLocation) => void;
  onAddFile: (folderId?: string) => void;
  onAddFolder: (parentFolderId?: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onReorderRootItems: (fromItemId: string, toItemId: string) => void;
  onReorderFolderItems: (
    folderId: string,
    fromItemId: string,
    toItemId: string,
  ) => void;
  onDeleteFolder: (folderId: string) => void;
}

export function LeftPanel({
  theme,
  books,
  activeBookIndex,
  book,
  imagePreviewUrl,
  selectedFile,
  onThemeChange,
  onCreateBook,
  onSelectBook,
  onBookNameChange,
  onCoverChange,
  onAddFonts,
  onRemoveFont,
  onBodyFontChange,
  onHeadingFontChange,
  onSelectFile,
  onAddFile,
  onAddFolder,
  onRenameFolder,
  onReorderRootItems,
  onReorderFolderItems,
  onDeleteFolder,
}: LeftPanelProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusType, setStatusType] = useState<'error' | 'success' | null>(
    null,
  );

  const handleGenerateEpub = async () => {
    setIsGenerating(true);
    setStatus(null);
    setStatusType(null);

    try {
      await generateEpub(book);
      setStatus('EPUB download started.');
      setStatusType('success');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to generate EPUB.';
      setStatus(message);
      setStatusType('error');
    } finally {
      setIsGenerating(false);
    }
  };

  const fileCount = countAllFiles(book);

  return (
    <aside className="left-panel">
      <header className="panel-header">
        <div className="panel-header-row">
          <div className="panel-controls">
            <div className="book-switcher">
              <label className="theme-switcher-label" htmlFor="book-select">
                Book
              </label>
              <div className="book-switcher-row">
                <select
                  id="book-select"
                  className="input-field theme-switcher-select"
                  value={activeBookIndex}
                  onChange={(event) => onSelectBook(Number(event.target.value))}
                >
                  {books.map((entry, index) => (
                    <option key={`${entry.bookName}-${index}`} value={index}>
                      {entry.bookName.trim() || `Untitled Book ${index + 1}`}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onCreateBook}
                >
                  + New
                </button>
              </div>
            </div>

            <div className="theme-switcher">
            <label className="theme-switcher-label" htmlFor="theme-select">
              Theme
            </label>
            <select
              id="theme-select"
              className="input-field theme-switcher-select"
              value={theme}
              onChange={(event) => onThemeChange(event.target.value as ThemeName)}
            >
              <option value="paper">Paper</option>
              <option value="forest">Forest</option>
              <option value="sunset">Sunset</option>
            </select>
            </div>
          </div>
        </div>
      </header>

      <div className="panel-body">
        <div style={{ padding: 'var(--space-lg)' }}>
          <BookMeta
            book={book}
            imagePreviewUrl={imagePreviewUrl}
            onBookNameChange={onBookNameChange}
            onCoverChange={onCoverChange}
            onAddFonts={onAddFonts}
            onRemoveFont={onRemoveFont}
            onBodyFontChange={onBodyFontChange}
            onHeadingFontChange={onHeadingFontChange}
          />
        </div>

        <div className="actions-row" style={{ padding: '0 var(--space-lg)' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onAddFile()}
          >
            + Root file
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onAddFolder()}
          >
            + Root folder
          </button>
        </div>

        <FileTree
          folders={book.folders}
          rootFiles={book.files}
          selectedFile={selectedFile}
          onSelectFile={onSelectFile}
          onAddFile={onAddFile}
          onAddFolder={onAddFolder}
          onRenameFolder={onRenameFolder}
          onReorderRootItems={onReorderRootItems}
          onReorderFolderItems={onReorderFolderItems}
          onDeleteFolder={onDeleteFolder}
        />
      </div>

      <footer className="panel-footer">
        {status && (
          <p className={`status-message ${statusType ? `is-${statusType}` : ''}`}>
            {status}
          </p>
        )}
        <button
          type="button"
          className="btn btn-primary"
          style={{ width: '100%' }}
          disabled={isGenerating || fileCount === 0}
          onClick={handleGenerateEpub}
        >
          {isGenerating ? 'Generating…' : 'Create EPUB'}
        </button>
      </footer>
    </aside>
  );
}
