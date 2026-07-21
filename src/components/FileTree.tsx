import { useEffect, useRef, useState } from 'react';
import type { BookFile, BookFolder, FileLocation } from '../types/book';

interface FileTreeProps {
  folders: BookFolder[];
  rootFiles: BookFile[];
  selectedFile: FileLocation | null;
  onSelectFile: (location: FileLocation) => void;
  onAddFile: (folderId?: string) => void;
  onAddFolder: (parentFolderId?: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDeleteFolder: (folderId: string) => void;
}

interface FolderNodeProps {
  folder: BookFolder;
  selectedFile: FileLocation | null;
  onSelectFile: (location: FileLocation) => void;
  onAddFile: (folderId: string) => void;
  onAddFolder: (parentFolderId: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDeleteFolder: (folderId: string) => void;
}

function isSameLocation(a: FileLocation | null, b: FileLocation): boolean {
  if (!a) {
    return false;
  }

  return (
    a.scope === b.scope &&
    a.fileId === b.fileId &&
    a.folderId === b.folderId
  );
}

function closeFolderActionsMenu(target: EventTarget | null): void {
  if (!(target instanceof HTMLElement)) {
    return;
  }

  target.closest('details')?.removeAttribute('open');
}

function FolderNode({
  folder,
  selectedFile,
  onSelectFile,
  onAddFile,
  onAddFolder,
  onRenameFolder,
  onDeleteFolder,
}: FolderNodeProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(folder.name);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftName(folder.name);
  }, [folder.name]);

  useEffect(() => {
    if (!isEditingName) {
      return;
    }

    inputRef.current?.focus();
    inputRef.current?.select();
  }, [isEditingName]);

  const commitName = () => {
    const nextName = draftName.trim();

    setIsEditingName(false);
    setDraftName(nextName || folder.name);

    if (!nextName || nextName === folder.name) {
      return;
    }

    onRenameFolder(folder.id, nextName);
  };

  const cancelEditingName = () => {
    setDraftName(folder.name);
    setIsEditingName(false);
  };

  return (
    <li className="tree-item">
      <div className="tree-item-row is-folder">
        <span className="tree-item-icon">📁</span>
        {isEditingName ? (
          <input
            ref={inputRef}
            type="text"
            className="input-field tree-item-name-input"
            value={draftName}
            onChange={(event) => setDraftName(event.target.value)}
            onClick={(event) => event.stopPropagation()}
            onBlur={commitName}
            onKeyDown={(event) => {
              event.stopPropagation();

              if (event.key === 'Enter') {
                event.preventDefault();
                commitName();
              }

              if (event.key === 'Escape') {
                event.preventDefault();
                cancelEditingName();
              }
            }}
            aria-label="Folder name"
          />
        ) : (
          <span className="tree-item-label">{folder.name}</span>
        )}
        <details className="tree-actions-menu">
          <summary
            className="btn btn-secondary btn-sm tree-actions-trigger"
            onClick={(event) => {
              event.stopPropagation();
            }}
          >
            Actions
          </summary>

          <div className="tree-actions-dropdown">
            <button
              type="button"
              className="tree-actions-item"
              onClick={(event) => {
                event.stopPropagation();
                closeFolderActionsMenu(event.currentTarget);
                setDraftName(folder.name);
                setIsEditingName(true);
              }}
            >
              Rename
            </button>
            <button
              type="button"
              className="tree-actions-item"
              onClick={(event) => {
                event.stopPropagation();
                closeFolderActionsMenu(event.currentTarget);
                onAddFile(folder.id);
              }}
            >
              + File
            </button>
            <button
              type="button"
              className="tree-actions-item"
              onClick={(event) => {
                event.stopPropagation();
                closeFolderActionsMenu(event.currentTarget);
                onAddFolder(folder.id);
              }}
            >
              + Folder
            </button>
            <button
              type="button"
              className="tree-actions-item tree-actions-item-danger"
              onClick={(event) => {
                event.stopPropagation();
                closeFolderActionsMenu(event.currentTarget);

                const shouldDelete = window.confirm(
                  `Delete folder "${folder.name}" and all nested files and folders? This cannot be undone.`,
                );

                if (shouldDelete) {
                  onDeleteFolder(folder.id);
                }
              }}
            >
              Delete folder
            </button>
          </div>
        </details>
      </div>

      <ul className="tree-item-children">
        {folder.folders.map((nestedFolder) => (
          <FolderNode
            key={nestedFolder.id}
            folder={nestedFolder}
            selectedFile={selectedFile}
            onSelectFile={onSelectFile}
            onAddFile={onAddFile}
            onAddFolder={onAddFolder}
            onRenameFolder={onRenameFolder}
            onDeleteFolder={onDeleteFolder}
          />
        ))}

        {folder.files.map((file) => {
          const location: FileLocation = {
            scope: 'folder',
            folderId: folder.id,
            fileId: file.id,
          };

          return (
            <li key={file.id} className="tree-item">
              <div
                className={`tree-item-row ${isSameLocation(selectedFile, location) ? 'is-selected' : ''}`}
                onClick={() => onSelectFile(location)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectFile(location);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <span className="tree-item-icon">📄</span>
                <span className="tree-item-label">{file.name}</span>
                <span className="file-type-badge">{file.type}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </li>
  );
}

export function FileTree({
  folders,
  rootFiles,
  selectedFile,
  onSelectFile,
  onAddFile,
  onAddFolder,
  onRenameFolder,
  onDeleteFolder,
}: FileTreeProps) {
  const rootFileItems = rootFiles.map((file) => {
    const location: FileLocation = {
      scope: 'root',
      fileId: file.id,
    };

    return (
      <li key={file.id} className="tree-item">
        <div
          className={`tree-item-row ${isSameLocation(selectedFile, location) ? 'is-selected' : ''}`}
          onClick={() => onSelectFile(location)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelectFile(location);
            }
          }}
          role="button"
          tabIndex={0}
        >
          <span className="tree-item-icon">📄</span>
          <span className="tree-item-label">{file.name}</span>
          <span className="file-type-badge">{file.type}</span>
        </div>
      </li>
    );
  });

  const rootFolderItems = folders.map((folder) => (
    <FolderNode
      key={folder.id}
      folder={folder}
      selectedFile={selectedFile}
      onSelectFile={onSelectFile}
      onAddFile={onAddFile}
      onAddFolder={onAddFolder}
      onRenameFolder={onRenameFolder}
      onDeleteFolder={onDeleteFolder}
    />
  ));

  return (
    <div className="file-tree">
      {(folders.length > 0 || rootFiles.length > 0) && (
        <ul>
          {rootFileItems}
          {rootFolderItems}
        </ul>
      )}

      {rootFiles.length === 0 && folders.length === 0 && (
        <p className="status-message" style={{ padding: 'var(--space-lg)' }}>
          No files yet. Create a file or folder to get started.
        </p>
      )}
    </div>
  );
}
