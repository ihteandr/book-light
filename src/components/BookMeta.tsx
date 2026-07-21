import { useRef } from 'react';
import type { BookStructure } from '../types/book';

interface BookMetaProps {
  book: BookStructure;
  imagePreviewUrl: string | null;
  onBookNameChange: (name: string) => void;
  onCoverChange: (file: File | null) => void;
}

export function BookMeta({
  book,
  imagePreviewUrl,
  onBookNameChange,
  onCoverChange,
}: BookMetaProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="book-meta">
      <div>
        <label className="label-text" htmlFor="book-name">
          Book name
        </label>
        <input
          id="book-name"
          className="input-field"
          type="text"
          value={book.bookName}
          onChange={(event) => onBookNameChange(event.target.value)}
          placeholder="Enter book title"
        />
      </div>

      <div>
        <span className="label-text">Cover image</span>
        {imagePreviewUrl ? (
          <img
            src={imagePreviewUrl}
            alt="Book cover preview"
            className="cover-preview"
          />
        ) : (
          <div className="cover-placeholder">No cover uploaded</div>
        )}

        <div className="actions-row" style={{ marginTop: 'var(--space-sm)' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            Upload cover
          </button>
          {imagePreviewUrl && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => onCoverChange(null)}
            >
              Remove
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          className="file-input-hidden"
          type="file"
          accept="image/*"
          onChange={(event) => onCoverChange(event.target.files?.[0] ?? null)}
        />
      </div>
    </div>
  );
}
