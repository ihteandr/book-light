import type { BookFont, BookStructure } from '../types/book';

export const FONT_FILE_ACCEPT =
  '.woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf,application/font-woff,application/font-sfnt';

const FONT_EXTENSIONS = new Set(['woff2', 'woff', 'ttf', 'otf']);

export function getFileExtension(fileName: string): string {
  const match = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] ?? '';
}

export function isSupportedFontFile(file: File): boolean {
  const extension = getFileExtension(file.name);

  if (FONT_EXTENSIONS.has(extension)) {
    return true;
  }

  const type = file.type.toLowerCase();

  return (
    type === 'font/woff2' ||
    type === 'font/woff' ||
    type === 'font/ttf' ||
    type === 'font/otf' ||
    type === 'application/font-woff' ||
    type === 'application/font-woff2' ||
    type === 'application/font-sfnt' ||
    type === 'application/x-font-ttf' ||
    type === 'application/x-font-otf' ||
    type === 'application/x-font-woff'
  );
}

export function inferFontExtension(file: Blob, fileName: string): string {
  const fromName = getFileExtension(fileName);

  if (FONT_EXTENSIONS.has(fromName)) {
    return fromName;
  }

  const type = file.type.toLowerCase();

  if (type.includes('woff2')) {
    return 'woff2';
  }

  if (type.includes('woff')) {
    return 'woff';
  }

  if (type.includes('otf') || type.includes('opentype')) {
    return 'otf';
  }

  return 'ttf';
}

export function getFontMediaType(file: Blob, fileName: string): string {
  const extension = inferFontExtension(file, fileName);

  if (extension === 'woff2') {
    return 'font/woff2';
  }

  if (extension === 'woff') {
    return 'font/woff';
  }

  if (extension === 'otf') {
    return 'font/otf';
  }

  return 'font/ttf';
}

export function getCssFontFormat(extension: string): string {
  if (extension === 'woff2') {
    return 'woff2';
  }

  if (extension === 'woff') {
    return 'woff';
  }

  if (extension === 'otf') {
    return 'opentype';
  }

  return 'truetype';
}

export function fontFamilyFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  return base || 'Custom Font';
}

export function uniqueFontFamilyName(name: string, existingNames: string[]): string {
  if (!existingNames.includes(name)) {
    return name;
  }

  let index = 2;
  let candidate = `${name} ${index}`;

  while (existingNames.includes(candidate)) {
    index += 1;
    candidate = `${name} ${index}`;
  }

  return candidate;
}

export function quoteCssString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function getActiveBookFonts(book: BookStructure): {
  bodyFont: BookFont | null;
  headingFont: BookFont | null;
} {
  const fonts = book.fonts ?? [];
  const bodyFont =
    fonts.find((font) => font.id === book.bodyFontId) ?? fonts[0] ?? null;
  const headingFont =
    fonts.find((font) => font.id === book.headingFontId) ?? bodyFont;

  return { bodyFont, headingFont };
}

export function getPreviewFontFamilies(book: BookStructure): {
  bodyFamily: string | null;
  headingFamily: string | null;
} {
  const { bodyFont, headingFont } = getActiveBookFonts(book);

  if (!bodyFont) {
    return { bodyFamily: null, headingFamily: null };
  }

  const bodyFamily = `${quoteCssString(bodyFont.name)}, Georgia, "Times New Roman", serif`;
  const headingFamily = headingFont
    ? `${quoteCssString(headingFont.name)}, ${bodyFamily}`
    : bodyFamily;

  return { bodyFamily, headingFamily };
}
