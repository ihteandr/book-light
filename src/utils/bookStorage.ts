import type { BookCollection, BookStructure } from '../types/book';

const DB_NAME = 'book-light';
const DB_VERSION = 1;
const STORE_NAME = 'book-state';
const LEGACY_BOOK_KEY = 'current';
const BOOKS_KEY = 'books';
const ACTIVE_BOOK_INDEX_KEY = 'active-book-index';
const THEME_KEY = 'theme';

type ThemeName = 'paper' | 'forest' | 'sunset';

function openBookDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Failed to open IndexedDB'));
    };
  });
}

function closeDatabaseAfter(
  database: IDBDatabase,
  request: IDBRequest,
): Promise<void> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      database.close();
      resolve();
    };

    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error('IndexedDB request failed'));
    };
  });
}

export async function saveBooksToIndexedDb(books: BookStructure[]): Promise<void> {
  const database = await openBookDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  const payload: BookCollection = { books };
  const request = store.put(payload, BOOKS_KEY);

  return closeDatabaseAfter(database, request);
}

export async function loadBooksFromIndexedDb(): Promise<BookCollection | null> {
  const database = await openBookDatabase();
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const store = transaction.objectStore(STORE_NAME);
  const request = store.get(BOOKS_KEY);

  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      database.close();
      const value = request.result as BookCollection | undefined;

      if (value && Array.isArray(value.books)) {
        resolve({ books: value.books });
        return;
      }

      void loadLegacyBookFromIndexedDb()
        .then((legacyBook) => {
          if (!legacyBook) {
            resolve(null);
            return;
          }

          resolve({ books: [legacyBook] });
        })
        .catch((error) => {
          reject(error);
        });
    };

    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error('Failed to load book state'));
    };
  });
}

export async function saveActiveBookIndexToIndexedDb(index: number): Promise<void> {
  const database = await openBookDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  const request = store.put(index, ACTIVE_BOOK_INDEX_KEY);

  return closeDatabaseAfter(database, request);
}

export async function loadActiveBookIndexFromIndexedDb(): Promise<number | null> {
  const database = await openBookDatabase();
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const store = transaction.objectStore(STORE_NAME);
  const request = store.get(ACTIVE_BOOK_INDEX_KEY);

  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      database.close();
      const value = request.result;

      if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
        resolve(value);
        return;
      }

      resolve(null);
    };

    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error('Failed to load active book index'));
    };
  });
}

export async function saveThemeToIndexedDb(theme: ThemeName): Promise<void> {
  const database = await openBookDatabase();
  const transaction = database.transaction(STORE_NAME, 'readwrite');
  const store = transaction.objectStore(STORE_NAME);
  const request = store.put(theme, THEME_KEY);

  return closeDatabaseAfter(database, request);
}

export async function loadThemeFromIndexedDb(): Promise<ThemeName | null> {
  const database = await openBookDatabase();
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const store = transaction.objectStore(STORE_NAME);
  const request = store.get(THEME_KEY);

  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      database.close();

      const value = request.result;

      if (value === 'paper' || value === 'forest' || value === 'sunset') {
        resolve(value);
        return;
      }

      resolve(null);
    };

    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error('Failed to load theme state'));
    };
  });
}

async function loadLegacyBookFromIndexedDb(): Promise<BookStructure | null> {
  const database = await openBookDatabase();
  const transaction = database.transaction(STORE_NAME, 'readonly');
  const store = transaction.objectStore(STORE_NAME);
  const request = store.get(LEGACY_BOOK_KEY);

  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      database.close();
      resolve((request.result as BookStructure | undefined) ?? null);
    };

    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error('Failed to load legacy book state'));
    };
  });
}