import { lexer, type Token } from 'marked';
import type { BookFile, BookFolder, BookStructure } from '../types/book';
import { slugify } from './slugify';

const FB2_NS = 'http://www.gribuser.ru/xml/fictionbook/2.0';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const PROGRAM_NAME = 'Book Light';
const DEFAULT_GENRE = 'prose';

type OrderedEntry =
  | {
      kind: 'file';
      file: BookFile;
    }
  | {
      kind: 'folder';
      folder: BookFolder;
    };

type Fb2ImageType = 'jpg' | 'png' | 'gif';

interface Fb2Image {
  type: Fb2ImageType;
  contentType: string;
  data: ArrayBuffer;
}

interface Fb2Binary {
  id: string;
  contentType: string;
  base64: string;
}

interface BinaryStore {
  items: Fb2Binary[];
  usedIds: Set<string>;
}

type MarkdownToken = Token & {
  tokens?: Token[];
  items?: MarkdownToken[];
  depth?: number;
  ordered?: boolean;
  start?: number | string;
  href?: string;
  title?: string | null;
  text?: string;
  task?: boolean;
  checked?: boolean;
  header?: Array<{ tokens?: Token[]; align?: string | null }>;
  rows?: Array<Array<{ tokens?: Token[]; align?: string | null }>>;
};

function getOrderedEntries(files: BookFile[], folders: BookFolder[]): OrderedEntry[] {
  return [
    ...files.map((file) => ({ kind: 'file' as const, file })),
    ...folders.map((folder) => ({ kind: 'folder' as const, folder })),
  ].sort((a, b) => {
    const aOrder = a.kind === 'file' ? a.file.order : a.folder.order;
    const bOrder = b.kind === 'file' ? b.file.order : b.folder.order;
    return aOrder - bOrder;
  });
}

function countFiles(files: BookFile[], folders: BookFolder[]): number {
  return (
    files.length +
    folders.reduce(
      (total, folder) => total + countFiles(folder.files, folder.folders),
      0,
    )
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

function wrapBase64(value: string, width = 80): string {
  const lines: string[] = [];

  for (let index = 0; index < value.length; index += width) {
    lines.push(value.slice(index, index + width));
  }

  return lines.join('\n');
}

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const normalized = base64.replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes.buffer;
}

function sanitizeXmlId(value: string): string {
  const slug = slugify(value) || 'id';
  return /^[A-Za-z_]/.test(slug) ? slug : `id-${slug}`;
}

function createXmlId(base: string, extension: string | null, used: Set<string>): string {
  const slug = sanitizeXmlId(base);
  const suffix = extension ? `.${extension}` : '';
  let candidate = `${slug}${suffix}`;
  let index = 1;

  while (used.has(candidate)) {
    candidate = `${slug}-${index}${suffix}`;
    index += 1;
  }

  used.add(candidate);
  return candidate;
}

function collectBookText(book: BookStructure): string {
  const chunks: string[] = [book.bookName, book.creator];

  const walk = (files: BookFile[], folders: BookFolder[]) => {
    for (const file of files) {
      chunks.push(file.name, file.content);
    }

    for (const folder of folders) {
      chunks.push(folder.name);
      walk(folder.files, folder.folders);
    }
  };

  walk(book.files, book.folders);
  return chunks.join('\n');
}

function detectBookLanguage(book: BookStructure): string {
  const sample = collectBookText(book);
  const cyrillic = sample.match(/\p{Script=Cyrillic}/gu)?.length ?? 0;
  const latin = sample.match(/\p{Script=Latin}/gu)?.length ?? 0;

  return cyrillic > latin ? 'ru' : 'en';
}

function parseAuthorName(value: string): {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  nickname?: string;
} {
  const parts = value.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return { nickname: PROGRAM_NAME };
  }

  if (parts.length === 1) {
    return { nickname: parts[0] };
  }

  return {
    firstName: parts[0],
    middleName: parts.length > 2 ? parts.slice(1, -1).join(' ') : undefined,
    lastName: parts[parts.length - 1],
  };
}

function renderAuthorXml(name: string, indent: string): string {
  const author = parseAuthorName(name);
  const innerIndent = `${indent}  `;

  if (author.nickname) {
    return `${indent}<author>\n${innerIndent}<nickname>${escapeXml(author.nickname)}</nickname>\n${indent}</author>`;
  }

  const middle = author.middleName
    ? `\n${innerIndent}<middle-name>${escapeXml(author.middleName)}</middle-name>`
    : '';

  return `${indent}<author>
${innerIndent}<first-name>${escapeXml(author.firstName ?? PROGRAM_NAME)}</first-name>${middle}
${innerIndent}<last-name>${escapeXml(author.lastName ?? PROGRAM_NAME)}</last-name>
${indent}</author>`;
}

function getNativeFb2ImageType(mimeType: string): Fb2ImageType | null {
  const mime = mimeType.toLowerCase();

  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return 'jpg';
  }

  if (mime === 'image/png') {
    return 'png';
  }

  if (mime === 'image/gif') {
    return 'gif';
  }

  return null;
}

function imageContentType(type: Fb2ImageType): string {
  if (type === 'jpg') {
    return 'image/jpeg';
  }

  if (type === 'gif') {
    return 'image/gif';
  }

  return 'image/png';
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load the image.'));
    image.src = src;
  });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }

      reject(new Error('Failed to convert the image.'));
    }, 'image/png');
  });
}

async function normalizeFb2Image(blob: Blob): Promise<Fb2Image> {
  const nativeType = getNativeFb2ImageType(blob.type);

  if (nativeType) {
    return {
      type: nativeType,
      contentType: imageContentType(nativeType),
      data: await blob.arrayBuffer(),
    };
  }

  const objectUrl = URL.createObjectURL(blob);

  try {
    const image = await loadHtmlImage(objectUrl);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;

    if (!width || !height) {
      throw new Error('Image has invalid dimensions.');
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Failed to convert the image.');
    }

    context.drawImage(image, 0, 0, width, height);
    const pngBlob = await canvasToPngBlob(canvas);

    return {
      type: 'png',
      contentType: 'image/png',
      data: await pngBlob.arrayBuffer(),
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function parseDataUrl(src: string): { contentType: string; data: ArrayBuffer } | null {
  const match = src.match(/^data:([^;,]+)?(?:;[^;,=]+=[^;,]+)*(;base64)?,(.*)$/i);

  if (!match || match[2]?.toLowerCase() !== ';base64') {
    return null;
  }

  const contentType = (match[1] || 'image/png').toLowerCase();

  if (!contentType.startsWith('image/')) {
    return null;
  }

  try {
    return {
      contentType,
      data: decodeBase64ToArrayBuffer(match[3]),
    };
  } catch {
    return null;
  }
}

function addBinary(store: BinaryStore, baseName: string, image: Fb2Image): string {
  const id = createXmlId(baseName, image.type, store.usedIds);

  store.items.push({
    id,
    contentType: image.contentType,
    base64: arrayBufferToBase64(image.data),
  });

  return id;
}

function renderImageTag(href: string, alt?: string, title?: string): string {
  const altAttr = alt?.trim() ? ` alt="${escapeXml(alt.trim())}"` : '';
  const titleAttr = title?.trim() ? ` title="${escapeXml(title.trim())}"` : '';
  return `<image l:href="${escapeXml(href)}"${altAttr}${titleAttr}/>`;
}

async function renderImage(token: MarkdownToken, binaries: BinaryStore): Promise<string> {
  const src = token.href?.trim() ?? '';
  const alt = token.text?.trim() || undefined;
  const title = token.title?.trim() || undefined;

  if (!src) {
    return alt ? escapeXml(alt) : '';
  }

  if (src.startsWith('data:')) {
    const parsed = parseDataUrl(src);

    if (!parsed) {
      return alt ? escapeXml(alt) : '';
    }

    try {
          const image = await normalizeFb2Image(
        new Blob([new Uint8Array(parsed.data)], { type: parsed.contentType }),
      );
      const id = addBinary(binaries, 'image', image);
      return renderImageTag(`#${id}`, alt, title);
    } catch {
      return alt ? escapeXml(alt) : '';
    }
  }

  return renderImageTag(src, alt, title);
}

function isImageOnlyTokens(tokens: Token[]): boolean {
  const meaningful = tokens.filter((token) => {
    if (token.type === 'space') {
      return false;
    }

    if (token.type === 'text' && !('tokens' in token && token.tokens?.length)) {
      return Boolean(token.text?.trim());
    }

    return true;
  });

  return meaningful.length === 1 && meaningful[0]?.type === 'image';
}

async function renderInline(tokens: Token[] | undefined, binaries: BinaryStore): Promise<string> {
  if (!tokens?.length) {
    return '';
  }

  const parts: string[] = [];

  for (const rawToken of tokens) {
    const token = rawToken as MarkdownToken;

    switch (token.type) {
      case 'text':
        if (token.tokens?.length) {
          parts.push(await renderInline(token.tokens, binaries));
        } else {
          parts.push(escapeXml(token.text ?? ''));
        }
        break;
      case 'strong':
        parts.push(`<strong>${await renderInline(token.tokens, binaries)}</strong>`);
        break;
      case 'em':
        parts.push(`<emphasis>${await renderInline(token.tokens, binaries)}</emphasis>`);
        break;
      case 'del':
        parts.push(
          `<strikethrough>${await renderInline(token.tokens, binaries)}</strikethrough>`,
        );
        break;
      case 'codespan':
        parts.push(`<code>${escapeXml(token.text ?? '')}</code>`);
        break;
      case 'link': {
        const href = token.href?.trim() ?? '';
        const content =
          (await renderInline(token.tokens, binaries)) || escapeXml(token.text ?? href);
        parts.push(
          href ? `<a l:href="${escapeXml(href)}">${content}</a>` : content,
        );
        break;
      }
      case 'image':
        parts.push(await renderImage(token, binaries));
        break;
      case 'escape':
        parts.push(escapeXml(token.text ?? ''));
        break;
      case 'br':
        parts.push('\n');
        break;
      case 'html':
        break;
      default:
        if (token.tokens?.length) {
          parts.push(await renderInline(token.tokens, binaries));
        } else if (token.text) {
          parts.push(escapeXml(token.text));
        }
    }
  }

  return parts.join('');
}

async function renderParagraph(tokens: Token[], binaries: BinaryStore): Promise<string[]> {
  const groups: Token[][] = [[]];

  for (const token of tokens) {
    if (token.type === 'br') {
      groups.push([]);
      continue;
    }

    groups[groups.length - 1].push(token);
  }

  const lines: string[] = [];

  for (const group of groups) {
    if (isImageOnlyTokens(group)) {
      const imageToken = group.find((token) => token.type === 'image');

      if (imageToken) {
        const image = await renderImage(imageToken as MarkdownToken, binaries);

        if (image) {
          lines.push(image);
        }
      }

      continue;
    }

    const inner = (await renderInline(group, binaries)).replace(/\n+/g, ' ').trim();

    if (inner) {
      lines.push(`<p>${inner}</p>`);
    }
  }

  return lines;
}

async function renderList(token: MarkdownToken, binaries: BinaryStore): Promise<string[]> {
  const lines: string[] = [];
  const ordered = Boolean(token.ordered);
  const start = typeof token.start === 'number' ? token.start : 1;

  for (const [index, item] of (token.items ?? []).entries()) {
    const marker = ordered ? `${start + index}.` : '•';
    const checkbox = item.task ? (item.checked ? ' [x]' : ' [ ]') : '';
    lines.push(
      ...(await renderListItem(item, binaries, `${marker}${checkbox}`)),
    );
  }

  return lines;
}

async function renderListItem(
  item: MarkdownToken,
  binaries: BinaryStore,
  marker: string,
): Promise<string[]> {
  const lines: string[] = [];
  let markerUsed = false;

  for (const child of item.tokens ?? []) {
    const token = child as MarkdownToken;

    if (token.type === 'list') {
      lines.push(...(await renderList(token, binaries)));
      continue;
    }

    const blockLines = await renderBlock(token, binaries, { wrapBareImages: true });

    if (!markerUsed && blockLines.length > 0) {
      const first = blockLines[0];

      if (first.startsWith('<p>')) {
        blockLines[0] = first.replace('<p>', `<p>${escapeXml(marker)} `);
      } else {
        blockLines.unshift(`<p>${escapeXml(marker)}</p>`);
      }

      markerUsed = true;
    }

    lines.push(...blockLines);
  }

  if (!markerUsed) {
    lines.push(`<p>${escapeXml(marker)}</p>`);
  }

  return lines;
}

function renderAlignAttr(align: string | null | undefined): string {
  if (align === 'center' || align === 'right') {
    return ` align="${align}"`;
  }

  return '';
}

async function renderTable(token: MarkdownToken, binaries: BinaryStore): Promise<string[]> {
  const rows: string[] = [];

  if (token.header?.length) {
    const cells: string[] = [];

    for (const cell of token.header) {
      const content = await renderInline(cell.tokens, binaries);
      cells.push(`<th${renderAlignAttr(cell.align)}>${content}</th>`);
    }

    rows.push(`<tr>${cells.join('')}</tr>`);
  }

  for (const row of token.rows ?? []) {
    const cells: string[] = [];

    for (const cell of row) {
      const content = await renderInline(cell.tokens, binaries);
      cells.push(`<td${renderAlignAttr(cell.align)}>${content}</td>`);
    }

    rows.push(`<tr>${cells.join('')}</tr>`);
  }

  if (rows.length === 0) {
    return [];
  }

  return [`<table>\n${rows.map((row) => `  ${row}`).join('\n')}\n</table>`];
}

async function renderCiteContents(
  token: MarkdownToken,
  binaries: BinaryStore,
): Promise<string[]> {
  const inner: string[] = [];

  for (const child of token.tokens ?? []) {
    const nested = child as MarkdownToken;

    if (nested.type === 'blockquote') {
      inner.push(...(await renderCiteContents(nested, binaries)));
      continue;
    }

    inner.push(...(await renderBlock(nested, binaries, { wrapBareImages: true })));
  }

  return inner.filter(Boolean);
}

async function renderCite(token: MarkdownToken, binaries: BinaryStore): Promise<string[]> {
  const content = await renderCiteContents(token, binaries);

  if (content.length === 0) {
    return [];
  }

  return [`<cite>\n${content.map((line) => `  ${line}`).join('\n')}\n</cite>`];
}

interface BlockRenderOptions {
  wrapBareImages?: boolean;
  skipHeadingText?: string;
}

async function renderBlock(
  token: MarkdownToken,
  binaries: BinaryStore,
  options: BlockRenderOptions = {},
): Promise<string[]> {
  switch (token.type) {
    case 'space':
    case 'html':
    case 'def':
      return [];
    case 'heading': {
      const text = (await renderInline(token.tokens, binaries)).trim();

      if (!text) {
        return [];
      }

      if (
        options.skipHeadingText &&
        text.replace(/\s+/g, ' ').toLowerCase() ===
          options.skipHeadingText.replace(/\s+/g, ' ').toLowerCase()
      ) {
        return [];
      }

      return [`<subtitle>${text}</subtitle>`];
    }
    case 'paragraph':
      return renderParagraph(token.tokens ?? [], binaries);
    case 'text':
      if (token.tokens?.length) {
        return renderParagraph(token.tokens, binaries);
      }

      return token.text?.trim() ? [`<p>${escapeXml(token.text.trim())}</p>`] : [];
    case 'list':
      return renderList(token, binaries);
    case 'blockquote':
      return renderCite(token, binaries);
    case 'code': {
      const codeLines = (token.text ?? '').split('\n');

      while (codeLines.length > 0 && codeLines[codeLines.length - 1] === '') {
        codeLines.pop();
      }

      return codeLines.map((line) => `<p><code>${escapeXml(line)}</code></p>`);
    }
    case 'hr':
      return ['<empty-line/>'];
    case 'table':
      return renderTable(token, binaries);
    case 'image': {
      const image = await renderImage(token, binaries);

      if (!image) {
        return [];
      }

      return options.wrapBareImages ? [`<p>${image}</p>`] : [image];
    }
    default:
      if (token.tokens?.length) {
        return renderBlocks(token.tokens, binaries, options);
      }

      return [];
  }
}

async function renderBlocks(
  tokens: Token[],
  binaries: BinaryStore,
  options: BlockRenderOptions = {},
): Promise<string[]> {
  const lines: string[] = [];

  for (const token of tokens) {
    lines.push(...(await renderBlock(token as MarkdownToken, binaries, options)));
  }

  return lines;
}

async function markdownToFb2Blocks(
  content: string,
  binaries: BinaryStore,
  sectionTitle: string,
): Promise<string[]> {
  if (!content.trim()) {
    return [];
  }

  const tokens = lexer(content, {
    gfm: true,
    breaks: true,
  });

  return renderBlocks(tokens, binaries, { skipHeadingText: sectionTitle });
}

function isFb2ImageTag(xml: string): boolean {
  return xml.startsWith('<image ');
}

function isAllowedFirstSectionElement(xml: string): boolean {
  return (
    xml.startsWith('<p') ||
    xml.startsWith('<subtitle') ||
    xml.startsWith('<cite') ||
    xml.startsWith('<empty-line') ||
    xml.startsWith('<table') ||
    xml.startsWith('<poem')
  );
}

function normalizeSectionBlocks(blocks: string[]): string[] {
  if (blocks.length === 0) {
    return ['<empty-line/>'];
  }

  const leadingImageCount = isFb2ImageTag(blocks[0]) ? 1 : 0;
  const rest = blocks.slice(leadingImageCount);

  if (rest.length === 0 || !isAllowedFirstSectionElement(rest[0])) {
    return [...blocks.slice(0, leadingImageCount), '<empty-line/>', ...rest];
  }

  return blocks;
}

function indentLines(xml: string, level: number): string {
  const prefix = '  '.repeat(level);

  return xml
    .split('\n')
    .map((line) => (line.length > 0 ? `${prefix}${line}` : line))
    .join('\n');
}

function renderTitle(text: string, level: number): string {
  const indent = '  '.repeat(level);
  const inner = '  '.repeat(level + 1);

  return `${indent}<title>
${inner}<p>${escapeXml(text.trim() || 'Untitled')}</p>
${indent}</title>`;
}

async function renderFileSection(
  file: BookFile,
  binaries: BinaryStore,
  level: number,
): Promise<string> {
  const indent = '  '.repeat(level);
  const title = file.name.trim() || 'Untitled';
  const blocks = normalizeSectionBlocks(
    await markdownToFb2Blocks(file.content, binaries, title),
  );
  const body = `\n${indentLines(blocks.join('\n'), level + 1)}`;

  return `${indent}<section>
${renderTitle(title, level + 1)}${body}
${indent}</section>`;
}

async function renderFolderSection(
  folder: BookFolder,
  binaries: BinaryStore,
  level: number,
): Promise<string> {
  const indent = '  '.repeat(level);
  const title = folder.name.trim() || 'Untitled';
  const children = getOrderedEntries(folder.files, folder.folders);
  const childXml: string[] = [];

  for (const entry of children) {
    childXml.push(
      entry.kind === 'file'
        ? await renderFileSection(entry.file, binaries, level + 1)
        : await renderFolderSection(entry.folder, binaries, level + 1),
    );
  }

  const body =
    childXml.length > 0
      ? `\n${childXml.join('\n')}`
      : `\n${indentLines('<empty-line/>', level + 1)}`;

  return `${indent}<section>
${renderTitle(title, level + 1)}${body}
${indent}</section>`;
}

function formatDocumentDate(date: Date): { value: string; text: string } {
  const value = date.toISOString().slice(0, 10);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear());

  return {
    value,
    text: `${day}.${month}.${year}`,
  };
}

function renderBinaries(binaries: Fb2Binary[]): string {
  if (binaries.length === 0) {
    return '';
  }

  return `\n${binaries
    .map((binary) => {
      const data = indentLines(wrapBase64(binary.base64), 2);
      return `  <binary id="${escapeXml(binary.id)}" content-type="${escapeXml(binary.contentType)}">
${data}
  </binary>`;
    })
    .join('\n')}`;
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

export interface Fb2ExportOptions {
  includeCover?: boolean;
}

export const DEFAULT_FB2_EXPORT_OPTIONS: Required<Fb2ExportOptions> = {
  includeCover: true,
};

export async function buildFb2Xml(
  book: BookStructure,
  options: Fb2ExportOptions = {},
): Promise<string> {
  const { includeCover } = {
    ...DEFAULT_FB2_EXPORT_OPTIONS,
    ...options,
  };

  if (countFiles(book.files, book.folders) === 0) {
    throw new Error('Add at least one file before generating an FB2.');
  }

  if (!book.bookName.trim()) {
    throw new Error('Enter a book name before generating an FB2.');
  }

  const bookTitle = book.bookName.trim();
  const creator = book.creator?.trim() || PROGRAM_NAME;
  const language = detectBookLanguage(book);
  const createdAt = formatDocumentDate(new Date());
  const documentId = crypto.randomUUID();
  const binaries: BinaryStore = {
    items: [],
    usedIds: new Set<string>(),
  };

  let coverpageXml = '';

  if (includeCover && book.image) {
    try {
      const cover = await normalizeFb2Image(book.image);
      const coverId = addBinary(binaries, 'cover', cover);
      coverpageXml = `
      <coverpage>
        <image l:href="#${escapeXml(coverId)}"/>
      </coverpage>`;
    } catch {
      throw new Error('Failed to include the cover image in the FB2 file.');
    }
  }

  const sections: string[] = [];

  for (const entry of getOrderedEntries(book.files, book.folders)) {
    sections.push(
      entry.kind === 'file'
        ? await renderFileSection(entry.file, binaries, 2)
        : await renderFolderSection(entry.folder, binaries, 2),
    );
  }

  const titleInfoAuthor = renderAuthorXml(creator, '      ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<FictionBook xmlns="${FB2_NS}" xmlns:l="${XLINK_NS}">
  <stylesheet type="text/css">body &gt; section, section section { page-break-before: always; }</stylesheet>
  <description>
    <title-info>
      <genre>${DEFAULT_GENRE}</genre>
${titleInfoAuthor}
      <book-title>${escapeXml(bookTitle)}</book-title>${coverpageXml}
      <lang>${escapeXml(language)}</lang>
    </title-info>
    <document-info>
      <author>
        <nickname>${escapeXml(PROGRAM_NAME)}</nickname>
      </author>
      <program-used>${escapeXml(PROGRAM_NAME)}</program-used>
      <date value="${createdAt.value}">${createdAt.text}</date>
      <id>${escapeXml(documentId)}</id>
      <version>1.0</version>
    </document-info>
  </description>
  <body>
${renderTitle(bookTitle, 2)}
${sections.join('\n')}
  </body>${renderBinaries(binaries.items)}
</FictionBook>
`;
}

export async function generateFb2(
  book: BookStructure,
  options: Fb2ExportOptions = {},
): Promise<void> {
  const xml = await buildFb2Xml(book, options);
  const bookTitle = book.bookName.trim();
  const blob = new Blob([xml], {
    type: 'application/x-fictionbook+xml;charset=utf-8',
  });

  downloadBlob(blob, `${slugify(bookTitle) || 'book'}.fb2`);
}
