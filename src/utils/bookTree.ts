import type { BookFile, BookFolder, BookStructure, FileLocation } from '../types/book';

export function createId(): string {
  return crypto.randomUUID();
}

export function createDefaultFile(name = 'Untitled'): BookFile {
  return {
    id: createId(),
    type: 'text',
    name,
    content: '',
  };
}

export function createDefaultFolder(name = 'New Folder'): BookFolder {
  return {
    id: createId(),
    name,
    folders: [],
    files: [],
  };
}

export function createEmptyBook(): BookStructure {
  return {
    bookName: 'Untitled Book',
    image: null,
    folders: [],
    files: [],
  };
}

export function findFileByLocation(
  book: BookStructure,
  location: FileLocation,
): BookFile | null {
  if (location.scope === 'root') {
    return book.files.find((file) => file.id === location.fileId) ?? null;
  }

  const folder = findFolderById(book.folders, location.folderId ?? '');
  if (!folder) {
    return null;
  }

  return folder.files.find((file) => file.id === location.fileId) ?? null;
}

export function findFolderById(
  folders: BookFolder[],
  folderId: string,
): BookFolder | null {
  for (const folder of folders) {
    if (folder.id === folderId) {
      return folder;
    }

    const nested = findFolderById(folder.folders, folderId);
    if (nested) {
      return nested;
    }
  }

  return null;
}

export function updateFileInBook(
  book: BookStructure,
  location: FileLocation,
  updates: Partial<Pick<BookFile, 'name' | 'content'>>,
): BookStructure {
  const nextBook = structuredClone(book);

  if (location.scope === 'root') {
    nextBook.files = nextBook.files.map((file) =>
      file.id === location.fileId ? { ...file, ...updates } : file,
    );
    return nextBook;
  }

  const folder = findFolderById(nextBook.folders, location.folderId ?? '');
  if (!folder) {
    return book;
  }

  folder.files = folder.files.map((file) =>
    file.id === location.fileId ? { ...file, ...updates } : file,
  );

  return nextBook;
}

export function addRootFile(book: BookStructure): BookStructure {
  return {
    ...book,
    files: [...book.files, createDefaultFile()],
  };
}

export function addRootFolder(book: BookStructure): BookStructure {
  return {
    ...book,
    folders: [...book.folders, createDefaultFolder()],
  };
}

export function addFileToFolder(
  book: BookStructure,
  folderId: string,
): BookStructure {
  const nextBook = structuredClone(book);
  const folder = findFolderById(nextBook.folders, folderId);

  if (!folder) {
    return book;
  }

  folder.files.push(createDefaultFile());
  return nextBook;
}

export function addSubfolder(
  book: BookStructure,
  parentFolderId: string,
): BookStructure {
  const nextBook = structuredClone(book);
  const folder = findFolderById(nextBook.folders, parentFolderId);

  if (!folder) {
    return book;
  }

  folder.folders.push(createDefaultFolder());
  return nextBook;
}

export function updateFolderInBook(
  book: BookStructure,
  folderId: string,
  updates: Partial<Pick<BookFolder, 'name'>>,
): BookStructure {
  const nextBook = structuredClone(book);
  const folder = findFolderById(nextBook.folders, folderId);

  if (!folder) {
    return book;
  }

  Object.assign(folder, updates);
  return nextBook;
}

function folderContainsFile(folder: BookFolder, fileId: string): boolean {
  if (folder.files.some((file) => file.id === fileId)) {
    return true;
  }

  return folder.folders.some((nestedFolder) =>
    folderContainsFile(nestedFolder, fileId),
  );
}

export function deleteFileInBook(
  book: BookStructure,
  location: FileLocation,
): BookStructure {
  if (location.scope === 'root') {
    return {
      ...book,
      files: book.files.filter((file) => file.id !== location.fileId),
    };
  }

  const nextBook = structuredClone(book);
  const folder = findFolderById(nextBook.folders, location.folderId ?? '');

  if (!folder) {
    return book;
  }

  folder.files = folder.files.filter((file) => file.id !== location.fileId);
  return nextBook;
}

export function deleteFolderInBook(
  book: BookStructure,
  folderId: string,
): BookStructure {
  const removeFolder = (folders: BookFolder[]): BookFolder[] =>
    folders
      .filter((folder) => folder.id !== folderId)
      .map((folder) => ({
        ...folder,
        folders: removeFolder(folder.folders),
      }));

  return {
    ...book,
    folders: removeFolder(book.folders),
  };
}

export function isFileInsideFolder(
  book: BookStructure,
  folderId: string,
  fileId: string,
): boolean {
  const folder = findFolderById(book.folders, folderId);

  if (!folder) {
    return false;
  }

  return folderContainsFile(folder, fileId);
}

export function countAllFiles(book: BookStructure): number {
  const countInFolders = (folders: BookFolder[]): number =>
    folders.reduce(
      (total, folder) =>
        total + folder.files.length + countInFolders(folder.folders),
      0,
    );

  return book.files.length + countInFolders(book.folders);
}

export function toExportJson(book: BookStructure): Omit<BookStructure, 'image'> & { image: Blob | null } {
  return {
    bookName: book.bookName,
    image: book.image,
    folders: book.folders,
    files: book.files,
  };
}
