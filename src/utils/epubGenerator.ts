import JSZip from 'jszip';
import MarkdownIt from 'markdown-it';
import type { BookFile, BookFolder, BookFont, BookStructure } from '../types/book';
import {
  DEFAULT_BOOK_FONT_FAMILY,
  getCssFontFormat,
  getFontMediaType,
  getPreviewFontFamilies,
  inferFontExtension,
  quoteCssString,
} from './bookFonts';
import { prepareBookFontBlob } from './sfntFont';
import { slugify } from './slugify';

const markdown = new MarkdownIt({
  breaks: true,
  linkify: true,
  xhtmlOut: true,
});

export interface EpubExportOptions {
  includeTableOfContents?: boolean;
  includeFonts?: boolean;
}

export const DEFAULT_EPUB_EXPORT_OPTIONS: Required<EpubExportOptions> = {
  includeTableOfContents: true,
  includeFonts: true,
};

function buildStylesheet(book: BookStructure, fontAssets: EpubFontAsset[]): string {
  const { bodyFamily, headingFamily } = getPreviewFontFamilies(
    book,
    fontAssets.length > 0,
  );
  const fontFaceRules = fontAssets
    .map(({ font, href }) => {
      const extension = inferFontExtension(font.file, font.fileName);
      const format = getCssFontFormat(extension);

      return `@font-face {
  font-family: ${quoteCssString(font.name)};
  src: url(${quoteCssString(href)}) format(${quoteCssString(format)});
  font-weight: normal;
  font-style: normal;
}`;
    })
    .join('\n\n');

  return `@charset "UTF-8";
@namespace "http://www.w3.org/1999/xhtml";
@namespace epub "http://www.idpf.org/2007/ops";
${fontFaceRules ? `\n${fontFaceRules}\n` : ''}
body {
  margin: 0 auto;
  max-width: 42rem;
  padding: 2rem 1.5rem 4rem;
  color: #161616;
  font-family: ${bodyFamily};
  line-height: 1.6;
}

a {
  color: #0f5d73;
  text-decoration: underline;
}

h1,
h2,
h3,
h4,
h5,
h6 {
  font-family: ${headingFamily};
  line-height: 1.2;
}

h1 {
  font-size: 1.8rem;
  margin-bottom: 1.8rem;
}

h2 {
  font-size: 1.5rem;
  margin-bottom: 1.5rem;
}

h3 {
  font-size: 1.2rem;
  margin-bottom: 1.2rem;
}

h4 {
  font-size: 1rem;
  margin-bottom: 1rem;
}

p,
ul,
ol,
blockquote,
pre,
table,
hr {
  margin: 0.75em 0;
}

ul,
ol {
  padding-left: 1.5rem;
}

li + li {
  margin-top: 0.25em;
}

blockquote {
  margin-left: 0;
  padding-left: 1rem;
  border-left: 0.2rem solid #d1d5db;
  color: #4b5563;
}

code,
pre {
  font-family: ${DEFAULT_BOOK_FONT_FAMILY};
}

code {
  background: #f1f5f9;
  padding: 0.1em 0.35em;
  border-radius: 0.25rem;
}

section + section {
  margin-top: 3rem;
}

.chapter-content > :first-child {
  margin-top: 0;
}

.chapter-content > :last-child {
  margin-bottom: 0;
}

img {
  max-width: 100%;
  height: auto;
}

pre {
  background: #111827;
  color: #f8fafc;
  padding: 1rem;
  border-radius: 0.5rem;
  overflow-x: auto;
}

pre code {
  background: transparent;
  padding: 0;
  color: inherit;
  font-size: 0.75rem;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.75rem;
}

th,
td {
  border: 1px solid #d1d5db;
  padding: 0.5rem 0.75rem;
  text-align: left;
  vertical-align: top;
}

th {
  background: #f8fafc;
}

hr {
  border: 0;
  border-top: 1px solid #d1d5db;
}
`;
}

interface EpubAsset {
  href: string;
  mediaType: string;
  data: ArrayBuffer;
}

interface EpubFontAsset {
  font: BookFont;
  href: string;
  mediaType: string;
  data: ArrayBuffer;
}

interface RenderedFileContent {
  html: string;
  assets: EpubAsset[];
}

interface MarkdownRenderEnv {
  embeddedAssets: EpubAsset[];
  embeddedAssetCount: number;
  assetPrefix: string;
}

type EpubTreeNode = EpubFileNode | EpubFolderNode;

interface EpubFileNode {
  kind: 'file';
  id: string;
  title: string;
  html: string;
  assets: EpubAsset[];
}

interface EpubFolderNode {
  kind: 'folder';
  id: string;
  title: string;
  children: EpubTreeNode[];
}

type OrderedEntry =
  | {
      kind: 'file';
      file: BookFile;
    }
  | {
      kind: 'folder';
      folder: BookFolder;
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

function inferImageExtensionFromMediaType(mediaType: string): string {
  if (mediaType === 'image/jpeg') {
    return 'jpg';
  }

  if (mediaType === 'image/svg+xml') {
    return 'svg';
  }

  const subtype = mediaType.split('/')[1]?.split('+')[0]?.split(';')[0];
  return subtype || 'png';
}

function decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
  const normalized = base64.replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes.buffer;
}

function extractDataUrlImageAsset(src: string, href: string): EpubAsset | null {
  const match = src.match(/^data:([^;,]+)?(?:;[^;,=]+=[^;,]+)*(;base64)?,(.*)$/i);

  if (!match || match[2]?.toLowerCase() !== ';base64') {
    return null;
  }

  const mediaType = (match[1] || 'image/png').toLowerCase();

  if (!mediaType.startsWith('image/')) {
    return null;
  }

  try {
    return {
      href,
      mediaType,
      data: decodeBase64ToArrayBuffer(match[3]),
    };
  } catch {
    return null;
  }
}

function fileToHtmlWithAssets(file: BookFile, assetPrefix: string): RenderedFileContent {
  const env: MarkdownRenderEnv = {
    embeddedAssets: [],
    embeddedAssetCount: 0,
    assetPrefix,
  };
  const body = markdown.render(file.content, env);

  return {
    html: `<div class="chapter-content">${body}</div>`,
    assets: env.embeddedAssets,
  };
}

export function fileToHtmlContent(file: BookFile): string {
  return fileToHtmlWithAssets(file, 'preview').html;
}

function uniqueId(base: string, used: Set<string>): string {
  let candidate = slugify(base) || 'section';
  let index = 1;

  while (used.has(candidate)) {
    candidate = `${slugify(base) || 'section'}-${index}`;
    index += 1;
  }

  used.add(candidate);
  return candidate;
}

export interface FlatChapter {
  id: string;
  title: string;
  html: string;
}

interface EpubManifestItem {
  id: string;
  href: string;
  mediaType: string;
  properties?: string;
}

export function flattenBookChapters(book: BookStructure): FlatChapter[] {
  const tree = buildEpubTree(book);
  const chapters: FlatChapter[] = [];

  const walkNodes = (nodes: EpubTreeNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'file') {
        chapters.push({
          id: node.id,
          title: node.title,
          html: node.html,
        });
        continue;
      }

      walkNodes(node.children);
    }
  };

  walkNodes(tree);

  return chapters;
}

function buildEpubTree(book: BookStructure): EpubTreeNode[] {
  const usedIds = new Set<string>();

  const buildFileNode = (file: BookFile): EpubFileNode => {
    const id = uniqueId(file.name, usedIds);
    const rendered = fileToHtmlWithAssets(file, id);

    return {
      kind: 'file',
      id,
      title: file.name,
      html: rendered.html,
      assets: rendered.assets,
    };
  };

  const buildFolderNode = (folder: BookFolder): EpubFolderNode => ({
    kind: 'folder',
    id: uniqueId(folder.name, usedIds),
    title: folder.name,
    children: getOrderedEntries(folder.files, folder.folders).map((entry) =>
      entry.kind === 'file'
        ? buildFileNode(entry.file)
        : buildFolderNode(entry.folder),
    ),
  });

  return getOrderedEntries(book.files, book.folders).map((entry) =>
    entry.kind === 'file' ? buildFileNode(entry.file) : buildFolderNode(entry.folder),
  );
}

function collectEmbeddedAssets(nodes: EpubTreeNode[]): EpubAsset[] {
  const assets: EpubAsset[] = [];

  const walk = (entries: EpubTreeNode[]) => {
    for (const entry of entries) {
      if (entry.kind === 'file') {
        assets.push(...entry.assets);
      } else {
        walk(entry.children);
      }
    }
  };

  walk(nodes);
  return assets;
}

function countFilesInTree(nodes: EpubTreeNode[]): number {
  return nodes.reduce((total, node) => {
    if (node.kind === 'file') {
      return total + 1;
    }

    return total + countFilesInTree(node.children);
  }, 0);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildContainerXml(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
  <rootfiles>
    <rootfile full-path="EPUB/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;
}

interface EpubContentDocument {
  manifestId: string;
  href: string;
  xhtml: string;
}

function buildXhtmlPage(title: string, body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
  <head>
    <meta charset="utf-8"/>
    <title>${escapeXml(title)}</title>
    <link rel="stylesheet" type="text/css" href="book.css"/>
  </head>
  <body>
${body}
  </body>
</html>`;
}

function buildNodeDocument(node: EpubTreeNode, headingLevel: number): string {
  const titleTag = `h${Math.min(5, headingLevel)}`;
  const heading = `      <${titleTag}>${escapeXml(node.title)}</${titleTag}>`;

  if (node.kind === 'file') {
    return buildXhtmlPage(
      node.title,
      `    <section id="${escapeXml(node.id)}" class="chapter" epub:type="chapter">
${heading}
      ${node.html}
    </section>`,
    );
  }

  return buildXhtmlPage(
    node.title,
    `    <section id="${escapeXml(node.id)}" class="part" epub:type="division">
${heading}
    </section>`,
  );
}

function chapterHref(node: EpubTreeNode): string {
  return `chapter-${node.id}.xhtml`;
}

function collectContentDocuments(nodes: EpubTreeNode[], headingLevel: number): EpubContentDocument[] {
  const documents: EpubContentDocument[] = [];

  const walk = (entries: EpubTreeNode[], level: number) => {
    for (const node of entries) {
      documents.push({
        manifestId: `chapter-${documents.length + 1}`,
        href: chapterHref(node),
        xhtml: buildNodeDocument(node, level),
      });

      if (node.kind === 'folder') {
        walk(node.children, level + 1);
      }
    }
  };

  walk(nodes, headingLevel);
  return documents;
}

function buildTitleDocument(bookTitle: string): string {
  return buildXhtmlPage(
    bookTitle,
    `    <section id="book-title" epub:type="titlepage">
      <h1>${escapeXml(bookTitle)}</h1>
    </section>`,
  );
}

function buildNavItems(nodes: EpubTreeNode[]): string {
  return nodes
    .map((node) => {
      if (node.kind === 'file') {
        return `        <li><a href="${escapeXml(chapterHref(node))}">${escapeXml(node.title)}</a></li>`;
      }

      return `        <li><a href="${escapeXml(chapterHref(node))}">${escapeXml(node.title)}</a>
          <ol>
${buildNavItems(node.children)}
          </ol>
        </li>`;
    })
    .join('\n');
}

function buildNavDocument(nodes: EpubTreeNode[]): string {
  const tocItems = buildNavItems(nodes);

  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
  <head>
    <meta charset="utf-8"/>
    <title>Navigation</title>
  </head>
  <body>
    <nav epub:type="toc" id="toc">
      <h1>Contents</h1>
      <ol>
${tocItems}
      </ol>
    </nav>
  </body>
</html>`;
}

function buildTocDocument(bookTitle: string, nodes: EpubTreeNode[]): string {
  const tocItems = buildNavItems(nodes);

  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
  <head>
    <meta charset="utf-8"/>
    <title>${escapeXml(bookTitle)} - Contents</title>
    <link rel="stylesheet" type="text/css" href="book.css"/>
  </head>
  <body>
    <section id="table-of-contents" epub:type="frontmatter toc">
      <h1>Contents</h1>
      <nav epub:type="toc" id="toc-page">
        <ol>
${tocItems}
        </ol>
      </nav>
    </section>
  </body>
</html>`;
}

function buildNcxNavPoints(nodes: EpubTreeNode[], counter: { value: number }): string {
  return nodes
    .map((node) => {
      counter.value += 1;
      const navPointId = `navpoint-${counter.value}`;
      const childNavPoints = node.kind === 'folder' && node.children.length > 0
        ? `\n${buildNcxNavPoints(node.children, counter)}\n    `
        : '';

      return `    <navPoint id="${navPointId}" playOrder="${counter.value}">
      <navLabel>
        <text>${escapeXml(node.title)}</text>
      </navLabel>
      <content src="${escapeXml(chapterHref(node))}"/>${childNavPoints ? `\n${childNavPoints}` : ''}
    </navPoint>`;
    })
    .join('\n');
}

function getBookCreator(book: BookStructure): string {
  const creator = book.creator?.trim();
  return creator || 'Book Light';
}

function buildNcxDocument(
  uuid: string,
  bookTitle: string,
  creator: string,
  nodes: EpubTreeNode[],
): string {
  const navPoints = buildNcxNavPoints(nodes, { value: 0 });

  return `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="en">
  <head>
    <meta name="dtb:uid" content="${escapeXml(uuid)}"/>
  </head>
  <docTitle>
    <text>${escapeXml(bookTitle)}</text>
  </docTitle>
  <docAuthor>
    <text>${escapeXml(creator)}</text>
  </docAuthor>
  <navMap>
${navPoints}
  </navMap>
</ncx>`;
}

function buildPackageDocument(
  uuid: string,
  bookTitle: string,
  creator: string,
  modifiedAt: string,
  manifestItems: EpubManifestItem[],
  spineItemRefs: string[],
): string {
  const manifest = manifestItems
    .map((item) => {
      const properties = item.properties ? ` properties="${item.properties}"` : '';
      return `    <item id="${item.id}" href="${item.href}" media-type="${item.mediaType}"${properties}/>`;
    })
    .join('\n');

  const spine = spineItemRefs
    .map((idref) => `    <itemref idref="${idref}"/>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">${escapeXml(uuid)}</dc:identifier>
    <dc:title>${escapeXml(bookTitle)}</dc:title>
    <dc:language>en</dc:language>
    <dc:creator>${escapeXml(creator)}</dc:creator>
    <meta property="dcterms:modified">${escapeXml(modifiedAt)}</meta>
  </metadata>
  <manifest>
${manifest}
  </manifest>
  <spine toc="ncx">
${spine}
  </spine>
</package>`;
}

function inferCoverExtension(blob: Blob): string {
  const mediaType = blob.type.toLowerCase();

  if (mediaType === 'image/jpeg') {
    return 'jpg';
  }

  if (mediaType === 'image/svg+xml') {
    return 'svg';
  }

  const subtype = mediaType.split('/')[1];
  return subtype || 'png';
}

async function buildCoverAsset(image: Blob): Promise<EpubAsset> {
  const extension = inferCoverExtension(image);
  const href = `cover.${extension}`;

  return {
    href,
    mediaType: image.type || 'image/png',
    data: await image.arrayBuffer(),
  };
}

async function buildFontAssets(fonts: BookFont[]): Promise<EpubFontAsset[]> {
  const usedHrefs = new Set<string>();
  const assets: EpubFontAsset[] = [];

  for (const font of fonts) {
    const extension = inferFontExtension(font.file, font.fileName);
    const baseName = slugify(font.name) || 'font';
    let href = `fonts/${baseName}.${extension}`;
    let index = 1;

    while (usedHrefs.has(href)) {
      href = `fonts/${baseName}-${index}.${extension}`;
      index += 1;
    }

    usedHrefs.add(href);
    const prepared = await prepareBookFontBlob(font.file, font.fileName);
    assets.push({
      font,
      href,
      mediaType: getFontMediaType(prepared, font.fileName),
      data: await prepared.arrayBuffer(),
    });
  }

  return assets;
}

const defaultImageRenderer = markdown.renderer.rules.image
  ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

markdown.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const source = token.attrGet('src') || '';
  const renderEnv = env as MarkdownRenderEnv;

  if (source.startsWith('data:') && renderEnv && Array.isArray(renderEnv.embeddedAssets)) {
    const extension = inferImageExtensionFromMediaType(
      (source.match(/^data:([^;,]+)/i)?.[1] || 'image/png').toLowerCase(),
    );
    const nextIndex = renderEnv.embeddedAssetCount + 1;
    const href = `images/${renderEnv.assetPrefix}-${nextIndex}.${extension}`;
    const asset = extractDataUrlImageAsset(source, href);

    if (asset) {
      renderEnv.embeddedAssetCount = nextIndex;
      renderEnv.embeddedAssets.push(asset);
      token.attrSet('src', href);
    }
  }

  const image = defaultImageRenderer(tokens, idx, options, env, self);
  const caption = token.content.trim();

  if (!caption) {
    return image;
  }

  return `<figure>${image}</figure>`;
};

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

export async function generateEpub(
  book: BookStructure,
  options: EpubExportOptions = {},
): Promise<void> {
  const includeTableOfContents =
    options.includeTableOfContents ??
    DEFAULT_EPUB_EXPORT_OPTIONS.includeTableOfContents;
  const includeFonts =
    options.includeFonts ?? DEFAULT_EPUB_EXPORT_OPTIONS.includeFonts;
  const tree = buildEpubTree(book);

  if (countFilesInTree(tree) === 0) {
    throw new Error('Add at least one file before generating an EPUB.');
  }

  if (!book.bookName.trim()) {
    throw new Error('Enter a book name before generating an EPUB.');
  }

  const bookTitle = book.bookName.trim();
  const creator = getBookCreator(book);
  const uuid = `urn:uuid:${crypto.randomUUID()}`;
  const modifiedAt = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const zip = new JSZip();
  const coverAsset = book.image ? await buildCoverAsset(book.image) : null;
  const fontAssets = includeFonts
    ? await buildFontAssets(book.fonts ?? [])
    : [];
  const embeddedAssets = collectEmbeddedAssets(tree);
  const manifestItems: EpubManifestItem[] = [];

  if (includeTableOfContents) {
    manifestItems.push({
      id: 'toc-page',
      href: 'toc.xhtml',
      mediaType: 'application/xhtml+xml',
    });
  }

  const contentDocuments = collectContentDocuments(tree, 1);

  manifestItems.push(
    {
      id: 'book-title',
      href: 'title.xhtml',
      mediaType: 'application/xhtml+xml',
    },
    ...contentDocuments.map((document) => ({
      id: document.manifestId,
      href: document.href,
      mediaType: 'application/xhtml+xml',
    })),
    {
      id: 'nav',
      href: 'nav.xhtml',
      mediaType: 'application/xhtml+xml',
      properties: 'nav',
    },
    {
      id: 'ncx',
      href: 'toc.ncx',
      mediaType: 'application/x-dtbncx+xml',
    },
    {
      id: 'css',
      href: 'book.css',
      mediaType: 'text/css',
    },
  );

  if (coverAsset) {
    manifestItems.push({
      id: 'cover',
      href: coverAsset.href,
      mediaType: coverAsset.mediaType,
      properties: 'cover-image',
    });
  }

  fontAssets.forEach((asset, index) => {
    manifestItems.push({
      id: `font-${index + 1}`,
      href: asset.href,
      mediaType: asset.mediaType,
    });
  });

  embeddedAssets.forEach((asset, index) => {
    manifestItems.push({
      id: `img-${index + 1}`,
      href: asset.href,
      mediaType: asset.mediaType,
    });
  });

  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.folder('META-INF')?.file('container.xml', buildContainerXml());

  const epubFolder = zip.folder('EPUB');

  if (!epubFolder) {
    throw new Error('Failed to create EPUB archive structure.');
  }

  const spineItemRefs = [
    ...(includeTableOfContents ? ['toc-page'] : []),
    'book-title',
    ...contentDocuments.map((document) => document.manifestId),
  ];

  epubFolder.file(
    'content.opf',
    buildPackageDocument(
      uuid,
      bookTitle,
      creator,
      modifiedAt,
      manifestItems,
      spineItemRefs,
    ),
  );

  if (includeTableOfContents) {
    epubFolder.file('toc.xhtml', buildTocDocument(bookTitle, tree));
  }

  epubFolder.file('title.xhtml', buildTitleDocument(bookTitle));
  contentDocuments.forEach((document) => {
    epubFolder.file(document.href, document.xhtml);
  });
  epubFolder.file('nav.xhtml', buildNavDocument(tree));
  epubFolder.file('toc.ncx', buildNcxDocument(uuid, bookTitle, creator, tree));
  epubFolder.file('book.css', buildStylesheet(book, fontAssets));

  if (coverAsset) {
    epubFolder.file(coverAsset.href, coverAsset.data);
  }

  fontAssets.forEach((asset) => {
    epubFolder.file(asset.href, asset.data);
  });

  embeddedAssets.forEach((asset) => {
    epubFolder.file(asset.href, asset.data);
  });

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE',
  });

  downloadBlob(blob, `${slugify(bookTitle) || 'book'}.epub`);
}
