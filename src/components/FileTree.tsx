import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { BookFile, BookFolder, FileLocation } from '../types/book';

type TreeNodeKind = 'file' | 'folder';

interface DragItem {
  nodeKind: TreeNodeKind;
  id: string;
  parentFolderId?: string;
}

type TreeEntry =
  | {
      kind: 'file';
      file: BookFile;
    }
  | {
      kind: 'folder';
      folder: BookFolder;
    };

interface FileTreeProps {
  folders: BookFolder[];
  rootFiles: BookFile[];
  selectedFile: FileLocation | null;
  onSelectFile: (location: FileLocation) => void;
  onAddFile: (folderId?: string) => void;
  onAddFolder: (parentFolderId?: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onReorderRootItems: (fromItemId: string, toItemId: string) => void;
  onReorderFolderItems: (
    folderId: string,
    fromItemId: string,
    toItemId: string,
  ) => void;
  onDeleteFolder: (folderId: string) => void;
}

interface FolderNodeProps {
  folder: BookFolder;
  parentFolderId?: string;
  isExpanded: boolean;
  isFolderExpanded: (folderId: string) => boolean;
  onToggleExpand: (folderId: string) => void;
  selectedFile: FileLocation | null;
  onSelectFile: (location: FileLocation) => void;
  onAddFile: (folderId: string) => void;
  onAddFolder: (parentFolderId: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDragStartItem: (event: DragEvent<HTMLElement>, item: DragItem) => void;
  onDragOverItem: (event: DragEvent<HTMLElement>, target: DragItem) => void;
  onDragLeaveItem: (target: DragItem) => void;
  onDropOnItem: (event: DragEvent<HTMLElement>, target: DragItem) => void;
  onDragEnd: () => void;
  isDraggingItem: (item: DragItem) => boolean;
  isDragOverItem: (item: DragItem) => boolean;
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

function getDragItemKey(item: DragItem): string {
  return `${item.nodeKind}:${item.parentFolderId ?? 'root'}:${item.id}`;
}

function isSameDragScope(a: DragItem, b: DragItem): boolean {
  return a.parentFolderId === b.parentFolderId;
}

function getOrderedEntries(files: BookFile[], folders: BookFolder[]): TreeEntry[] {
  const entries: TreeEntry[] = [
    ...files.map((file) => ({ kind: 'file' as const, file })),
    ...folders.map((folder) => ({ kind: 'folder' as const, folder })),
  ];

  return entries.sort((a, b) => {
    const aOrder = a.kind === 'file' ? a.file.order : a.folder.order;
    const bOrder = b.kind === 'file' ? b.file.order : b.folder.order;
    return aOrder - bOrder;
  });
}

function FolderNode({
  folder,
  parentFolderId,
  isExpanded,
  isFolderExpanded,
  onToggleExpand,
  selectedFile,
  onSelectFile,
  onAddFile,
  onAddFolder,
  onRenameFolder,
  onDragStartItem,
  onDragOverItem,
  onDragLeaveItem,
  onDropOnItem,
  onDragEnd,
  isDraggingItem,
  isDragOverItem,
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

  const folderDragItem: DragItem = parentFolderId
    ? {
        nodeKind: 'folder',
        parentFolderId,
        id: folder.id,
      }
    : {
        nodeKind: 'folder',
        id: folder.id,
      };

  return (
    <li className="tree-item">
      <div
        className={`tree-item-row is-folder ${isDraggingItem(folderDragItem) ? 'is-dragging' : ''} ${isDragOverItem(folderDragItem) ? 'is-drag-over' : ''}`}
        draggable={!isEditingName}
        onDragStart={(event) => onDragStartItem(event, folderDragItem)}
        onDragOver={(event) => onDragOverItem(event, folderDragItem)}
        onDragLeave={() => onDragLeaveItem(folderDragItem)}
        onDrop={(event) => onDropOnItem(event, folderDragItem)}
        onDragEnd={onDragEnd}
      >
        <button
          type="button"
          className="tree-folder-toggle"
          onMouseDown={(event) => {
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.stopPropagation();
            onToggleExpand(folder.id);
          }}
          aria-label={isExpanded ? `Collapse ${folder.name}` : `Expand ${folder.name}`}
          title={isExpanded ? 'Collapse folder' : 'Expand folder'}
        >
          {isExpanded ? '-' : '+'}
        </button>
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

      {isExpanded && (
        <ul className="tree-item-children">
          {getOrderedEntries(folder.files, folder.folders).map((entry) => {
            if (entry.kind === 'folder') {
              return (
                <FolderNode
                  key={entry.folder.id}
                  folder={entry.folder}
                  parentFolderId={folder.id}
                  isExpanded={isFolderExpanded(entry.folder.id)}
                  isFolderExpanded={isFolderExpanded}
                  onToggleExpand={onToggleExpand}
                  selectedFile={selectedFile}
                  onSelectFile={onSelectFile}
                  onAddFile={onAddFile}
                  onAddFolder={onAddFolder}
                  onRenameFolder={onRenameFolder}
                  onDragStartItem={onDragStartItem}
                  onDragOverItem={onDragOverItem}
                  onDragLeaveItem={onDragLeaveItem}
                  onDropOnItem={onDropOnItem}
                  onDragEnd={onDragEnd}
                  isDraggingItem={isDraggingItem}
                  isDragOverItem={isDragOverItem}
                  onDeleteFolder={onDeleteFolder}
                />
              );
            }

            const location: FileLocation = {
              scope: 'folder',
              folderId: folder.id,
              fileId: entry.file.id,
            };

            const fileDragItem: DragItem = {
              nodeKind: 'file',
              parentFolderId: folder.id,
              id: entry.file.id,
            };

            return (
              <li key={entry.file.id} className="tree-item">
                <div
                  className={`tree-item-row ${isSameLocation(selectedFile, location) ? 'is-selected' : ''} ${isDraggingItem(fileDragItem) ? 'is-dragging' : ''} ${isDragOverItem(fileDragItem) ? 'is-drag-over' : ''}`}
                  onClick={() => onSelectFile(location)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelectFile(location);
                    }
                  }}
                  draggable
                  onDragStart={(event) => onDragStartItem(event, fileDragItem)}
                  onDragOver={(event) => onDragOverItem(event, fileDragItem)}
                  onDragLeave={() => onDragLeaveItem(fileDragItem)}
                  onDrop={(event) => onDropOnItem(event, fileDragItem)}
                  onDragEnd={onDragEnd}
                  role="button"
                  tabIndex={0}
                >
                  <span className="tree-item-icon">📄</span>
                  <span className="tree-item-label">{entry.file.name}</span>
                  <span className="file-type-badge">{entry.file.type}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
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
  onReorderRootItems,
  onReorderFolderItems,
  onDeleteFolder,
}: FileTreeProps) {
  const [dragItem, setDragItem] = useState<DragItem | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [collapsedFolderIds, setCollapsedFolderIds] = useState<Set<string>>(
    () => new Set(),
  );

  const handleToggleFolder = (folderId: string) => {
    setCollapsedFolderIds((current) => {
      const next = new Set(current);

      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }

      return next;
    });
  };

  const isDropAllowed = (target: DragItem): boolean => {
    if (!dragItem) {
      return false;
    }

    if (!isSameDragScope(dragItem, target)) {
      return false;
    }

    return dragItem.id !== target.id;
  };

  const clearDragState = () => {
    setDragItem(null);
    setDragOverKey(null);
  };

  const handleDragStartItem = (event: DragEvent<HTMLElement>, item: DragItem) => {
    event.stopPropagation();
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', item.id);
    setDragItem(item);
  };

  const handleDragOverItem = (
    event: DragEvent<HTMLElement>,
    target: DragItem,
  ) => {
    if (!isDropAllowed(target)) {
      return;
    }

    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDragOverKey(getDragItemKey(target));
  };

  const handleDragLeaveItem = (target: DragItem) => {
    if (dragOverKey === getDragItemKey(target)) {
      setDragOverKey(null);
    }
  };

  const handleDropOnItem = (event: DragEvent<HTMLElement>, target: DragItem) => {
    event.preventDefault();

    if (!dragItem || !isDropAllowed(target)) {
      clearDragState();
      return;
    }

    if (target.parentFolderId) {
      onReorderFolderItems(target.parentFolderId, dragItem.id, target.id);
    } else {
      onReorderRootItems(dragItem.id, target.id);
    }

    clearDragState();
  };

  const isDraggingItem = (item: DragItem): boolean => {
    return dragItem ? getDragItemKey(dragItem) === getDragItemKey(item) : false;
  };

  const isDragOverItem = (item: DragItem): boolean => {
    return dragOverKey === getDragItemKey(item);
  };

  const rootEntries = getOrderedEntries(rootFiles, folders);

  return (
    <div className="file-tree">
      {(folders.length > 0 || rootFiles.length > 0) && (
        <ul>
          {rootEntries.map((entry) => {
            if (entry.kind === 'folder') {
              return (
                <FolderNode
                  key={entry.folder.id}
                  folder={entry.folder}
                  isExpanded={!collapsedFolderIds.has(entry.folder.id)}
                  isFolderExpanded={(folderId) => !collapsedFolderIds.has(folderId)}
                  onToggleExpand={handleToggleFolder}
                  selectedFile={selectedFile}
                  onSelectFile={onSelectFile}
                  onAddFile={onAddFile}
                  onAddFolder={onAddFolder}
                  onRenameFolder={onRenameFolder}
                  onDragStartItem={handleDragStartItem}
                  onDragOverItem={handleDragOverItem}
                  onDragLeaveItem={handleDragLeaveItem}
                  onDropOnItem={handleDropOnItem}
                  onDragEnd={clearDragState}
                  isDraggingItem={isDraggingItem}
                  isDragOverItem={isDragOverItem}
                  onDeleteFolder={onDeleteFolder}
                />
              );
            }

            const location: FileLocation = {
              scope: 'root',
              fileId: entry.file.id,
            };
            const fileDragItem: DragItem = {
              nodeKind: 'file',
              id: entry.file.id,
            };

            return (
              <li key={entry.file.id} className="tree-item">
                <div
                  className={`tree-item-row ${isSameLocation(selectedFile, location) ? 'is-selected' : ''} ${isDraggingItem(fileDragItem) ? 'is-dragging' : ''} ${isDragOverItem(fileDragItem) ? 'is-drag-over' : ''}`}
                  onClick={() => onSelectFile(location)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelectFile(location);
                    }
                  }}
                  draggable
                  onDragStart={(event) => handleDragStartItem(event, fileDragItem)}
                  onDragOver={(event) => handleDragOverItem(event, fileDragItem)}
                  onDragLeave={() => handleDragLeaveItem(fileDragItem)}
                  onDrop={(event) => handleDropOnItem(event, fileDragItem)}
                  onDragEnd={clearDragState}
                  role="button"
                  tabIndex={0}
                >
                  <span className="tree-item-icon">📄</span>
                  <span className="tree-item-label">{entry.file.name}</span>
                  <span className="file-type-badge">{entry.file.type}</span>
                </div>
              </li>
            );
          })}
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
