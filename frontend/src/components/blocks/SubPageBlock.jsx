import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, ChevronRight, Pencil, Check } from 'lucide-react';
import api from '../../utils/api';
import { usePages } from '../../context/PageContext';

const SubPageBlock = ({ block, canEdit, pageId, onUpdate }) => {
  const navigate = useNavigate();
  const { updatePage, pages } = usePages();
  const inputRef = useRef(null);

  const subPageId = block.content?.subPageId;
  const storedTitle = block.content?.title || '';

  const [editing, setEditing] = useState(!subPageId); // open input if no page yet
  const [title, setTitle] = useState(storedTitle);

  // Sync title if block content changes externally
  useEffect(() => {
    setTitle(block.content?.title || '');
  }, [block.content?.title]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const handleCreate = async () => {
    const trimmed = title.trim();
    if (!trimmed) return;
    try {
      const res = await api.post('/pages', {
        title: trimmed,
        type: 'page',
        parent_id: pageId,
      });
      const newPage = res.data.data;
      updatePage(newPage.id, { title: newPage.title });
      onUpdate({ subPageId: newPage.id, title: newPage.title });
      setEditing(false);
    } catch (e) { console.error(e); }
  };

  const handleRename = async () => {
    const trimmed = title.trim();
    if (!trimmed || !subPageId) { setEditing(false); return; }
    try {
      await api.patch(`/pages/${subPageId}`, { title: trimmed });
      updatePage(subPageId, { title: trimmed });
      onUpdate({ subPageId, title: trimmed });
    } catch (e) { console.error(e); }
    setEditing(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') subPageId ? handleRename() : handleCreate();
    if (e.key === 'Escape') {
      setEditing(false);
      if (!subPageId) setTitle(''); // clear if nothing was created
    }
  };

  if (editing && canEdit) {
    return (
      <div className="flex items-center gap-2 py-1 px-2 rounded border border-blue-300 dark:border-blue-600 bg-blue-50 dark:bg-blue-900/20">
        <FileText size={14} className="text-blue-400 shrink-0" />
        <input
          ref={inputRef}
          value={title}
          onChange={e => setTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => subPageId ? handleRename() : handleCreate()}
          placeholder="Page title..."
          className="flex-1 bg-transparent outline-none text-sm text-gray-700 dark:text-gray-300 placeholder-gray-400"
        />
        <button
          onMouseDown={e => { e.preventDefault(); subPageId ? handleRename() : handleCreate(); }}
          className="shrink-0 text-blue-500 hover:text-blue-700"
        >
          <Check size={13} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 group py-0.5">
      <button
        onClick={() => subPageId && navigate(`/pages/${subPageId}`)}
        className="flex-1 flex items-center gap-2 py-1.5 px-2 rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-left"
      >
        <FileText size={14} className="text-gray-400 shrink-0" />
        <span className="flex-1 text-sm font-medium text-gray-700 dark:text-gray-300">
          {title || 'Untitled'}
        </span>
        <ChevronRight size={12} className="text-gray-300 group-hover:text-gray-500 shrink-0" />
      </button>
      {canEdit && (
        <button
          onClick={() => setEditing(true)}
          className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-opacity"
        >
          <Pencil size={11} />
        </button>
      )}
    </div>
  );
};

export default SubPageBlock;
