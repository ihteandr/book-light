import { useEffect, useRef, useState } from 'react';
import type { BookStructure, FileLocation } from '../types/book';
import { countAllFiles } from '../utils/bookTree';
import { generateDocx } from '../utils/docxGenerator';
import {
  generateEpub,
  type EpubExportOptions,
} from '../utils/epubGenerator';
import {
  generateFb2,
  type Fb2ExportOptions,
} from '../utils/fb2Generator';
import { BookMeta } from './BookMeta';
import { EpubSettingsModal } from './EpubSettingsModal';
import { Fb2SettingsModal } from './Fb2SettingsModal';
import { FileTree } from './FileTree';
import { ResetFilesModal } from './ResetFilesModal';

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
  onCreatorChange: (creator: string) => void;
  onCoverChange: (file: File | null) => void;
  onAddFonts: (files: File[]) => void;
  onRemoveFont: (fontId: string) => void;
  onBodyFontChange: (fontId: string | null) => void;
  onHeadingFontChange: (fontId: string | null) => void;
  onSelectFile: (location: FileLocation) => void;
  onAddFile: (folderId?: string) => void;
  onImportMarkdown: (files: File[]) => Promise<number>;
  onAddFolder: (parentFolderId?: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onReorderRootItems: (fromItemId: string, toItemId: string) => void;
  onReorderFolderItems: (
    folderId: string,
    fromItemId: string,
    toItemId: string,
  ) => void;
  onDeleteFolder: (folderId: string) => void;
  onResetAllFiles: () => void;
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
  onCreatorChange,
  onCoverChange,
  onAddFonts,
  onRemoveFont,
  onBodyFontChange,
  onHeadingFontChange,
  onSelectFile,
  onAddFile,
  onImportMarkdown,
  onAddFolder,
  onRenameFolder,
  onReorderRootItems,
  onReorderFolderItems,
  onDeleteFolder,
  onResetAllFiles,
}: LeftPanelProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [generatingFormat, setGeneratingFormat] = useState<
    'epub' | 'docx' | 'fb2' | null
  >(null);
  const [statusType, setStatusType] = useState<'error' | 'success' | null>(
    null,
  );
  const [isEpubSettingsOpen, setIsEpubSettingsOpen] = useState(false);
  const [isFb2SettingsOpen, setIsFb2SettingsOpen] = useState(false);
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [isImportMenuOpen, setIsImportMenuOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const createMenuRef = useRef<HTMLDivElement>(null);
  const importMenuRef = useRef<HTMLDivElement>(null);
  const markdownFilesInputRef = useRef<HTMLInputElement>(null);
  const markdownFolderInputRef = useRef<HTMLInputElement>(null);
  const isGenerating = generatingFormat !== null;
  const hasFonts = (book.fonts ?? []).length > 0;
  const hasCover = Boolean(book.image);

  useEffect(() => {
    const input = markdownFolderInputRef.current;

    if (!input) {
      return;
    }

    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
  }, []);

  useEffect(() => {
    if (!isCreateMenuOpen && !isImportMenuOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;

      if (isCreateMenuOpen && !createMenuRef.current?.contains(target)) {
        setIsCreateMenuOpen(false);
      }

      if (isImportMenuOpen && !importMenuRef.current?.contains(target)) {
        setIsImportMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsCreateMenuOpen(false);
        setIsImportMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCreateMenuOpen, isImportMenuOpen]);

  const handleImportMarkdown = async (fileList: FileList | null) => {
    const files = fileList ? Array.from(fileList) : [];

    if (files.length === 0) {
      return;
    }

    setIsImporting(true);
    setStatus(null);
    setStatusType(null);

    try {
      const importedCount = await onImportMarkdown(files);

      if (importedCount === 0) {
        setStatus('No Markdown files found.');
        setStatusType('error');
        return;
      }

      setStatus(
        importedCount === 1
          ? 'Imported 1 chapter.'
          : `Imported ${importedCount} chapters.`,
      );
      setStatusType('success');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to import Markdown.';
      setStatus(message);
      setStatusType('error');
    } finally {
      setIsImporting(false);
    }
  };

  const handleGenerateEpub = async (options: Required<EpubExportOptions>) => {
    setGeneratingFormat('epub');
    setStatus(null);
    setStatusType(null);

    try {
      await generateEpub(book, options);
      setIsEpubSettingsOpen(false);
      setStatus('EPUB download started.');
      setStatusType('success');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to generate EPUB.';
      setStatus(message);
      setStatusType('error');
    } finally {
      setGeneratingFormat(null);
    }
  };

  const handleGenerateDocx = async () => {
    setGeneratingFormat('docx');
    setStatus(null);
    setStatusType(null);

    try {
      await generateDocx(book);
      setStatus('DOCX download started.');
      setStatusType('success');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to generate DOCX.';
      setStatus(message);
      setStatusType('error');
    } finally {
      setGeneratingFormat(null);
    }
  };

  const handleGenerateFb2 = async (options: Required<Fb2ExportOptions>) => {
    setGeneratingFormat('fb2');
    setStatus(null);
    setStatusType(null);

    try {
      await generateFb2(book, options);
      setIsFb2SettingsOpen(false);
      setStatus('FB2 download started.');
      setStatusType('success');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to generate FB2.';
      setStatus(message);
      setStatusType('error');
    } finally {
      setGeneratingFormat(null);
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
            onCreatorChange={onCreatorChange}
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
          <div
            className={`import-menu${isImportMenuOpen ? ' is-open' : ''}`}
            ref={importMenuRef}
          >
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isImporting}
              aria-haspopup="menu"
              aria-expanded={isImportMenuOpen}
              onClick={() => setIsImportMenuOpen((open) => !open)}
            >
              {isImporting ? 'Importing…' : 'Import Markdown'}
            </button>
            {isImportMenuOpen && (
              <div className="import-menu-dropdown" role="menu">
                <button
                  type="button"
                  className="create-book-option"
                  role="menuitem"
                  onClick={() => {
                    setIsImportMenuOpen(false);
                    markdownFilesInputRef.current?.click();
                  }}
                >
                  Markdown files
                </button>
                <button
                  type="button"
                  className="create-book-option"
                  role="menuitem"
                  onClick={() => {
                    setIsImportMenuOpen(false);
                    markdownFolderInputRef.current?.click();
                  }}
                >
                  Folder
                </button>
              </div>
            )}
          </div>
          <input
            ref={markdownFilesInputRef}
            className="file-input-hidden"
            type="file"
            accept=".md,.markdown,text/markdown"
            multiple
            onChange={(event) => {
              void handleImportMarkdown(event.target.files);
              event.target.value = '';
            }}
          />
          <input
            ref={markdownFolderInputRef}
            className="file-input-hidden"
            type="file"
            accept=".md,.markdown,text/markdown"
            multiple
            onChange={(event) => {
              void handleImportMarkdown(event.target.files);
              event.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={fileCount === 0}
            onClick={() => setIsResetModalOpen(true)}
          >
            Reset files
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
        <div className="panel-footer-actions">
          <div
            className={`create-book-menu${isCreateMenuOpen ? ' is-open' : ''}`}
            ref={createMenuRef}
          >
            <button
              type="button"
              className={`btn btn-primary create-book-trigger${
                isGenerating ? ' is-generating' : ''
              }`}
              disabled={isGenerating || fileCount === 0}
              aria-haspopup="menu"
              aria-expanded={isCreateMenuOpen}
              onClick={() => setIsCreateMenuOpen((open) => !open)}
            >
              {isGenerating ? 'Generating…' : 'Create Book'}
            </button>
            {isCreateMenuOpen && (
              <div className="create-book-dropdown" role="menu">
                <button
                  type="button"
                  className="create-book-option"
                  role="menuitem"
                  onClick={() => {
                    setIsCreateMenuOpen(false);
                    setStatus(null);
                    setStatusType(null);
                    setIsEpubSettingsOpen(true);
                  }}
                >
                  EPUB
                </button>
                <button
                  type="button"
                  className="create-book-option"
                  role="menuitem"
                  onClick={() => {
                    setIsCreateMenuOpen(false);
                    void handleGenerateDocx();
                  }}
                >
                  DOCX
                </button>
                <button
                  type="button"
                  className="create-book-option"
                  role="menuitem"
                  onClick={() => {
                    setIsCreateMenuOpen(false);
                    setStatus(null);
                    setStatusType(null);
                    setIsFb2SettingsOpen(true);
                  }}
                >
                  FB2
                </button>
              </div>
            )}
          </div>
        </div>
      </footer>

      <EpubSettingsModal
        isOpen={isEpubSettingsOpen}
        hasFonts={hasFonts}
        isGenerating={generatingFormat === 'epub'}
        errorMessage={
          isEpubSettingsOpen && statusType === 'error' ? status : null
        }
        onClose={() => {
          if (generatingFormat !== 'epub') {
            setIsEpubSettingsOpen(false);
          }
        }}
        onExport={handleGenerateEpub}
      />

      <Fb2SettingsModal
        isOpen={isFb2SettingsOpen}
        hasCover={hasCover}
        isGenerating={generatingFormat === 'fb2'}
        errorMessage={
          isFb2SettingsOpen && statusType === 'error' ? status : null
        }
        onClose={() => {
          if (generatingFormat !== 'fb2') {
            setIsFb2SettingsOpen(false);
          }
        }}
        onExport={handleGenerateFb2}
      />

      <ResetFilesModal
        isOpen={isResetModalOpen}
        fileCount={fileCount}
        onClose={() => setIsResetModalOpen(false)}
        onConfirm={() => {
          onResetAllFiles();
          setStatus('All files removed.');
          setStatusType('success');
        }}
      />
    </aside>
  );
}
