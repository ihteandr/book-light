import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type EditorView = 'edit' | 'preview' | 'split';

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
}

export function MarkdownEditor({ value, onChange }: MarkdownEditorProps) {
  const [view, setView] = useState<EditorView>('split');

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
              spellCheck={false}
            />
          </div>
        )}

        {(view === 'preview' || view === 'split') && (
          <div className="markdown-pane markdown-pane-preview">
            {value.trim() ? (
              <div className="markdown-preview">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {value}
                </ReactMarkdown>
              </div>
            ) : (
              <p className="markdown-preview-empty">Preview will appear here.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
