import type { BookFile, BookFolder, BookFont, BookStructure } from '../types/book';
import { normalizeBookStructure } from './bookTree';
import { slugify } from './slugify';

export interface SerializedBlob {
  type: string;
  data: string;
}

export interface SerializedBookFont extends Omit<BookFont, 'file'> {
  file: SerializedBlob;
}

export interface BookStructureJson extends Omit<BookStructure, 'image' | 'fonts'> {
  image: SerializedBlob | null;
  fonts: SerializedBookFont[];
}

export interface BookCollectionJson {
  books: BookStructureJson[];
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }

  return btoa(binary);
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
}

async function serializeBlob(blob: Blob): Promise<SerializedBlob> {
  return {
    type: blob.type,
    data: arrayBufferToBase64(await blob.arrayBuffer()),
  };
}

export async function toBookStructureJson(
  book: BookStructure,
): Promise<BookStructureJson> {
  const normalizedBook = normalizeBookStructure(book);

  return {
    bookName: normalizedBook.bookName,
    creator: normalizedBook.creator,
    folders: normalizedBook.folders,
    files: normalizedBook.files,
    fonts: await Promise.all(
      normalizedBook.fonts.map(async (font) => ({
        id: font.id,
        name: font.name,
        fileName: font.fileName,
        file: await serializeBlob(font.file),
      })),
    ),
    bodyFontId: normalizedBook.bodyFontId,
    headingFontId: normalizedBook.headingFontId,
    image: normalizedBook.image ? await serializeBlob(normalizedBook.image) : null,
  };
}

export async function downloadBookStructureJson(
  book: BookStructure,
): Promise<void> {
  const json = await toBookStructureJson(book);
  const blob = new Blob([JSON.stringify(json, null, 2)], {
    type: 'application/json',
  });
  const filename = `${slugify(book.bookName) || 'book'}.json`;

  downloadBlob(blob, filename);
}

export async function downloadBooksStructureJson(
  books: BookStructure[],
): Promise<void> {
  if (books.length === 0) {
    throw new Error('Select at least one book to manage.');
  }

  if (books.length === 1) {
    await downloadBookStructureJson(books[0]);
    return;
  }

  const payload: BookCollectionJson = {
    books: await Promise.all(books.map((book) => toBookStructureJson(book))),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });

  downloadBlob(blob, 'books.json');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function decodeBase64ToBytes(data: string): Uint8Array<ArrayBuffer> {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

function deserializeBlob(value: unknown, label: string): Blob {
  if (!isRecord(value) || typeof value.type !== 'string' || typeof value.data !== 'string') {
    throw new Error(`Invalid ${label}.`);
  }

  try {
    return new Blob([decodeBase64ToBytes(value.data)], { type: value.type });
  } catch {
    throw new Error(`Invalid ${label} data.`);
  }
}

function deserializeFile(raw: unknown, index: number): BookFile {
  if (
    !isRecord(raw) ||
    typeof raw.id !== 'string' ||
    typeof raw.name !== 'string'
  ) {
    throw new Error('Book file entry is invalid.');
  }

  return {
    id: raw.id,
    order: typeof raw.order === 'number' ? raw.order : index,
    type: 'text',
    name: raw.name,
    content: typeof raw.content === 'string' ? raw.content : '',
  };
}

function deserializeFolder(raw: unknown, index: number): BookFolder {
  if (
    !isRecord(raw) ||
    typeof raw.id !== 'string' ||
    typeof raw.name !== 'string'
  ) {
    throw new Error('Book folder entry is invalid.');
  }

  if (
    (raw.files !== undefined && !Array.isArray(raw.files)) ||
    (raw.folders !== undefined && !Array.isArray(raw.folders))
  ) {
    throw new Error('Book folder contents are invalid.');
  }

  return {
    id: raw.id,
    order: typeof raw.order === 'number' ? raw.order : index,
    name: raw.name,
    files: ((raw.files as unknown[] | undefined) ?? []).map(deserializeFile),
    folders: ((raw.folders as unknown[] | undefined) ?? []).map(deserializeFolder),
  };
}

function deserializeFont(raw: unknown): BookFont {
  if (
    !isRecord(raw) ||
    typeof raw.id !== 'string' ||
    typeof raw.name !== 'string' ||
    typeof raw.fileName !== 'string'
  ) {
    throw new Error('Book font entry is invalid.');
  }

  return {
    id: raw.id,
    name: raw.name,
    fileName: raw.fileName,
    file: deserializeBlob(raw.file, 'font file'),
  };
}

function deserializeBook(raw: unknown): BookStructure {
  if (!isRecord(raw) || typeof raw.bookName !== 'string') {
    throw new Error('Book entry is missing a book name.');
  }

  if (!Array.isArray(raw.files) || !Array.isArray(raw.folders)) {
    throw new Error('Book entry is missing its files or folders.');
  }

  if (raw.fonts !== undefined && !Array.isArray(raw.fonts)) {
    throw new Error('Book fonts are invalid.');
  }

  return normalizeBookStructure({
    bookName: raw.bookName,
    creator: typeof raw.creator === 'string' ? raw.creator : 'Book Light',
    image:
      raw.image === null || raw.image === undefined
        ? null
        : deserializeBlob(raw.image, 'cover image'),
    fonts: ((raw.fonts as unknown[] | undefined) ?? []).map(deserializeFont),
    bodyFontId: typeof raw.bodyFontId === 'string' ? raw.bodyFontId : null,
    headingFontId:
      typeof raw.headingFontId === 'string' ? raw.headingFontId : null,
    folders: raw.folders.map(deserializeFolder),
    files: raw.files.map(deserializeFile),
  });
}

export function parseImportedBooksJson(
  text: string,
  sourceName = 'File',
): BookStructure[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`"${sourceName}" is not valid JSON.`);
  }

  const entries = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.books)
      ? parsed.books
      : [parsed];

  if (entries.length === 0) {
    throw new Error(`"${sourceName}" does not contain any books.`);
  }

  return entries.map((entry, index) => {
    try {
      return deserializeBook(entry);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Book entry is invalid.';
      throw new Error(`"${sourceName}", book ${index + 1}: ${message}`);
    }
  });
}

export async function importBooksFromFile(file: File): Promise<BookStructure[]> {
  return parseImportedBooksJson(await file.text(), file.name);
}