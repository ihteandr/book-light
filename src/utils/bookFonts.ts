import type { BookStructure } from '../types/book';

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

const GENERIC_FONT_FAMILIES = new Set([
  'monospace',
  'serif',
  'sans-serif',
  'cursive',
  'fantasy',
  'system-ui',
]);

export interface BuiltinBookFont {
  id: string;
  name: string;
}

export const DEFAULT_BOOK_FONTS: readonly BuiltinBookFont[] = [
  { id: 'builtin:monospace', name: 'monospace' },
  { id: 'builtin:serif', name: 'serif' },
  { id: 'builtin:sans-serif', name: 'sans-serif' },
  { id: 'builtin:cursive', name: 'cursive' },
  { id: 'builtin:fantasy', name: 'fantasy' },
  { id: 'builtin:system-ui', name: 'system-ui' },
];

export const DEFAULT_BODY_FONT_ID = DEFAULT_BOOK_FONTS[0].id;

export function formatFontFamilyList(names: readonly string[]): string {
  return names
    .map((name) => (GENERIC_FONT_FAMILIES.has(name) ? name : quoteCssString(name)))
    .join(', ');
}

export const DEFAULT_BOOK_FONT_FAMILY = formatFontFamilyList(
  DEFAULT_BOOK_FONTS.map((font) => font.name),
);

export function isBuiltinBookFontId(fontId: string | null | undefined): boolean {
  return DEFAULT_BOOK_FONTS.some((font) => font.id === fontId);
}

export function fontCssFamily(name: string): string {
  if (GENERIC_FONT_FAMILIES.has(name)) {
    return name;
  }

  return `${quoteCssString(name)}, monospace`;
}

function resolveSelectedFontFamily(
  book: BookStructure,
  fontId: string | null,
  includeCustomFonts: boolean,
): string {
  const builtinFont = DEFAULT_BOOK_FONTS.find((font) => font.id === fontId);

  if (builtinFont) {
    return fontCssFamily(builtinFont.name);
  }

  const uploadedFont = fontId
    ? (book.fonts ?? []).find((font) => font.id === fontId)
    : undefined;

  if (uploadedFont && includeCustomFonts) {
    return `${quoteCssString(uploadedFont.name)}, monospace`;
  }

  return fontCssFamily(DEFAULT_BOOK_FONTS[0].name);
}

export function getPreviewFontFamilies(
  book: BookStructure,
  includeCustomFonts = true,
): {
  bodyFamily: string;
  headingFamily: string;
} {
  const bodyFamily = resolveSelectedFontFamily(
    book,
    book.bodyFontId,
    includeCustomFonts,
  );
  const headingFamily = book.headingFontId
    ? resolveSelectedFontFamily(book, book.headingFontId, includeCustomFonts)
    : bodyFamily;

  return { bodyFamily, headingFamily };
}
