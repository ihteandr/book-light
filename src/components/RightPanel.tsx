import type { BookFile } from '../types/book';
import { MarkdownEditor } from './MarkdownEditor';

interface RightPanelProps {
  file: BookFile | null;
  previewBodyFontFamily?: string | null;
  previewHeadingFontFamily?: string | null;
  onNameChange: (name: string) => void;
  onContentChange: (content: string) => void;
  onDeleteFile: () => void;
}

export function RightPanel({
  file,
  previewBodyFontFamily,
  previewHeadingFontFamily,
  onNameChange,
  onContentChange,
  onDeleteFile,
}: RightPanelProps) {
  if (!file) {
    return (
      <main className="right-panel">
        <div className="editor-empty">Select a file to edit its content</div>
      </main>
    );
  }

  return (
    <main className="right-panel">
      <header className="panel-header">
        <div className="actions-row" style={{ justifyContent: 'space-between' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <label className="label-text" htmlFor="file-name">
              File name
            </label>
            <input
              id="file-name"
              className="input-field"
              type="text"
              value={file.name}
              onChange={(event) => onNameChange(event.target.value)}
              placeholder="Enter file name"
            />
          </div>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              const shouldDelete = window.confirm(
                `Delete file "${file.name}"? This cannot be undone.`,
              );

              if (shouldDelete) {
                onDeleteFile();
              }
            }}
          >
            Delete file
          </button>
        </div>
      </header>

      <div className="editor-area">
        <MarkdownEditor
          value={file.content}
          onChange={onContentChange}
          previewBodyFontFamily={previewBodyFontFamily}
          previewHeadingFontFamily={previewHeadingFontFamily}
        />
      </div>
    </main>
  );
}
