export type FileContentType = 'text';

export interface BookFile {
  id: string;
  order: number;
  type: FileContentType;
  name: string;
  content: string;
}

export interface BookFolder {
  id: string;
  order: number;
  name: string;
  folders: BookFolder[];
  files: BookFile[];
}

export interface BookFont {
  id: string;
  name: string;
  fileName: string;
  file: Blob;
}

export interface BookStructure {
  bookName: string;
  creator: string;
  image: Blob | null;
  fonts: BookFont[];
  bodyFontId: string | null;
  headingFontId: string | null;
  folders: BookFolder[];
  files: BookFile[];
}

export type Book = BookStructure;

export interface BookCollection {
  books: Book[];
}

export interface FileLocation {
  scope: 'root' | 'folder';
  folderId?: string;
  fileId: string;
}

export interface EpubSectionContent {
  title: string;
  content: string;
}
