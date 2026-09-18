import { useRef } from 'react';
import type { BookStructure } from '../types/book';
import { FONT_FILE_ACCEPT } from '../utils/bookFonts';

interface BookMetaProps {
  book: BookStructure;
  imagePreviewUrl: string | null;
  onBookNameChange: (name: string) => void;
  onCreatorChange: (creator: string) => void;
  onCoverChange: (file: File | null) => void;
  onAddFonts: (files: File[]) => void;
  onRemoveFont: (fontId: string) => void;
  onBodyFontChange: (fontId: string | null) => void;
  onHeadingFontChange: (fontId: string | null) => void;
}

export function BookMeta({
  book,
  imagePreviewUrl,
  onBookNameChange,
  onCreatorChange,
  onCoverChange,
  onAddFonts,
  onRemoveFont,
  onBodyFontChange,
  onHeadingFontChange,
}: BookMetaProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);
  const fonts = book.fonts ?? [];
  const bodyFontId = book.bodyFontId ?? fonts[0]?.id ?? '';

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
        <label className="label-text" htmlFor="book-creator">
          Creator
        </label>
        <input
          id="book-creator"
          className="input-field"
          type="text"
          value={book.creator ?? ''}
          onChange={(event) => onCreatorChange(event.target.value)}
          placeholder="Author or creator name"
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
          onChange={(event) => {
            onCoverChange(event.target.files?.[0] ?? null);
            event.target.value = '';
          }}
        />
      </div>

      <div>
        <span className="label-text">Book fonts</span>
        <p className="book-fonts-hint">
          Uploaded fonts are used in chapter preview and the exported EPUB.
        </p>

        {fonts.length > 0 ? (
          <>
            <div className="book-font-selects">
              <label className="book-font-select-field" htmlFor="body-font">
                <span>Body</span>
                <select
                  id="body-font"
                  className="input-field"
                  value={bodyFontId}
                  onChange={(event) => onBodyFontChange(event.target.value || null)}
                >
                  {fonts.map((font) => (
                    <option key={font.id} value={font.id}>
                      {font.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="book-font-select-field" htmlFor="heading-font">
                <span>Headings</span>
                <select
                  id="heading-font"
                  className="input-field"
                  value={book.headingFontId ?? ''}
                  onChange={(event) =>
                    onHeadingFontChange(event.target.value || null)
                  }
                >
                  <option value="">Same as body</option>
                  {fonts.map((font) => (
                    <option key={font.id} value={font.id}>
                      {font.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <ul className="book-fonts-list">
              {fonts.map((font) => (
                <li key={font.id} className="book-font-item">
                  <div className="book-font-item-copy">
                    <span
                      className="book-font-item-name"
                      style={{ fontFamily: `"${font.name}"` }}
                    >
                      {font.name}
                    </span>
                    <span className="book-font-item-file">{font.fileName}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => onRemoveFont(font.id)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="cover-placeholder">No fonts uploaded</div>
        )}

        <div className="actions-row" style={{ marginTop: 'var(--space-sm)' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fontInputRef.current?.click()}
          >
            Upload fonts
          </button>
        </div>

        <input
          ref={fontInputRef}
          className="file-input-hidden"
          type="file"
          accept={FONT_FILE_ACCEPT}
          multiple
          onChange={(event) => {
            onAddFonts(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
      </div>
    </div>
  );
}
