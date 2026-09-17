import { useState } from 'react';
import { markdownToHtml } from '../utils/markdown';

type EditorView = 'edit' | 'preview' | 'split';

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  previewBodyFontFamily?: string | null;
  previewHeadingFontFamily?: string | null;
}

export function MarkdownEditor({
  value,
  onChange,
  previewBodyFontFamily,
  previewHeadingFontFamily,
}: MarkdownEditorProps) {
  const [view, setView] = useState<EditorView>('split');
  const previewStyle =
    previewBodyFontFamily || previewHeadingFontFamily
      ? {
          fontFamily: previewBodyFontFamily ?? undefined,
          ['--book-font-body' as string]: previewBodyFontFamily ?? undefined,
          ['--book-font-heading' as string]:
            previewHeadingFontFamily ?? previewBodyFontFamily ?? undefined,
        }
      : undefined;

  return (
    <div className="markdown-editor">
      <div className="markdown-toolbar">
        <div className="markdown-view-tabs">
          <button
            type="button"
            className={`btn btn-sm ${view === 'edit' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setView('edit')}
          >
            Edit
          </button>
          <button
            type="button"
            className={`btn btn-sm ${view === 'split' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setView('split')}
          >
            Split
          </button>
          <button
            type="button"
            className={`btn btn-sm ${view === 'preview' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setView('preview')}
          >
            Preview
          </button>
        </div>
        <span className="panel-subtitle">Markdown (.md)</span>
      </div>

      <div
        className={`markdown-panes ${view === 'split' ? 'is-split' : view === 'edit' ? 'is-edit-only' : 'is-preview-only'}`}
      >
        {(view === 'edit' || view === 'split') && (
          <div className="markdown-pane markdown-pane-source">
            <textarea
              className="textarea-field markdown-source"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              placeholder={'# Chapter title\n\nWrite **markdown** here.\n\n- List item\n- Another item\n\n```js\nconst hello = "world";\n```'}
              spellCheck={true}
            />
          </div>
        )}

        {(view === 'preview' || view === 'split') && (
          <div className="markdown-pane markdown-pane-preview">
            {previewBodyFontFamily || previewHeadingFontFamily ? (
              <style
                key={`${previewBodyFontFamily}|${previewHeadingFontFamily}`}
                dangerouslySetInnerHTML={{
                  __html: `.markdown-preview {
  font-family: ${previewBodyFontFamily ?? 'inherit'} !important;
}
.markdown-preview h1,
.markdown-preview h2,
.markdown-preview h3,
.markdown-preview h4,
.markdown-preview h5,
.markdown-preview h6 {
  font-family: ${previewHeadingFontFamily ?? previewBodyFontFamily ?? 'inherit'} !important;
}
.markdown-preview code,
.markdown-preview kbd,
.markdown-preview pre,
.markdown-preview samp {
  font-family: var(--font-family-mono) !important;
}`,
                }}
              />
            ) : null}
            {value.trim() ? (
              <div
                className="markdown-preview"
                style={previewStyle}
                dangerouslySetInnerHTML={{ __html: markdownToHtml(value) }}
              />
            ) : (
              <p className="markdown-preview-empty">Preview will appear here.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
