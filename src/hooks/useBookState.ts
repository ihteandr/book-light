import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BookFont, BookStructure, FileLocation } from '../types/book';
import {
  addFileToFolder,
  addRootFile,
  addRootFolder,
  addSubfolder,
  createEmptyBook,
  createId,
  deleteFileInBook,
  deleteFolderInBook,
  findFolderById,
  isFileInsideFolder,
  normalizeBookStructure,
  reorderFolderItemsInBook,
  resetAllFilesInBook,
  importMarkdownEntries,
  reorderRootItemsInBook,
  updateFolderInBook,
  updateFileInBook,
} from '../utils/bookTree';
import {
  fontFamilyFromFileName,
  isBuiltinBookFontId,
  isSupportedFontFile,
  uniqueFontFamilyName,
} from '../utils/bookFonts';
import { prepareBookFontFile } from '../utils/sfntFont';
import {
  loadActiveBookIndexFromIndexedDb,
  loadBooksFromIndexedDb,
  saveActiveBookIndexToIndexedDb,
  saveBooksToIndexedDb,
} from '../utils/bookStorage';

export interface BookState {
  books: BookStructure[];
  activeBookIndex: number;
  book: BookStructure;
  imagePreviewUrl: string | null;
  selectedFile: FileLocation | null;
  createBook: () => void;
  importBooks: (incomingBooks: BookStructure[]) => void;
  deleteBook: (index: number) => void;
  selectBook: (index: number) => void;
  setBookName: (name: string) => void;
  setCreator: (creator: string) => void;
  setCoverImage: (file: File | null) => void;
  addFonts: (files: File[]) => void;
  removeFont: (fontId: string) => void;
  setBodyFontId: (fontId: string | null) => void;
  setHeadingFontId: (fontId: string | null) => void;
  selectFile: (location: FileLocation | null) => void;
  updateSelectedFile: (updates: { name?: string; content?: string }) => void;
  addFile: (folderId?: string) => void;
  importMarkdownFiles: (files: File[]) => Promise<number>;
  addFolder: (parentFolderId?: string) => void;
  renameFolder: (folderId: string, name: string) => void;
  reorderRootItems: (fromItemId: string, toItemId: string) => void;
  reorderFolderItems: (
    folderId: string,
    fromItemId: string,
    toItemId: string,
  ) => void;
  deleteSelectedFile: () => void;
  deleteFolder: (folderId: string) => void;
  resetAllFiles: () => void;
}

export function useBookState(): BookState {
  const [books, setBooks] = useState<BookStructure[]>([createEmptyBook()]);
  const [activeBookIndex, setActiveBookIndex] = useState(0);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<FileLocation | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  const book = books[activeBookIndex] ?? createEmptyBook();

  useEffect(() => {
    let isCancelled = false;

    const hydrateBook = async () => {
      try {
        const [storedBooks, storedActiveBookIndex] = await Promise.all([
          loadBooksFromIndexedDb(),
          loadActiveBookIndexFromIndexedDb(),
        ]);

        if (isCancelled) {
          return;
        }

        const nextBooks =
          storedBooks?.books.length && storedBooks.books.length > 0
            ? storedBooks.books.map((entry) => normalizeBookStructure(entry))
            : [createEmptyBook()];

        setBooks(nextBooks);

        if (
          typeof storedActiveBookIndex === 'number' &&
          storedActiveBookIndex >= 0 &&
          storedActiveBookIndex < nextBooks.length
        ) {
          setActiveBookIndex(storedActiveBookIndex);
        } else {
          setActiveBookIndex(0);
        }
      } catch (error) {
        console.error('Failed to restore book from IndexedDB', error);
      } finally {
        if (!isCancelled) {
          setIsHydrated(true);
        }
      }
    };

    hydrateBook();

    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    setImagePreviewUrl((currentUrl) => {
      if (currentUrl) {
        URL.revokeObjectURL(currentUrl);
      }

      return book.image ? URL.createObjectURL(book.image) : null;
    });
  }, [book.image]);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    void saveBooksToIndexedDb(books).catch((error) => {
      console.error('Failed to save books to IndexedDB', error);
    });
  }, [books, isHydrated]);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    void saveActiveBookIndexToIndexedDb(activeBookIndex).catch((error) => {
      console.error('Failed to save active book index to IndexedDB', error);
    });
  }, [activeBookIndex, isHydrated]);

  const updateActiveBook = useCallback(
    (updater: (current: BookStructure) => BookStructure) => {
      setBooks((currentBooks) => {
        const safeActiveBookIndex =
          activeBookIndex < currentBooks.length ? activeBookIndex : 0;
        const nextBooks = [...currentBooks];
        const activeBook = nextBooks[safeActiveBookIndex] ?? createEmptyBook();
        nextBooks[safeActiveBookIndex] = normalizeBookStructure(
          updater(activeBook),
        );
        return nextBooks;
      });
    },
    [activeBookIndex],
  );

  const createBook = useCallback(() => {
    setBooks((currentBooks) => {
      const nextBooks = [...currentBooks, createEmptyBook()];
      setActiveBookIndex(nextBooks.length - 1);
      return nextBooks;
    });
    setSelectedFile(null);
  }, []);

  const importBooks = useCallback((incomingBooks: BookStructure[]) => {
    if (incomingBooks.length === 0) {
      return;
    }

    setBooks((currentBooks) => [
      ...currentBooks,
      ...incomingBooks.map((entry) => normalizeBookStructure(entry)),
    ]);
  }, []);

  const deleteBook = useCallback(
    (index: number) => {
      if (index < 0 || index >= books.length) {
        return;
      }

      const remainingBooks = books.filter(
        (_, bookIndex) => bookIndex !== index,
      );
      const nextBooks =
        remainingBooks.length > 0 ? remainingBooks : [createEmptyBook()];

      let nextActiveBookIndex = activeBookIndex;

      if (activeBookIndex === index) {
        nextActiveBookIndex = Math.min(index, nextBooks.length - 1);
      } else if (activeBookIndex > index) {
        nextActiveBookIndex = activeBookIndex - 1;
      }

      setBooks(nextBooks);
      setActiveBookIndex(Math.min(nextActiveBookIndex, nextBooks.length - 1));
      setSelectedFile(null);
    },
    [activeBookIndex, books],
  );

  const selectBook = useCallback(
    (index: number) => {
      if (index < 0 || index >= books.length) {
        return;
      }

      setActiveBookIndex(index);
      setSelectedFile(null);
    },
    [books.length],
  );

  const setBookName = useCallback(
    (name: string) => {
      updateActiveBook((current) => ({ ...current, bookName: name }));
    },
    [updateActiveBook],
  );

  const setCreator = useCallback(
    (creator: string) => {
      updateActiveBook((current) => ({ ...current, creator }));
    },
    [updateActiveBook],
  );

  const setCoverImage = useCallback(
    (file: File | null) => {
      updateActiveBook((current) => ({ ...current, image: file }));
    },
    [updateActiveBook],
  );

  const addFonts = useCallback(
    (files: File[]) => {
      const supportedFiles = files.filter((file) => isSupportedFontFile(file));

      if (supportedFiles.length === 0) {
        return;
      }

      void (async () => {
        const preparedFiles = await Promise.all(
          supportedFiles.map((file) => prepareBookFontFile(file)),
        );

        updateActiveBook((current) => {
          const nextFonts: BookFont[] = [...(current.fonts ?? [])];
          const existingNames = nextFonts.map((font) => font.name);

          for (const file of preparedFiles) {
            const name = uniqueFontFamilyName(
              fontFamilyFromFileName(file.name),
              existingNames,
            );
            existingNames.push(name);
            nextFonts.push({
              id: createId(),
              name,
              fileName: file.name,
              file,
            });
          }

          return {
            ...current,
            fonts: nextFonts,
          };
        });
      })();
    },
    [updateActiveBook],
  );

  const removeFont = useCallback(
    (fontId: string) => {
      updateActiveBook((current) => {
        const nextFonts = (current.fonts ?? []).filter((font) => font.id !== fontId);
        const remainingIds = new Set(nextFonts.map((font) => font.id));

        return {
          ...current,
          fonts: nextFonts,
          bodyFontId:
            current.bodyFontId &&
            (isBuiltinBookFontId(current.bodyFontId) ||
              remainingIds.has(current.bodyFontId))
              ? current.bodyFontId
              : null,
          headingFontId:
            current.headingFontId &&
            (isBuiltinBookFontId(current.headingFontId) ||
              remainingIds.has(current.headingFontId))
              ? current.headingFontId
              : null,
        };
      });
    },
    [updateActiveBook],
  );

  const setBodyFontId = useCallback(
    (fontId: string | null) => {
      updateActiveBook((current) => ({ ...current, bodyFontId: fontId }));
    },
    [updateActiveBook],
  );

  const setHeadingFontId = useCallback(
    (fontId: string | null) => {
      updateActiveBook((current) => ({ ...current, headingFontId: fontId }));
    },
    [updateActiveBook],
  );

  const selectFile = useCallback((location: FileLocation | null) => {
    setSelectedFile(location);
  }, []);

  const updateSelectedFile = useCallback(
    (updates: { name?: string; content?: string }) => {
      setSelectedFile((location) => {
        if (!location) {
          return location;
        }

        updateActiveBook((current) => updateFileInBook(current, location, updates));
        return location;
      });
    },
    [updateActiveBook],
  );

  const addFile = useCallback(
    (folderId?: string) => {
      updateActiveBook((current) => {
        const nextBook = folderId
          ? addFileToFolder(current, folderId)
          : addRootFile(current);

        if (folderId) {
          const folder = findFolderById(nextBook.folders, folderId);
          const newFile = folder?.files.at(-1);

          if (newFile) {
            setSelectedFile({
              scope: 'folder',
              folderId,
              fileId: newFile.id,
            });
          }
        } else {
          const newFile = nextBook.files.at(-1);

          if (newFile) {
            setSelectedFile({
              scope: 'root',
              fileId: newFile.id,
            });
          }
        }

        return nextBook;
      });
    },
    [updateActiveBook],
  );

  const importMarkdownFiles = useCallback(
    async (files: File[]) => {
      const entries = await Promise.all(
        files.map(async (file) => ({
          relativePath: file.webkitRelativePath || file.name,
          content: await file.text(),
        })),
      );

      let importedCount = 0;

      updateActiveBook((current) => {
        const result = importMarkdownEntries(current, entries);
        importedCount = result.importedCount;

        if (result.firstFile) {
          setSelectedFile(result.firstFile);
        }

        return result.importedCount > 0 ? result.book : current;
      });

      return importedCount;
    },
    [updateActiveBook],
  );

  const addFolder = useCallback(
    (parentFolderId?: string) => {
      updateActiveBook((current) =>
        parentFolderId
          ? addSubfolder(current, parentFolderId)
          : addRootFolder(current),
      );
    },
    [updateActiveBook],
  );

  const renameFolder = useCallback(
    (folderId: string, name: string) => {
      const nextName = name.trim();

      if (!nextName) {
        return;
      }

      updateActiveBook((current) =>
        updateFolderInBook(current, folderId, { name: nextName }),
      );
    },
    [updateActiveBook],
  );

  const reorderRootItems = useCallback(
    (fromItemId: string, toItemId: string) => {
      updateActiveBook((current) =>
        reorderRootItemsInBook(current, fromItemId, toItemId),
      );
    },
    [updateActiveBook],
  );

  const reorderFolderItems = useCallback(
    (folderId: string, fromItemId: string, toItemId: string) => {
      updateActiveBook((current) =>
        reorderFolderItemsInBook(current, folderId, fromItemId, toItemId),
      );
    },
    [updateActiveBook],
  );

  const deleteSelectedFile = useCallback(() => {
    setSelectedFile((location) => {
      if (!location) {
        return location;
      }

      updateActiveBook((current) => deleteFileInBook(current, location));
      return null;
    });
  }, [updateActiveBook]);

  const deleteFolder = useCallback(
    (folderId: string) => {
      updateActiveBook((current) => deleteFolderInBook(current, folderId));

      setSelectedFile((location) => {
        if (!location) {
          return location;
        }

        if (location.scope === 'folder' && location.folderId === folderId) {
          return null;
        }

        if (
          location.scope === 'folder' &&
          isFileInsideFolder(book, folderId, location.fileId)
        ) {
          return null;
        }

        return location;
      });
    },
    [book, updateActiveBook],
  );

  const resetAllFiles = useCallback(() => {
    updateActiveBook((current) => resetAllFilesInBook(current));
    setSelectedFile(null);
  }, [updateActiveBook]);

  return useMemo(
    () => ({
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
    }),
    [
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
    ],
  );
}
