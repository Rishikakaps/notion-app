import React, { useState, useRef, useEffect } from 'react';
import { FolderPlus, Check, Pin, PinOff } from 'lucide-react';
import { useSidebarOrg } from '../../context/SidebarOrgContext';

// Flatten the folder tree into a depth-annotated list for the picker
const flattenFolders = (folders, parentId = null, depth = 0) => {
  return folders
    .filter(f => f.parent_folder_id === parentId)
    .flatMap(f => [{ ...f, depth }, ...flattenFolders(folders, f.id, depth + 1)]);
};

const AddToFolderMenu = ({ page, onClose, anchorRef }) => {
  const { folders, folderItems, addToFolder, removeFromFolder, isPinned, togglePin } = useSidebarOrg();
  const ref = useRef(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const { createFolder } = useSidebarOrg();

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  const flatFolders = flattenFolders(folders.filter(f => f.kind === 'custom'));
  const pageFolderIds = new Set(folderItems.filter(fi => fi.page_id === page.id).map(fi => fi.folder_id));
  const pinned = isPinned(page.id);

  const handleToggleFolder = async (folderId) => {
    if (pageFolderIds.has(folderId)) {
      await removeFromFolder(folderId, page.id);
    } else {
      await addToFolder(folderId, page.id, page);
    }
  };

  const handleCreateAndAdd = async () => {
    const name = newName.trim();
    if (!name) return;
    const folder = await createFolder(name, null, '📁');
    await addToFolder(folder.id, page.id, page);
    setNewName('');
    setCreating(false);
  };

  return (
    <div ref={ref}
      className="absolute z-50 w-56 bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 shadow-xl overflow-hidden">
      {/* Pin toggle */}
      <button
        onClick={() => togglePin(page.id, page, !pinned)}
        className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800 text-left border-b border-gray-100 dark:border-gray-800 transition-colors"
      >
        {pinned ? <PinOff size={13} className="text-gray-400" /> : <Pin size={13} className="text-gray-400" />}
        <span className="text-gray-700 dark:text-gray-300">{pinned ? 'Unpin' : 'Pin to top'}</span>
      </button>

      {/* Folder list */}
      <div className="max-h-48 overflow-y-auto py-1">
        <p className="px-3 py-1 text-[10px] uppercase tracking-wide text-gray-400 font-medium">Add to folder</p>
        {flatFolders.length === 0 && !creating && (
          <p className="px-3 py-2 text-xs text-gray-400">No folders yet</p>
        )}
        {flatFolders.map(f => (
          <button key={f.id} onClick={() => handleToggleFolder(f.id)}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800 text-left transition-colors"
            style={{ paddingLeft: `${12 + f.depth * 14}px` }}>
            <span>{f.icon}</span>
            <span className="flex-1 truncate text-gray-700 dark:text-gray-300">{f.name}</span>
            {pageFolderIds.has(f.id) && <Check size={12} className="text-blue-500 shrink-0" />}
          </button>
        ))}
      </div>

      {/* Create new folder inline */}
      <div className="border-t border-gray-100 dark:border-gray-800 p-2">
        {creating ? (
          <input
            autoFocus
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleCreateAndAdd(); if (e.key === 'Escape') setCreating(false); }}
            onBlur={() => { if (newName.trim()) handleCreateAndAdd(); else setCreating(false); }}
            placeholder="Folder name..."
            className="w-full text-sm border border-blue-300 rounded px-2 py-1 outline-none bg-transparent text-gray-700 dark:text-gray-300"
          />
        ) : (
          <button onClick={() => setCreating(true)}
            className="w-full flex items-center gap-1.5 text-xs text-blue-500 hover:text-blue-600 px-1">
            <FolderPlus size={12} /> New folder
          </button>
        )}
      </div>
    </div>
  );
};

export default AddToFolderMenu;
