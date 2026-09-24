import { useRef } from 'react';
import type { BookStructure } from '../types/book';
import {
  DEFAULT_BODY_FONT_ID,
  DEFAULT_BOOK_FONTS,
  FONT_FILE_ACCEPT,
  fontCssFamily,
  isBuiltinBookFontId,
} from '../utils/bookFonts';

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
  const bodyFontId =
    book.bodyFontId &&
    (isBuiltinBookFontId(book.bodyFontId) ||
      fonts.some((font) => font.id === book.bodyFontId))
      ? book.bodyFontId
      : DEFAULT_BODY_FONT_ID;
  const bodyFontName =
    DEFAULT_BOOK_FONTS.find((font) => font.id === bodyFontId)?.name ??
    fonts.find((font) => font.id === bodyFontId)?.name ??
    DEFAULT_BOOK_FONTS[0].name;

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
          Choose SF Mono, Fira Code, Consolas, or monospace. Uploaded fonts are
          added to the same lists.
        </p>

        <div className="book-font-selects">
          <label className="book-font-select-field" htmlFor="body-font">
            <span>Body</span>
            <select
              id="body-font"
              className="input-field"
              style={{ fontFamily: fontCssFamily(bodyFontName) }}
              value={bodyFontId}
              onChange={(event) => onBodyFontChange(event.target.value || null)}
            >
              {DEFAULT_BOOK_FONTS.map((font) => (
                <option
                  key={font.id}
                  value={font.id}
                  style={{ fontFamily: fontCssFamily(font.name) }}
                >
                  {font.name}
                </option>
              ))}
              {fonts.map((font) => (
                <option
                  key={font.id}
                  value={font.id}
                  style={{ fontFamily: fontCssFamily(font.name) }}
                >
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
              {DEFAULT_BOOK_FONTS.map((font) => (
                <option
                  key={font.id}
                  value={font.id}
                  style={{ fontFamily: fontCssFamily(font.name) }}
                >
                  {font.name}
                </option>
              ))}
              {fonts.map((font) => (
                <option
                  key={font.id}
                  value={font.id}
                  style={{ fontFamily: fontCssFamily(font.name) }}
                >
                  {font.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {fonts.length > 0 ? (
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
