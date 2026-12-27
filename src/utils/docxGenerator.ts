import { AlignmentType, ImageRun, PageBreak, Paragraph } from 'docx';
import { MarkdownDocx, Packer } from 'markdown-docx';
import type { TokenizerExtension } from 'marked';
import type { BookFile, BookFolder, BookStructure } from '../types/book';
import { slugify } from './slugify';

type OrderedEntry =
  | {
      kind: 'file';
      file: BookFile;
    }
  | {
      kind: 'folder';
      folder: BookFolder;
    };

type CoverImageType = 'jpg' | 'png' | 'gif' | 'bmp';

interface CoverImage {
  type: CoverImageType;
  data: ArrayBuffer;
  width: number;
  height: number;
}

// Letter page with 1" margins, in CSS pixels at 96dpi.
const COVER_MAX_WIDTH_PX = 620;
const COVER_MAX_HEIGHT_PX = 860;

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

function headingMarkdown(level: number, title: string): string {
  const hashes = '#'.repeat(Math.min(6, Math.max(1, level)));
  const safeTitle = title.replace(/\s+/g, ' ').trim() || 'Untitled';
  return `${hashes} ${safeTitle}`;
}

const PAGE_BREAK_MARKER = '<!-- pagebreak -->';

const pageBreakExtension: TokenizerExtension = {
  name: 'pageBreak',
  level: 'block',
  start(src) {
    const index = src.indexOf(PAGE_BREAK_MARKER);
    return index === -1 ? undefined : index;
  },
  tokenizer(src) {
    const match = new RegExp(`^${PAGE_BREAK_MARKER}(?:\\r?\\n)*`).exec(src);

    if (!match) {
      return undefined;
    }

    return {
      type: 'pageBreak',
      raw: match[0],
    };
  },
};

function withChapterPageBreak(markdown: string): string {
  return `${PAGE_BREAK_MARKER}\n\n${markdown}`;
}

function buildFileMarkdown(file: BookFile, headingLevel: number): string {
  const heading = headingMarkdown(headingLevel, file.name);
  const content = file.content.trim();
  const body = content ? `${heading}\n\n${content}` : heading;

  return withChapterPageBreak(body);
}

function buildFolderMarkdown(folder: BookFolder, headingLevel: number): string {
  const heading = headingMarkdown(headingLevel, folder.name);
  const children = getOrderedEntries(folder.files, folder.folders)
    .map((entry) =>
      entry.kind === 'file'
        ? buildFileMarkdown(entry.file, headingLevel + 1)
        : buildFolderMarkdown(entry.folder, headingLevel + 1),
    )
    .join('\n\n');

  const body = children ? `${heading}\n\n${children}` : heading;
  return withChapterPageBreak(body);
}

function buildBookMarkdown(book: BookStructure): string {
  const bookTitle = book.bookName.trim();
  const body = getOrderedEntries(book.files, book.folders)
    .map((entry) =>
      entry.kind === 'file'
        ? buildFileMarkdown(entry.file, 2)
        : buildFolderMarkdown(entry.folder, 2),
    )
    .join('\n\n');

  return body ? `${headingMarkdown(1, bookTitle)}\n\n${body}` : headingMarkdown(1, bookTitle);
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

function getNativeCoverType(mimeType: string): CoverImageType | null {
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

  if (mime === 'image/bmp') {
    return 'bmp';
  }

  return null;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load the cover image.'));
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

      reject(new Error('Failed to convert the cover image.'));
    }, 'image/png');
  });
}

async function readCoverImage(blob: Blob): Promise<CoverImage> {
  const objectUrl = URL.createObjectURL(blob);

  try {
    const image = await loadHtmlImage(objectUrl);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;

    if (!width || !height) {
      throw new Error('Cover image has invalid dimensions.');
    }

    const nativeType = getNativeCoverType(blob.type);
    if (nativeType) {
      return {
        type: nativeType,
        data: await blob.arrayBuffer(),
        width,
        height,
      };
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Failed to convert the cover image.');
    }

    context.drawImage(image, 0, 0, width, height);
    const pngBlob = await canvasToPngBlob(canvas);

    return {
      type: 'png',
      data: await pngBlob.arrayBuffer(),
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function fitCoverSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(COVER_MAX_WIDTH_PX / width, COVER_MAX_HEIGHT_PX / height);

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function buildCoverPageChildren(cover: Blob): Promise<Paragraph[]> {
  const image = await readCoverImage(cover);
  const size = fitCoverSize(image.width, image.height);

  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new ImageRun({
          type: image.type,
          data: image.data,
          transformation: {
            width: size.width,
            height: size.height,
          },
          altText: {
            name: 'Cover',
            title: 'Cover',
            description: 'Book cover',
          },
        }),
      ],
    }),
    new Paragraph({
      children: [new PageBreak()],
    }),
  ];
}

export async function generateDocx(book: BookStructure): Promise<void> {
  if (countFiles(book.files, book.folders) === 0) {
    throw new Error('Add at least one file before generating a DOCX.');
  }

  if (!book.bookName.trim()) {
    throw new Error('Enter a book name before generating a DOCX.');
  }

  const bookTitle = book.bookName.trim();
  const markdown = buildBookMarkdown(book);
  const converter = new MarkdownDocx(markdown, {
    //@ts-ignore
    extensions: [pageBreakExtension],
    document: {
      title: bookTitle,
      creator: book.creator?.trim() || 'Book Light',
    },
  });

  converter.addBlockRender('pageBreak', () => {
    return new Paragraph({
      children: [new PageBreak()],
    });
  });

  if (book.image) {
    const coverChildren = await buildCoverPageChildren(book.image);
    const originalToSection = converter.toSection.bind(converter);

    converter.toSection = (async () => {
      const children = await originalToSection();
      return [...coverChildren, ...children];
    }) as MarkdownDocx['toSection'];
  }

  const doc = await converter.toDocument();
  const blob = await Packer.toBlob(doc);

  downloadBlob(blob, `${slugify(bookTitle) || 'book'}.docx`);
}
