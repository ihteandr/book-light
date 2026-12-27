import type { BookFile, BookFolder, BookStructure, FileLocation } from '../types/book';
import { isBuiltinBookFontId } from './bookFonts';

export function createId(): string {
  return crypto.randomUUID();
}

export function createDefaultFile(name = 'Untitled'): BookFile {
  return {
    id: createId(),
    order: 0,
    type: 'text',
    name,
    content: '',
  };
}

export function createDefaultFolder(name = 'New Folder'): BookFolder {
  return {
    id: createId(),
    order: 0,
    name,
    folders: [],
    files: [],
  };
}

export function createEmptyBook(): BookStructure {
  return {
    bookName: 'Untitled Book',
    creator: 'Book Light',
    image: null,
    fonts: [],
    bodyFontId: null,
    headingFontId: null,
    folders: [],
    files: [],
  };
}

function sortByOrder<T extends { order?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aOrder = Number.isFinite(a.order) ? (a.order as number) : Number.MAX_SAFE_INTEGER;
    const bOrder = Number.isFinite(b.order) ? (b.order as number) : Number.MAX_SAFE_INTEGER;
    return aOrder - bOrder;
  });
}

function normalizeSiblingOrder(
  files: BookFile[],
  folders: BookFolder[],
): { files: BookFile[]; folders: BookFolder[] } {
  const combined = [
    ...files.map((file) => ({
      kind: 'file' as const,
      id: file.id,
      order: Number.isFinite(file.order) ? file.order : Number.MAX_SAFE_INTEGER,
    })),
    ...folders.map((folder) => ({
      kind: 'folder' as const,
      id: folder.id,
      order: Number.isFinite(folder.order) ? folder.order : Number.MAX_SAFE_INTEGER,
    })),
  ];

  const ordered = sortByOrder(combined);
  const orderById = new Map<string, number>();

  ordered.forEach((entry, index) => {
    orderById.set(entry.id, index);
  });

  const nextFiles = [...files]
    .map((file) => ({
      ...file,
      order: orderById.get(file.id) ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((a, b) => a.order - b.order);

  const nextFolders = [...folders]
    .map((folder) => {
      const normalizedChildren = normalizeSiblingOrder(folder.files, folder.folders);

      return {
        ...folder,
        order: orderById.get(folder.id) ?? Number.MAX_SAFE_INTEGER,
        files: normalizedChildren.files,
        folders: normalizedChildren.folders,
      };
    })
    .sort((a, b) => a.order - b.order);

  return {
    files: nextFiles,
    folders: nextFolders,
  };
}

function getNextSiblingOrder(files: BookFile[], folders: BookFolder[]): number {
  const highestOrder = [...files, ...folders].reduce((max, entry) => {
    if (!Number.isFinite(entry.order)) {
      return max;
    }

    return Math.max(max, entry.order);
  }, -1);

  return highestOrder + 1;
}

export function normalizeBookStructure(book: BookStructure): BookStructure {
  const normalizedRoot = normalizeSiblingOrder(book.files ?? [], book.folders ?? []);
  const fonts = Array.isArray(book.fonts)
    ? book.fonts.filter((font) => Boolean(font?.id && font.file && font.name))
    : [];
  const fontIds = new Set(fonts.map((font) => font.id));

  return {
    ...book,
    creator: typeof book.creator === 'string' ? book.creator : 'Book Light',
    fonts: fonts.map((font) => ({
      ...font,
      fileName: font.fileName || font.name,
    })),
    bodyFontId:
      book.bodyFontId &&
      (isBuiltinBookFontId(book.bodyFontId) || fontIds.has(book.bodyFontId))
        ? book.bodyFontId
        : null,
    headingFontId:
      book.headingFontId &&
      (isBuiltinBookFontId(book.headingFontId) || fontIds.has(book.headingFontId))
        ? book.headingFontId
        : null,
    files: normalizedRoot.files,
    folders: normalizedRoot.folders,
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
  const nextOrder = getNextSiblingOrder(book.files, book.folders);
  const nextFile = {
    ...createDefaultFile(),
    order: nextOrder,
  };

  const normalizedRoot = normalizeSiblingOrder([...book.files, nextFile], book.folders);

  return {
    ...book,
    files: normalizedRoot.files,
    folders: normalizedRoot.folders,
  };
}

export function addRootFolder(book: BookStructure): BookStructure {
  const nextOrder = getNextSiblingOrder(book.files, book.folders);
  const nextFolder = {
    ...createDefaultFolder(),
    order: nextOrder,
  };

  const normalizedRoot = normalizeSiblingOrder(book.files, [...book.folders, nextFolder]);

  return {
    ...book,
    files: normalizedRoot.files,
    folders: normalizedRoot.folders,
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

  const nextOrder = getNextSiblingOrder(folder.files, folder.folders);
  folder.files.push({
    ...createDefaultFile(),
    order: nextOrder,
  });

  const normalizedChildren = normalizeSiblingOrder(folder.files, folder.folders);
  folder.files = normalizedChildren.files;
  folder.folders = normalizedChildren.folders;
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

  const nextOrder = getNextSiblingOrder(folder.files, folder.folders);
  folder.folders.push({
    ...createDefaultFolder(),
    order: nextOrder,
  });

  const normalizedChildren = normalizeSiblingOrder(folder.files, folder.folders);
  folder.files = normalizedChildren.files;
  folder.folders = normalizedChildren.folders;
  return nextBook;
}

function reorderSiblingEntries(
  files: BookFile[],
  folders: BookFolder[],
  fromId: string,
  toId: string,
): { files: BookFile[]; folders: BookFolder[] } {
  const entries = sortByOrder([
    ...files.map((file) => ({ id: file.id, order: file.order })),
    ...folders.map((folder) => ({ id: folder.id, order: folder.order })),
  ]);

  const fromIndex = entries.findIndex((entry) => entry.id === fromId);
  const toIndex = entries.findIndex((entry) => entry.id === toId);

  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
    return {
      files,
      folders,
    };
  }

  const reorderedEntries = [...entries];
  const [movedEntry] = reorderedEntries.splice(fromIndex, 1);
  reorderedEntries.splice(toIndex, 0, movedEntry);

  const orderById = new Map<string, number>();
  reorderedEntries.forEach((entry, index) => {
    orderById.set(entry.id, index);
  });

  const nextFiles = files
    .map((file) => ({
      ...file,
      order: orderById.get(file.id) ?? file.order,
    }))
    .sort((a, b) => a.order - b.order);

  const nextFolders = folders
    .map((folder) => ({
      ...folder,
      order: orderById.get(folder.id) ?? folder.order,
    }))
    .sort((a, b) => a.order - b.order);

  return normalizeSiblingOrder(nextFiles, nextFolders);
}

export function reorderRootItemsInBook(
  book: BookStructure,
  fromItemId: string,
  toItemId: string,
): BookStructure {
  const reordered = reorderSiblingEntries(
    book.files,
    book.folders,
    fromItemId,
    toItemId,
  );

  if (reordered.files === book.files && reordered.folders === book.folders) {
    return book;
  }

  return {
    ...book,
    files: reordered.files,
    folders: reordered.folders,
  };
}

export function reorderFolderItemsInBook(
  book: BookStructure,
  folderId: string,
  fromItemId: string,
  toItemId: string,
): BookStructure {
  const nextBook = structuredClone(book);
  const parentFolder = findFolderById(nextBook.folders, folderId);

  if (!parentFolder) {
    return book;
  }

  const reordered = reorderSiblingEntries(
    parentFolder.files,
    parentFolder.folders,
    fromItemId,
    toItemId,
  );

  if (
    reordered.files === parentFolder.files &&
    reordered.folders === parentFolder.folders
  ) {
    return book;
  }

  parentFolder.files = reordered.files;
  parentFolder.folders = reordered.folders;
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
    const filteredFiles = book.files.filter((file) => file.id !== location.fileId);
    const normalizedRoot = normalizeSiblingOrder(filteredFiles, book.folders);

    return {
      ...book,
      files: normalizedRoot.files,
      folders: normalizedRoot.folders,
    };
  }

  const nextBook = structuredClone(book);
  const folder = findFolderById(nextBook.folders, location.folderId ?? '');

  if (!folder) {
    return book;
  }

  const filteredFiles = folder.files.filter((file) => file.id !== location.fileId);
  const normalizedChildren = normalizeSiblingOrder(filteredFiles, folder.folders);
  folder.files = normalizedChildren.files;
  folder.folders = normalizedChildren.folders;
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

  const nextFolders = removeFolder(book.folders);
  const normalizedRoot = normalizeSiblingOrder(book.files, nextFolders);

  return {
    ...book,
    files: normalizedRoot.files,
    folders: normalizedRoot.folders,
  };
}

export function resetAllFilesInBook(book: BookStructure): BookStructure {
  return {
    ...book,
    files: [],
    folders: [],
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

export interface MarkdownImportEntry {
  relativePath: string;
  content: string;
}

export interface MarkdownImportResult {
  book: BookStructure;
  importedCount: number;
  firstFile: FileLocation | null;
}

function isMarkdownFileName(fileName: string): boolean {
  return /\.(md|markdown)$/i.test(fileName);
}

function splitRelativePath(relativePath: string): string[] {
  return relativePath
    .replaceAll('\\', '/')
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment && segment !== '.' && segment !== '..');
}

function chapterTitleFromFileName(fileName: string): string {
  const title = fileName.replace(/\.(md|markdown)$/i, '').trim();
  return title || 'Untitled';
}

function comparePathSegments(left: string[], right: string[]): number {
  const length = Math.max(left.length, right.length);

  for (let index = 0; index < length; index += 1) {
    const leftSegment = left[index];
    const rightSegment = right[index];

    if (leftSegment === undefined) {
      return -1;
    }

    if (rightSegment === undefined) {
      return 1;
    }

    const compared = leftSegment.localeCompare(rightSegment, undefined, {
      numeric: true,
      sensitivity: 'base',
    });

    if (compared !== 0) {
      return compared;
    }
  }

  return 0;
}

function findOrCreateFolder(
  folders: BookFolder[],
  files: BookFile[],
  name: string,
): BookFolder {
  const existing = folders.find((folder) => folder.name === name);

  if (existing) {
    return existing;
  }

  const folder: BookFolder = {
    ...createDefaultFolder(name),
    order: getNextSiblingOrder(files, folders),
  };
  folders.push(folder);
  return folder;
}

export function importMarkdownEntries(
  book: BookStructure,
  entries: MarkdownImportEntry[],
): MarkdownImportResult {
  const prepared = entries
    .map((entry) => ({
      segments: splitRelativePath(entry.relativePath),
      content: entry.content.replace(/^\uFEFF/, ''),
    }))
    .filter((entry) => {
      const fileName = entry.segments.at(-1);
      return (
        Boolean(fileName) &&
        isMarkdownFileName(fileName ?? '') &&
        entry.segments.every((segment) => !segment.startsWith('.'))
      );
    });

  if (prepared.length === 0) {
    return {
      book,
      importedCount: 0,
      firstFile: null,
    };
  }

  const rootName = prepared[0]?.segments[0];
  const sharesSelectedFolder =
    Boolean(rootName) &&
    prepared.every(
      (entry) => entry.segments.length > 1 && entry.segments[0] === rootName,
    );

  const normalized = prepared
    .map((entry) => ({
      segments: sharesSelectedFolder ? entry.segments.slice(1) : entry.segments,
      content: entry.content,
    }))
    .filter((entry) => entry.segments.length > 0)
    .sort((left, right) => comparePathSegments(left.segments, right.segments));

  const nextBook = structuredClone(book);
  let firstFile: FileLocation | null = null;

  for (const entry of normalized) {
    const fileName = entry.segments.at(-1) ?? 'Untitled.md';
    const folderNames = entry.segments.slice(0, -1);
    let files = nextBook.files;
    let folders = nextBook.folders;
    let parentFolderId: string | undefined;

    for (const folderName of folderNames) {
      const folder = findOrCreateFolder(folders, files, folderName);
      parentFolderId = folder.id;
      files = folder.files;
      folders = folder.folders;
    }

    const file: BookFile = {
      ...createDefaultFile(chapterTitleFromFileName(fileName)),
      order: getNextSiblingOrder(files, folders),
      content: entry.content,
    };
    files.push(file);

    if (!firstFile) {
      firstFile = parentFolderId
        ? {
            scope: 'folder',
            folderId: parentFolderId,
            fileId: file.id,
          }
        : {
            scope: 'root',
            fileId: file.id,
          };
    }
  }

  return {
    book: normalizeBookStructure(nextBook),
    importedCount: normalized.length,
    firstFile,
  };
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

export function toExportJson(book: BookStructure): BookStructure {
  return normalizeBookStructure(book);
}
