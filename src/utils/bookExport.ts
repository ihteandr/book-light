import type { BookFont, BookStructure } from '../types/book';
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