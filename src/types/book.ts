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

export interface BookStructure {
  bookName: string;
  image: Blob | null;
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
