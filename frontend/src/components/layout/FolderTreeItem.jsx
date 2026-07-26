import React, { useState, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ChevronRight, ChevronDown, Folder, FolderPlus, Trash2, FileText, Database, X, MoreHorizontal } from 'lucide-react';
import { useSidebarOrg } from '../../context/SidebarOrgContext';

const FolderTreeItem = ({ folder, depth, allFolders, allItems, onCreateSubfolder, onDeleteFolder }) => {
  const [expanded, setExpanded] = useState(true);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(folder.name);
  const [showMenu, setShowMenu] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { renameFolder, removeFromFolder } = useSidebarOrg();

  const childFolders = allFolders.filter(f => f.parent_folder_id === folder.id);
  const items = allItems.filter(fi => fi.folder_id === folder.id);
  const isEmpty = childFolders.length === 0 && items.length === 0;

  const handleRename = async () => {
    setEditing(false);
    const trimmed = name.trim();
    if (trimmed && trimmed !== folder.name) await renameFolder(folder.id, trimmed);
    else setName(folder.name);
  };

  return (
    <div>
      <div
        className="group flex items-center gap-1 px-2 py-1 rounded text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
        style={{ paddingLeft: `${8 + depth * 16}px` }}
        onClick={() => !editing && setExpanded(v => !v)}
      >
        <button className="p-0.5 shrink-0 text-gray-400">
          {!isEmpty ? (expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />) : <span className="w-3 inline-block" />}
        </button>
        <span className="shrink-0 text-xs">{folder.icon}</span>
        {editing ? (
          <input
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            onClick={e => e.stopPropagation()}
            onBlur={handleRename}
            onKeyDown={e => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') { setName(folder.name); setEditing(false); } }}
            className="flex-1 bg-transparent outline-none border-b border-blue-400 text-sm"
          />
        ) : (
          <span className="flex-1 truncate font-medium" onDoubleClick={(e) => { e.stopPropagation(); setEditing(true); }}>
            {folder.name}
          </span>
        )}
        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0">
          <button onClick={(e) => { e.stopPropagation(); onCreateSubfolder(folder.id); }}
            className="p-0.5 text-gray-400 hover:text-blue-500" title="New sub-folder">
            <FolderPlus size={11} />
          </button>
          <button onClick={(e) => { e.stopPropagation(); onDeleteFolder(folder.id); }}
            className="p-0.5 text-gray-400 hover:text-red-500" title="Delete folder">
            <Trash2 size={11} />
          </button>
        </div>
      </div>

      {expanded && (
        <>
          {/* Sub-folders */}
          {childFolders.map(cf => (
            <FolderTreeItem
              key={cf.id}
              folder={cf}
              depth={depth + 1}
              allFolders={allFolders}
              allItems={allItems}
              onCreateSubfolder={onCreateSubfolder}
              onDeleteFolder={onDeleteFolder}
            />
          ))}
          {/* Items in this folder */}
          {items.map(item => {
            const route = item.type === 'database' ? `/databases/${item.page_id}` : `/pages/${item.page_id}`;
            const isActive = location.pathname === route;
            return (
              <div key={item.id}
                className={`group flex items-center gap-1 px-2 py-1 rounded text-sm cursor-pointer
                  ${isActive ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'}`}
                style={{ paddingLeft: `${8 + (depth + 1) * 16}px` }}
                onClick={() => navigate(route)}
              >
                <span className="w-3 inline-block shrink-0" />
                <span className="shrink-0 text-xs">{item.page_icon || (item.type === 'database' ? '🗄️' : '📄')}</span>
                <span className="flex-1 truncate">{item.title || 'Untitled'}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); removeFromFolder(folder.id, item.page_id); }}
                  className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-300 hover:text-red-400 shrink-0"
                  title="Remove from folder"
                >
                  <X size={10} />
                </button>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
};

export default FolderTreeItem;
